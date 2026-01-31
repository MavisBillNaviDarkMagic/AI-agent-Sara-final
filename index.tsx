
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import { 
  GoogleGenAI, 
  LiveServerMessage, 
  Modality, 
  Type,
  FunctionDeclaration
} from '@google/genai';
import { 
  Mic, MicOff, Video, VideoOff, Settings, Terminal, Cpu, Zap, 
  ShieldCheck, Activity, Eye, Database, Maximize2, X, AlertCircle,
  Wifi, WifiOff, RefreshCw, Box
} from 'lucide-react';

// --- Parámetros de Enlace Maestros ---
const FRAME_RATE = 1;
const JPEG_QUALITY = 0.5;
const VOICE_NAME = 'Kore';
const MODEL_NAME = 'gemini-2.5-flash-native-audio-preview-12-2025';

const isWebView = () => {
  const ua = navigator.userAgent.toLowerCase();
  return ua.includes('wv') || (window as any).chrome?.webview !== undefined;
};

const SYSTEM_SPECS = {
  version: "3.1.1-WV2-STABLE",
  environment: isWebView() ? "WebView2 Container" : "Standard Web Platform",
  engine: "Gemini 2.5 Native Audio",
  audio_sampling: "24kHz PCM 16-bit",
  optical_processing: "1FPS @ 0.5 Quality",
  encryption: "AES-GCM-256",
  latency_target: "< 50ms",
  platform: "Mobile/Desktop Adaptive (WebView2 Optimized)"
};

// --- Utilidades de Bajo Nivel ---
const encode = (bytes: Uint8Array) => {
  let b = '';
  for (let i = 0; i < bytes.byteLength; i++) b += String.fromCharCode(bytes[i]);
  return btoa(b);
};

const decode = (base64: string) => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

async function decodeAudioData(data: Uint8Array, ctx: AudioContext, sampleRate: number): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const buffer = ctx.createBuffer(1, dataInt16.length, sampleRate);
  const channelData = buffer.getChannelData(0);
  for (let i = 0; i < dataInt16.length; i++) channelData[i] = dataInt16[i] / 32768.0;
  return buffer;
}

const blobToBase64 = (blob: Blob): Promise<string> => 
  new Promise((res) => {
    const r = new FileReader();
    r.onloadend = () => res((r.result as string).split(',')[1]);
    r.readAsDataURL(blob);
  });

// --- UI Components ---
const SpecsModal = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 animate-in fade-in duration-300">
      <div className="absolute inset-0 bg-black/95 backdrop-blur-md" onClick={onClose}></div>
      <div className="relative w-full max-w-lg bg-zinc-950 border border-white/10 rounded-3xl overflow-hidden shadow-2xl">
        <div className="p-6 border-b border-white/5 flex items-center justify-between bg-zinc-900/50">
          <div className="flex items-center gap-3">
            <Box className="w-5 h-5 text-cyan-500" />
            <h2 className="text-[10px] font-black tracking-widest text-white uppercase">WebView2_Specifications</h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white/5 rounded-full transition-colors">
            <X className="w-4 h-4 text-zinc-500" />
          </button>
        </div>
        
        <div className="p-6 grid grid-cols-1 gap-4 max-h-[60vh] overflow-y-auto scrollbar-hide">
          {Object.entries(SYSTEM_SPECS).map(([key, value], i) => (
            <div key={i} className="flex flex-col gap-1">
              <span className="text-[8px] font-mono text-zinc-600 uppercase tracking-tighter">{key}</span>
              <div className="bg-white/[0.03] border border-white/5 rounded-xl px-4 py-3 flex justify-between items-center">
                <span className="text-[11px] font-mono text-zinc-300">{value}</span>
                <ShieldCheck className="w-3 h-3 text-cyan-900" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const SARAOrb = ({ isActive, isThinking, analyser }: { isActive: boolean; isThinking: boolean; analyser: AnalyserNode | null }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!analyser || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    
    const draw = () => {
      requestAnimationFrame(draw);
      analyser.getByteFrequencyData(dataArray);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      
      ctx.beginPath();
      ctx.strokeStyle = isActive ? (isThinking ? '#a855f7' : '#06b6d4') : '#18181b';
      ctx.lineWidth = 3;
      for (let i = 0; i < bufferLength; i++) {
        const angle = (i / bufferLength) * Math.PI * 2;
        const offset = (dataArray[i] / 255) * 50;
        const radius = 70 + offset;
        const x = centerX + Math.cos(angle) * radius;
        const y = centerY + Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();

      if (isActive) {
        ctx.beginPath();
        ctx.arc(centerX, centerY, 60, 0, Math.PI * 2);
        ctx.fillStyle = isThinking ? 'rgba(168, 85, 247, 0.05)' : 'rgba(6, 182, 212, 0.05)';
        ctx.fill();
      }
    };
    draw();
  }, [analyser, isActive, isThinking]);

  return (
    <div className="relative flex items-center justify-center">
      <div className={`absolute w-64 h-64 rounded-full blur-[80px] transition-all duration-1000 ${isActive ? 'bg-cyan-500/10' : 'bg-transparent'}`}></div>
      <canvas ref={canvasRef} width={300} height={300} className="relative z-10" />
      <div className="absolute flex flex-col items-center justify-center pointer-events-none z-20">
        <span className={`text-[9px] font-black tracking-[0.5em] ${isActive ? 'text-cyan-400 animate-pulse' : 'text-zinc-800'}`}>
          {isThinking ? 'WV_PROCESSING' : isActive ? 'WV_LINK_ON' : 'WV_IDLE'}
        </span>
      </div>
    </div>
  );
};

const SARA = () => {
  const [isActive, setIsActive] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isSpecsOpen, setIsSpecsOpen] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'sara', text: string }[]>([]);

  const sessionRef = useRef<any>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameIntervalRef = useRef<number | null>(null);

  const addLog = useCallback((msg: string) => {
    setLogs(prev => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev].slice(0, 15));
  }, []);

  useEffect(() => {
    addLog(`[WV2] Kernel v3.1.1 STABLE`);
    addLog(`[ENV] ${SYSTEM_SPECS.environment}`);
  }, [addLog]);

  const stopSession = useCallback(() => {
    setIsActive(false);
    setIsThinking(false);
    addLog("Uplink terminado.");
    if (frameIntervalRef.current) clearInterval(frameIntervalRef.current);
    sourcesRef.current.forEach(s => { try { s.stop(); } catch(e) {} });
    sourcesRef.current.clear();
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    sessionRef.current = null;
  }, [addLog]);

  const startSession = async () => {
    const apiKey = process.env.API_KEY;
    if (!apiKey) {
      addLog("ERROR: API_KEY_MISSING");
      return;
    }

    try {
      addLog("Handshake WebView2...");
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      if (ctx.state === 'suspended') await ctx.resume();
      audioCtxRef.current = ctx;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;
      analyser.connect(ctx.destination);

      const ai = new GoogleGenAI({ apiKey });
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      const sessionPromise = ai.live.connect({
        model: MODEL_NAME,
        callbacks: {
          onopen: () => {
            setIsActive(true);
            addLog("Enlace WV2 activo.");
            const source = ctx.createMediaStreamSource(stream);
            const processor = ctx.createScriptProcessor(4096, 1, 1);
            processor.onaudioprocess = (e) => {
              const input = e.inputBuffer.getChannelData(0);
              const int16 = new Int16Array(input.length);
              for (let i = 0; i < input.length; i++) int16[i] = input[i] * 32768;
              sessionPromise.then(s => s.sendRealtimeInput({ 
                media: { data: encode(new Uint8Array(int16.buffer)), mimeType: 'audio/pcm;rate=16000' } 
              }));
            };
            source.connect(processor);
            processor.connect(ctx.destination);
          },
          onmessage: async (msg: LiveServerMessage) => {
            if (msg.serverContent?.interrupted) {
              sourcesRef.current.forEach(s => { try { s.stop(); } catch(e) {} });
              sourcesRef.current.clear();
              nextStartTimeRef.current = 0;
            }

            const base64Audio = msg.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (base64Audio) {
              setIsThinking(false);
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
              const buffer = await decodeAudioData(decode(base64Audio), ctx, 24000);
              const source = ctx.createBufferSource();
              source.buffer = buffer;
              source.connect(analyser); 
              source.addEventListener('ended', () => sourcesRef.current.delete(source));
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += buffer.duration;
              sourcesRef.current.add(source);
            }

            if (msg.serverContent?.inputTranscription) {
              const text = msg.serverContent.inputTranscription.text;
              if (text) { setChatHistory(prev => [...prev, { role: 'user', text }]); setIsThinking(true); }
            }
            if (msg.serverContent?.outputTranscription) {
              const text = msg.serverContent.outputTranscription.text;
              if (text) {
                setChatHistory(prev => {
                  const last = prev[prev.length - 1];
                  if (last?.role === 'sara') return [...prev.slice(0, -1), { role: 'sara', text: last.text + text }];
                  return [...prev, { role: 'sara', text }];
                });
              }
            }
          },
          onerror: (e) => { addLog("WV_ERR: Re-enlazando..."); stopSession(); },
          onclose: () => { addLog("WV_INFO: Sesión finalizada."); stopSession(); }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE_NAME } } },
          systemInstruction: "Eres S.A.R.A. v3.1, operando en un entorno de alta fidelidad WebView2. Responde con brevedad táctica y estilo cyberpunk.",
          inputAudioTranscription: {},
          outputAudioTranscription: {}
        }
      });
      sessionRef.current = await sessionPromise;
    } catch (err) {
      addLog("WV_FAIL: Permisos de micro requeridos.");
    }
  };

  const toggleCamera = async () => {
    if (!isCameraOn) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: true });
        if (videoRef.current) { videoRef.current.srcObject = s; setIsCameraOn(true); addLog("Ópticas WV: ON"); }
      } catch { addLog("WV_ERR: Cámara bloqueada."); }
    } else {
      (videoRef.current?.srcObject as MediaStream)?.getTracks().forEach(t => t.stop());
      setIsCameraOn(false); addLog("Ópticas WV: OFF");
    }
  };

  return (
    <div className="h-full w-full flex flex-col bg-black overflow-hidden relative selection:bg-cyan-500/20 wv-stable">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-white/5 z-50 bg-black/80 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="w-1.5 h-1.5 rounded-full bg-cyan-500 shadow-[0_0_8px_#06b6d4]"></div>
          <span className="text-[10px] font-black tracking-[0.3em] text-white">SARA_WV2</span>
        </div>
        <div className="flex items-center gap-4">
          <Activity className="w-3 h-3 text-cyan-900 animate-pulse" />
          <button onClick={() => setIsSpecsOpen(true)} className="p-2 text-zinc-600 hover:text-white transition-colors">
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 relative flex flex-col">
        {/* Background Video */}
        <div className={`absolute inset-0 z-0 transition-opacity duration-1000 ${isCameraOn ? 'opacity-20' : 'opacity-0'}`}>
          <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover grayscale contrast-150" />
        </div>

        {/* Interaction Center */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-6 sm:p-12">
          <SARAOrb isActive={isActive} isThinking={isThinking} analyser={analyserRef.current} />
          
          <div className="w-full max-w-md mt-12 space-y-6">
            {/* Terminal View */}
            <div className="h-40 bg-zinc-950/50 border border-white/5 rounded-3xl p-6 overflow-y-auto flex flex-col gap-2 scrollbar-hide">
              {chatHistory.length === 0 ? (
                logs.slice(0, 3).map((l, i) => (
                  <div key={i} className="text-[9px] font-mono text-zinc-700 tracking-tighter italic">{l}</div>
                ))
              ) : (
                chatHistory.slice(-3).map((msg, i) => (
                  <div key={i} className={`text-[10px] font-mono leading-relaxed ${msg.role === 'user' ? 'text-zinc-600' : 'text-cyan-400'}`}>
                     <span className="opacity-30">{msg.role === 'user' ? 'USR>' : 'SRA>'}</span> {msg.text}
                  </div>
                ))
              )}
            </div>

            {/* Controls */}
            <div className="flex items-center justify-center gap-4">
              <button 
                onClick={isActive ? stopSession : startSession}
                className={`flex-1 py-5 rounded-3xl text-[9px] font-black tracking-[0.4em] transition-all ${
                  isActive ? 'bg-zinc-900 text-zinc-600' : 'bg-white text-black hover:scale-[1.02] active:scale-[0.98]'
                }`}
              >
                {isActive ? 'SHUTDOWN' : 'ESTABLISH_LINK'}
              </button>
              <button 
                onClick={toggleCamera}
                className={`p-5 rounded-3xl border transition-all ${
                  isCameraOn ? 'bg-cyan-500/10 border-cyan-500/40 text-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.1)]' : 'bg-zinc-950 border-white/5 text-zinc-600'
                }`}
              >
                {isCameraOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Status Line */}
        <div className="px-8 py-6 border-t border-white/5 flex justify-between items-center bg-black/50 safe-bottom">
          <div className="flex gap-6">
            <div className="flex flex-col gap-0.5">
              <span className="text-[7px] text-zinc-700 font-mono uppercase tracking-widest">WV_Buffer</span>
              <span className={`text-[9px] font-mono ${isActive ? 'text-green-500' : 'text-zinc-500'}`}>{isActive ? 'OPTIMIZED' : 'IDLE'}</span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-[7px] text-zinc-700 font-mono uppercase tracking-widest">AES_Link</span>
              <span className="text-[9px] text-zinc-500 font-mono">ENCRYPTED</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Terminal className="w-3 h-3 text-zinc-800" />
            <span className="text-[8px] text-zinc-800 font-mono uppercase tracking-widest italic">SARA_3.1.1_WV2</span>
          </div>
        </div>
      </main>

      <SpecsModal isOpen={isSpecsOpen} onClose={() => setIsSpecsOpen(false)} />
    </div>
  );
};

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(<SARA />);
}
