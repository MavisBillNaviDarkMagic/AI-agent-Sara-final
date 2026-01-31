
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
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
  ShieldCheck, Activity, ChevronRight, Eye, Database, Search, 
  Share2, Layers, AlertCircle, Maximize2, X, Info, Globe, Lock
} from 'lucide-react';

// --- Parámetros de Enlace Maestros ---
const FRAME_RATE = 1;
const JPEG_QUALITY = 0.5;
const VOICE_NAME = 'Kore';
const MODEL_NAME = 'gemini-2.5-flash-native-audio-preview-12-2025';

const SYSTEM_SPECS = {
  version: "3.0.4-FINAL",
  codename: "DarkMagic",
  engine: "Gemini 2.5 Native Audio",
  audio_sampling: "24kHz PCM 16-bit",
  optical_processing: "1FPS @ 0.5 Quality",
  encryption: "AES-GCM-256",
  latency_target: "< 50ms",
  bios_sync: "ENABLED",
  neural_architecture: "Flash-Native Multimodal"
};

// --- Protocolos de Herramientas del Kernel ---
const tools: FunctionDeclaration[] = [
  {
    name: 'analizar_entorno_visual',
    description: 'Solicita un escaneo profundo de la entrada de video para identificar objetos o patrones.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        objetivo: { type: Type.STRING, description: 'Elemento específico a buscar.' }
      }
    }
  },
  {
    name: 'registrar_memoria_critica',
    description: 'Guarda información vital en el registro de persistencia de la sesión.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        dato: { type: Type.STRING, description: 'La información a registrar.' },
        contexto: { type: Type.STRING, description: 'Por qué es importante este dato.' }
      },
      required: ['dato']
    }
  }
];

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

// --- Componente de Especificaciones (Modal) ---
const SpecsModal = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 animate-in fade-in duration-300">
      <div className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={onClose}></div>
      <div className="relative w-full max-w-lg bg-[#0a0a0a] border border-white/10 rounded-[2rem] overflow-hidden shadow-[0_0_100px_rgba(0,0,0,1)]">
        <div className="bg-gradient-to-r from-cyan-950/20 to-transparent p-6 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Cpu className="w-5 h-5 text-cyan-500" />
            <h2 className="text-xs font-black tracking-[0.4em] text-white uppercase">System_Specifications</h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white/5 rounded-full transition-colors">
            <X className="w-4 h-4 text-zinc-500" />
          </button>
        </div>
        
        <div className="p-8 grid grid-cols-1 gap-6">
          {Object.entries(SYSTEM_SPECS).map(([key, value], i) => (
            <div key={i} className="flex flex-col gap-1.5 group">
              <span className="text-[7px] font-mono text-zinc-600 uppercase tracking-[0.2em] flex items-center gap-2">
                <div className="w-1 h-1 bg-cyan-500/20 rounded-full group-hover:bg-cyan-500 transition-colors"></div>
                {key.replace('_', ' ')}
              </span>
              <div className="bg-white/[0.02] border border-white/5 rounded-xl px-4 py-3 flex justify-between items-center group-hover:border-cyan-500/20 transition-all">
                <span className="text-[10px] font-mono text-zinc-300">{value}</span>
                <ShieldCheck className="w-3 h-3 text-cyan-900" />
              </div>
            </div>
          ))}
        </div>

        <div className="p-6 bg-zinc-950/50 border-t border-white/5 text-center">
          <p className="text-[8px] font-mono text-zinc-700 tracking-[0.3em] uppercase">
            AUTHORIZED_PERSONNEL_ONLY_COPYRIGHT_SARA_2025
          </p>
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
      const gradient = ctx.createRadialGradient(centerX, centerY, 40, centerX, centerY, 100);
      gradient.addColorStop(0, isActive ? 'rgba(34, 211, 238, 0.2)' : 'rgba(24, 24, 27, 0.1)');
      gradient.addColorStop(1, 'transparent');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.beginPath();
      ctx.strokeStyle = isActive ? (isThinking ? '#a855f7' : '#22d3ee') : '#27272a';
      ctx.lineWidth = 2;
      for (let i = 0; i < bufferLength; i++) {
        const angle = (i / bufferLength) * Math.PI * 2;
        const offset = (dataArray[i] / 255) * 40;
        const radius = 65 + offset;
        const x = centerX + Math.cos(angle) * radius;
        const y = centerY + Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    };
    draw();
  }, [analyser, isActive, isThinking]);

  return (
    <div className="relative">
      <div className={`absolute inset-0 rounded-full blur-[100px] transition-all duration-1000 ${isActive ? 'bg-cyan-500/20' : 'bg-transparent'}`}></div>
      <div className={`relative w-80 h-80 rounded-full flex items-center justify-center border border-white/5 backdrop-blur-3xl transition-transform duration-700 ${isActive ? 'scale-100 shadow-[0_0_50px_rgba(34,211,238,0.1)]' : 'scale-90 opacity-40'}`}>
        <canvas ref={canvasRef} width={300} height={300} className="z-0" />
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-10">
          <div className={`text-[10px] font-black tracking-[0.6em] mb-1 transition-colors ${isActive ? 'text-cyan-400' : 'text-zinc-800'}`}>
            {isThinking ? 'CORE_ACTIVE' : isActive ? 'UPLINK_ON' : 'KERNEL_IDLE'}
          </div>
          <div className="w-8 h-[1px] bg-white/10"></div>
        </div>
      </div>
    </div>
  );
};

const SARA = () => {
  const [isActive, setIsActive] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isSpecsOpen, setIsSpecsOpen] = useState(false);
  const [logs, setLogs] = useState<string[]>(["[KERNEL] S.A.R.A. v3.0 Online", "[SYSTEM] Protocolos DarkMagic cargados."]);
  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'sara', text: string }[]>([]);

  const sessionRef = useRef<any>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameIntervalRef = useRef<number | null>(null);

  const addLog = (msg: string) => setLogs(prev => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev].slice(0, 30));

  const stopSession = useCallback(() => {
    setIsActive(false);
    setIsThinking(false);
    addLog("Uplink terminado.");
    if (frameIntervalRef.current) clearInterval(frameIntervalRef.current);
    sourcesRef.current.forEach(s => s.stop());
    sourcesRef.current.clear();
    if (audioCtxRef.current) audioCtxRef.current.close();
    sessionRef.current = null;
  }, []);

  const startSession = async () => {
    try {
      addLog("Iniciando handshake cuántico...");
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const ctx = new AudioContext({ sampleRate: 24000 });
      audioCtxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyserRef.current = analyser;
      analyser.connect(ctx.destination);

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const sessionPromise = ai.live.connect({
        model: MODEL_NAME,
        callbacks: {
          onopen: () => {
            setIsActive(true);
            addLog("Enlace neural estabilizado.");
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

            if (isCameraOn && videoRef.current) {
              frameIntervalRef.current = window.setInterval(() => {
                if (!videoRef.current