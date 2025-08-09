import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPushToTalkRecorder } from './recorder';

type ChatMessage = { role: 'user' | 'assistant' | 'system'; content: string };

const OLLAMA_URL = 'http://localhost:11434/api/chat';
const VOICE_URL = 'http://localhost:8009';

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'system', content: 'You are Nova, a helpful local AI.' }
  ]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [recordLevel, setRecordLevel] = useState(0);
  const [model, setModel] = useState((window as any).nova?.env?.viteModel?.() || (import.meta.env.VITE_OLLAMA_MODEL || 'llama3'));
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const recorder = useMemo(() => createPushToTalkRecorder(setRecordLevel), []);

  useEffect(() => {
    const el = audioRef.current;
    return () => {
      if (el) {
        el.pause();
        el.src = '';
      }
    };
  }, []);

  async function sendText(text: string) {
    const msgs = [...messages.filter(m => m.role !== 'system'), { role: 'user', content: text }];
    setMessages(prev => [...prev, { role: 'user', content: text }]);
    setInput('');

    const resp = await fetch(OLLAMA_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: msgs, stream: true })
    });

    const reader = resp.body!.getReader();
    const decoder = new TextDecoder();
    let assistantText = '';
    setStreaming(true);
    setMessages(prev => [...prev, { role: 'assistant', content: '' }]);

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value); // NDJSON
      const lines = chunk.split('\n').filter(Boolean);
      for (const line of lines) {
        try {
          const j = JSON.parse(line);
          if (j.message?.content) {
            assistantText += j.message.content;
            setMessages(prev => {
              const copy = [...prev];
              copy[copy.length - 1] = { role: 'assistant', content: assistantText };
              return copy;
            });
          }
        } catch { /* ignore */ }
      }
    }
    setStreaming(false);

    // Auto-speak via TTS
    try {
      const tts = await fetch(`${VOICE_URL}/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ text: assistantText }).toString()
      });
      const blob = await tts.blob();
      const url = URL.createObjectURL(blob);
      const el = (audioRef.current ||= new Audio());
      el.src = url;
      await el.play();
      el.onended = () => URL.revokeObjectURL(url);
    } catch (e) {
      console.error('TTS failed', e);
    }
  }

  async function onHoldStart() {
    await recorder.start();
  }

  async function onHoldEnd() {
    const blob = await recorder.stop();
    setRecordLevel(0);
    const form = new FormData();
    form.append('file', blob, 'speech.webm');
    const r = await fetch(`${VOICE_URL}/transcribe`, { method: 'POST', body: form });
    const j = await r.json();
    const text = j.text || '';
    setInput(text);
    if (text.trim()) await sendText(text.trim());
  }

  return (
    <div className="container">
      <div className="header row">
        <div style={{ fontWeight: 700 }}>Nova</div>
        <div style={{ marginLeft: 'auto' }} className="row">
          <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="model" style={{ width: 140 }} />
        </div>
      </div>
      <div className="chat">
        {messages.filter(m => m.role !== 'system').map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            {m.content}
          </div>
        ))}
      </div>
      <div className="inputRow">
        <input
          style={{ flex: 1 }}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (input.trim()) sendText(input.trim());
            }
          }}
          placeholder="Type a message"
        />
        <button className="secondary" onClick={() => input.trim() && sendText(input.trim())}>Send</button>
        <div
          className="micButton"
          onMouseDown={onHoldStart}
          onMouseUp={onHoldEnd}
          onMouseLeave={() => recorder.isRecording() && onHoldEnd()}
        >
          Hold to talk
          <div className="vu"><div className="bar" style={{ width: `${Math.round(recordLevel * 100)}%` }} /></div>
        </div>
      </div>
      {streaming && <div className="streaming" />}
      <audio ref={audioRef} hidden />
    </div>
  );
}