export type RecorderHandle = {
  start: () => Promise<void>;
  stop: () => Promise<Blob>;
  isRecording: () => boolean;
};

export function createPushToTalkRecorder(onLevel: (lvl: number) => void): RecorderHandle {
  let mediaRecorder: MediaRecorder | null = null;
  let chunks: BlobPart[] = [];
  let audioContext: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let rafId: number | null = null;
  let stream: MediaStream | null = null;

  function visualize() {
    if (!analyser) return;
    const array = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteTimeDomainData(array);
    let sum = 0;
    for (let i = 0; i < array.length; i++) {
      const v = (array[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / array.length);
    onLevel(Math.min(1, rms * 3));
    rafId = requestAnimationFrame(visualize);
  }

  return {
    async start() {
      if (mediaRecorder) return;
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      analyser = audioContext.createAnalyser();
      analyser.fftSize = 2048;
      source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);
      visualize();

      mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      chunks = [];
      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      mediaRecorder.start();
    },
    async stop() {
      return new Promise<Blob>((resolve) => {
        if (!mediaRecorder) return resolve(new Blob());
        mediaRecorder.onstop = async () => {
          if (rafId) cancelAnimationFrame(rafId);
          if (audioContext) audioContext.close();
          stream?.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: 'audio/webm' });
          mediaRecorder = null;
          resolve(blob);
        };
        mediaRecorder.stop();
      });
    },
    isRecording() {
      return !!mediaRecorder && mediaRecorder.state === 'recording';
    }
  };
}