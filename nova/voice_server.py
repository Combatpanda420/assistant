import io
import os
import subprocess
import tempfile
from typing import AsyncGenerator

from fastapi import FastAPI, File, UploadFile, Form
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel
from starlette.middleware.cors import CORSMiddleware

# Config via env
WHISPER_MODEL = os.getenv("WHISPER_MODEL", "small")
WHISPER_DEVICE = os.getenv("WHISPER_DEVICE", "cpu")
PIPER_BIN = os.getenv("PIPER_BIN", "/usr/local/bin/piper")
PIPER_MODEL = os.getenv("PIPER_MODEL", "")

app = FastAPI(title="Nova Voice Server")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "*"] ,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_faster_whisper = None

def get_whisper():
    global _faster_whisper
    if _faster_whisper is None:
        from faster_whisper import WhisperModel
        _faster_whisper = WhisperModel(WHISPER_MODEL, device=WHISPER_DEVICE)
    return _faster_whisper

@app.post("/transcribe")
async def transcribe(file: UploadFile = File(...)):
    # Save to temp file
    with tempfile.NamedTemporaryFile(suffix=".webm", delete=False) as tmp:
        data = await file.read()
        tmp.write(data)
        tmp_path = tmp.name
    try:
        # Convert webm to wav via ffmpeg (expected installed)
        wav_path = tmp_path + ".wav"
        subprocess.run(["ffmpeg", "-y", "-i", tmp_path, "-ar", "16000", "-ac", "1", wav_path], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        model = get_whisper()
        segments, info = model.transcribe(wav_path, beam_size=1)
        text = "".join([seg.text for seg in segments]).strip()
        return JSONResponse({"text": text})
    finally:
        try:
            os.remove(tmp_path)
            if os.path.exists(tmp_path + ".wav"):
                os.remove(tmp_path + ".wav")
        except Exception:
            pass

@app.post("/tts")
async def tts(text: str = Form(...)):
    if not PIPER_MODEL or not os.path.exists(PIPER_MODEL):
        return JSONResponse({"error": "Piper model not configured"}, status_code=500)

    cmd = [PIPER_BIN, "--model", PIPER_MODEL, "--output_raw"]

    def stream() -> AsyncGenerator[bytes, None]:
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        assert proc.stdin is not None and proc.stdout is not None
        proc.stdin.write(text.encode("utf-8"))
        proc.stdin.close()
        # Piper raw pcm s16le at 22050 by default -> wrap to WAV header using ffmpeg
        with subprocess.Popen(["ffmpeg", "-f", "s16le", "-ar", "22050", "-ac", "1", "-i", "pipe:0", "-f", "wav", "pipe:1"], stdin=proc.stdout, stdout=subprocess.PIPE) as ff:
            assert ff.stdout is not None
            while True:
                chunk = ff.stdout.read(4096)
                if not chunk:
                    break
                yield chunk
        proc.wait()

    return StreamingResponse(stream(), media_type="audio/wav")

@app.get("/")
async def root():
    return {"ok": True}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8009)