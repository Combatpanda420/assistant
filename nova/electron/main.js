import { app, BrowserWindow, session, ipcMain, shell } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isDev = !app.isPackaged;

async function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    backgroundColor: '#0a0a0a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });

  win.removeMenu();

  if (isDev) {
    await win.loadURL('http://localhost:5173');
  } else {
    await win.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(async () => {
  // Harden outgoing requests: allow only localhost
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    const url = details.url;
    const allow = url.startsWith('http://localhost:11434') ||
      url.startsWith('http://127.0.0.1:11434') ||
      url.startsWith('http://localhost:8009') ||
      url.startsWith('http://127.0.0.1:8009') ||
      url.startsWith('file:') || url.startsWith('data:') || url.startsWith('blob:');
    callback({ cancel: !allow });
  });

  await createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});