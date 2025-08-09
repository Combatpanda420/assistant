const fs = require('fs');
const path = require('path');

exports.default = async function(context) {
  const outDir = context.appOutDir;
  const root = context.packager.projectDir;
  const systemdDir = path.join(outDir, 'resources');
  if (!fs.existsSync(systemdDir)) fs.mkdirSync(systemdDir, { recursive: true });
  const unitContent = `[Unit]\nDescription=Nova Voice Server\nAfter=network.target\n\n[Service]\nType=simple\nEnvironment=WHISPER_MODEL=small\nEnvironment=WHISPER_DEVICE=cpu\nEnvironment=PIPER_BIN=/usr/local/bin/piper\nEnvironment=PIPER_MODEL=/home/ghost/piper_voices/en_US-amy-medium.onnx\nExecStart=/usr/bin/python3 %h/.local/share/nova/voice_server.py\nRestart=always\n\n[Install]\nWantedBy=default.target\n`;
  fs.writeFileSync(path.join(systemdDir, 'nova-voice.service'), unitContent);
};