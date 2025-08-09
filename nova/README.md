# Nova (Local AI Desktop)

- Electron 31 + React 18 (Vite + TS)
- LLM: Ollama at `http://localhost:11434`
- STT: faster-whisper via FastAPI at `http://localhost:8009`
- TTS: Piper via FastAPI

## Dev

```bash
npm i
# ensure voice server deps
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
# run voice server
uvicorn voice_server:app --host 0.0.0.0 --port 8009
# in another terminal
npm run dev
```

## Build

```bash
npm run build
```
Artifacts: AppImage + .deb in `dist/`.

## Env

- Renderer: `VITE_OLLAMA_MODEL=llama3`
- Systemd: `WHISPER_MODEL`, `WHISPER_DEVICE`, `PIPER_BIN`, `PIPER_MODEL`