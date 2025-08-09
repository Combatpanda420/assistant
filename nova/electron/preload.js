import { contextBridge } from 'electron';

contextBridge.exposeInMainWorld('nova', {
  env: {
    viteModel: () => (process.env.VITE_OLLAMA_MODEL || 'llama3')
  }
});