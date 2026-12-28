import {useCallback, useEffect, useRef, useState} from 'react';
import {
  Languages,
  Loader2,
  Mic,
  RotateCcw,
  Search,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';

export interface TranslationLanguage {
  code: string;
  label: string;
  nativeLabel: string;
}

const TARGET_LANGUAGES: TranslationLanguage[] = [
  {code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు'},
  {code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी'},
  {code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்'},
  {code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ'},
  {code: 'ml', label: 'Malayalam', nativeLabel: 'മലയാളം'},
  {code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা'},
  {code: 'mr', label: 'Marathi', nativeLabel: 'मराठी'},
  {code: 'gu', label: 'Gujarati', nativeLabel: 'ગુજરાતી'},
  {code: 'pa', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ'},
  {code: 'ur', label: 'Urdu', nativeLabel: 'اردو'},
  {code: 'or', label: 'Odia', nativeLabel: 'ଓଡ଼ିଆ'},
  {code: 'en', label: 'English', nativeLabel: 'English'},
  {code: 'es', label: 'Spanish', nativeLabel: 'Español'},
  {code: 'fr', label: 'French', nativeLabel: 'Français'},
  {code: 'de', label: 'German', nativeLabel: 'Deutsch'},
  {code: 'ja', label: 'Japanese', nativeLabel: '日本語'},
];

const VOICE_OPTIONS = [
  {value: '', label: 'Mirror Speaker'},
  {value: 'Kore', label: 'Kore'},
  {value: 'Zephyr', label: 'Zephyr'},
  {value: 'Puck', label: 'Puck'},
  {value: 'Charon', label: 'Charon'},
];

function downsampleTo16kHz(samples: Float32Array, sourceRate: number): Float32Array {
  if (sourceRate === 16000) return samples;
  const ratio = sourceRate / 16000;
  const targetLength = Math.round(samples.length / ratio);
  const result = new Float32Array(targetLength);
  for (let i = 0; i < targetLength; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j += 1) {
      sum += samples[j];
      count += 1;
    }
    result[i] = count > 0 ? sum / count : 0;
  }
  return result;
}

function pcmFloatToBase64(floatSamples: Float32Array): string {
  const int16 = new Int16Array(floatSamples.length);
  for (let i = 0; i < floatSamples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, floatSamples[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToPcmFloat24k(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const floats = new Float32Array(new ArrayBuffer(sampleCount * 4));
  for (let i = 0; i < sampleCount; i += 1) {
    floats[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return floats;
}

interface LiveTranslatePanelProps {
  active: boolean;
  onSearchTranslatedText?: (text: string) => void;
}

type ConnectionStatus = 'idle' | 'connecting' | 'live' | 'error';

export function LiveTranslatePanel({
  active,
  onSearchTranslatedText,
}: LiveTranslatePanelProps) {
  const [targetLang, setTargetLang] = useState('te');
  const [voice, setVoice] = useState('');
  const [playbackMuted, setPlaybackMuted] = useState(false);
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [inputTranscript, setInputTranscript] = useState('');
  const [outputTranscript, setOutputTranscript] = useState('');
  const [isReceivingAudio, setIsReceivingAudio] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const playbackMutedRef = useRef(false);
  const readyRef = useRef(false);
  const audioIndicatorTimerRef = useRef<number | null>(null);

  playbackMutedRef.current = playbackMuted;

  const stopPlaybackQueue = useCallback(() => {
    for (const node of activeSourcesRef.current) {
      try {
        node.stop();
      } catch {
        // Ignore already stopped buffer source
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    setIsReceivingAudio(false);
  }, []);

  const stopSession = useCallback(() => {
    readyRef.current = false;
    if (audioIndicatorTimerRef.current !== null) {
      window.clearTimeout(audioIndicatorTimerRef.current);
      audioIndicatorTimerRef.current = null;
    }

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      sourceNodeRef.current = null;
    }

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }

    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => undefined);
      inputCtxRef.current = null;
    }

    stopPlaybackQueue();

    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => undefined);
      outputCtxRef.current = null;
    }

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }

    setIsReceivingAudio(false);
    setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
  }, [stopPlaybackQueue]);

  useEffect(() => {
    if (!active) {
      stopSession();
    }
  }, [active, stopSession]);

  useEffect(() => {
    return () => {
      stopSession();
    };
  }, [stopSession]);

  const schedulePcmChunk = useCallback((base64Audio: string) => {
    if (playbackMutedRef.current) return;
    const ctx = outputCtxRef.current;
    if (!ctx) return;

    try {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const floats = base64ToPcmFloat24k(base64Audio);
      if (floats.length === 0) return;

      const buffer = ctx.createBuffer(1, floats.length, 24000);
      buffer.copyToChannel(floats, 0);

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);

      const now = ctx.currentTime;
      if (nextStartTimeRef.current < now + 0.02) {
        nextStartTimeRef.current = now + 0.02;
      }
      source.start(nextStartTimeRef.current);
      nextStartTimeRef.current += buffer.duration;

      activeSourcesRef.current.push(source);
      source.onended = () => {
        activeSourcesRef.current = activeSourcesRef.current.filter((n) => n !== source);
      };

      setIsReceivingAudio(true);
      if (audioIndicatorTimerRef.current !== null) {
        window.clearTimeout(audioIndicatorTimerRef.current);
      }
      audioIndicatorTimerRef.current = window.setTimeout(() => {
        setIsReceivingAudio(false);
      }, 650);
    } catch {
      // Ignore malformed chunk
    }
  }, []);

  const startTranslation = async () => {
    stopSession();
    setErrorMsg('');
    setInputTranscript('');
    setOutputTranscript('');
    setStatus('connecting');

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setErrorMsg('Microphone capture is not supported in this browser.');
      return;
    }

    let mediaStream: MediaStream;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      setStatus('error');
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorMsg(
          'Microphone permission denied. Click the lock/settings icon in your browser address bar, allow Microphone, then try again.',
        );
      } else {
        setErrorMsg('Could not access your microphone. Please check your audio device.');
      }
      return;
    }

    streamRef.current = mediaStream;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;

    const inputCtx = new AudioCtx({sampleRate: 16000});
    const outputCtx = new AudioCtx({sampleRate: 24000});
    inputCtxRef.current = inputCtx;
    outputCtxRef.current = outputCtx;
    nextStartTimeRef.current = outputCtx.currentTime;

    void inputCtx.resume().catch(() => undefined);
    void outputCtx.resume().catch(() => undefined);

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const params = new URLSearchParams({targetLang});
    if (voice) params.set('voice', voice);
    const wsUrl = `${protocol}//${window.location.host}/api/live-translate-ws?${params.toString()}`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as {
          type?: string;
          audio?: string;
          text?: string;
          error?: string;
        };
        if (msg.type === 'ready') {
          readyRef.current = true;
          setStatus('live');
        } else if (msg.type === 'inputTranscript' && msg.text) {
          setInputTranscript((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${msg.text}`.trim());
        } else if (msg.type === 'outputTranscript' && msg.text) {
          setOutputTranscript((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${msg.text}`.trim());
        } else if (msg.type === 'audio' && msg.audio) {
          schedulePcmChunk(msg.audio);
        } else if (msg.type === 'interrupted') {
          stopPlaybackQueue();
        } else if (msg.type === 'error') {
          setErrorMsg(msg.error || 'Live translation encountered an error.');
          setStatus('error');
        } else if (msg.type === 'closed') {
          stopSession();
        }
      } catch {
        // Ignore malformed server event
      }
    };

    ws.onerror = () => {
      setErrorMsg('Lost connection to the live translation service. Please try again.');
      setStatus('error');
    };

    ws.onclose = () => {
      readyRef.current = false;
      setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
    };

    const source = inputCtx.createMediaStreamSource(mediaStream);
    const processor = inputCtx.createScriptProcessor(4096, 1, 1);
    sourceNodeRef.current = source;
    processorRef.current = processor;

    processor.onaudioprocess = (event) => {
      const socket = wsRef.current;
      if (!socket || socket.readyState !== WebSocket.OPEN || !readyRef.current) {
        return;
      }
      const rawSamples = event.inputBuffer.getChannelData(0);
      const resampled = downsampleTo16kHz(rawSamples, inputCtx.sampleRate);
      const base64 = pcmFloatToBase64(resampled);
      socket.send(JSON.stringify({audio: base64}));
    };

    source.connect(processor);
    processor.connect(inputCtx.destination);
  };

  const selectedLangObj =
    TARGET_LANGUAGES.find((l) => l.code === targetLang) ?? TARGET_LANGUAGES[0];

  const isRunning = status === 'connecting' || status === 'live';

  const handleClear = () => {
    setInputTranscript('');
    setOutputTranscript('');
    setErrorMsg('');
    if (status === 'error') setStatus('idle');
  };

  return (
    <div className="space-y-5">
      {/* Language & Voice Controls */}
      <div className="rounded-3xl border border-[#e6e2dc] bg-white p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="live-translate-lang"
              className="flex items-center gap-1.5 text-xs font-medium text-[#4e5361]"
            >
              <Languages className="h-3.5 w-3.5 text-[#2f3b56]" />
              Translate speech into
            </label>
            <select
              id="live-translate-lang"
              value={targetLang}
              disabled={isRunning}
              onChange={(e) => setTargetLang(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#e2ddd5] bg-[#fbf9f7] px-3.5 text-sm font-medium text-[#1f2024] disabled:opacity-60 focus:border-[#2f3b56] focus:outline-none"
            >
              {TARGET_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label} ({lang.nativeLabel})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="live-translate-voice"
              className="block text-xs font-medium text-[#4e5361]"
            >
              Translated voice
            </label>
            <select
              id="live-translate-voice"
              value={voice}
              disabled={isRunning}
              onChange={(e) => setVoice(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#e2ddd5] bg-[#fbf9f7] px-3.5 text-sm text-[#1f2024] disabled:opacity-60 focus:border-[#2f3b56] focus:outline-none"
            >
              {VOICE_OPTIONS.map((opt) => (
                <option key={opt.label} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Main Mic Action */}
        <div className="mt-6 flex flex-col items-center text-center">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={isRunning ? stopSession : () => void startTranslation()}
              aria-label={isRunning ? 'Stop live translation' : 'Start live translation'}
              className={`flex h-20 w-20 items-center justify-center rounded-full transition-all duration-200 ${
                status === 'live'
                  ? 'bg-[#c94a38] text-white ring-8 ring-[#f6e9e6] scale-105'
                  : status === 'connecting'
                    ? 'bg-[#4f5d7a] text-white ring-4 ring-[#e9eef7]'
                    : 'bg-[#2f3b56] text-[#fbf9f7] shadow-[0_10px_28px_rgba(47,59,86,0.25)] hover:bg-[#222b40]'
              }`}
            >
              {status === 'connecting' ? (
                <Loader2 className="h-7 w-7 animate-spin" />
              ) : status === 'live' ? (
                <Square className="h-6 w-6 fill-current" />
              ) : (
                <Mic className="h-8 w-8" />
              )}
            </button>
          </div>

          <p className="mt-3 text-sm font-medium text-[#1f2024]">
            {status === 'connecting'
              ? `Connecting live translator for ${selectedLangObj.label}...`
              : status === 'live'
                ? isReceivingAudio
                  ? `Speaking translation in ${selectedLangObj.label} (${selectedLangObj.nativeLabel})`
                  : `Live — speak in any language to hear ${selectedLangObj.label}`
                : `Tap to start real-time translation to ${selectedLangObj.label} (${selectedLangObj.nativeLabel})`}
          </p>

          <p className="mt-1 text-xs text-[#696e78]">
            Speak naturally in Telugu, Hindi, Tamil, English, or 70+ languages for instant voice-to-voice translation.
          </p>

          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!playbackMuted) stopPlaybackQueue();
                setPlaybackMuted((m) => !m);
              }}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                playbackMuted
                  ? 'border-[#e6e2dc] bg-[#f4f1ec] text-[#787d87]'
                  : 'border-[#d6dbe6] bg-[#e9eef7] text-[#2f3b56]'
              }`}
            >
              {playbackMuted ? (
                <>
                  <VolumeX className="h-3.5 w-3.5" />
                  Audio muted
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  Audio on
                </>
              )}
            </button>

            {(inputTranscript || outputTranscript || errorMsg) && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#e6e2dc] bg-white px-3 text-xs font-medium text-[#5a5e68] hover:bg-[#f4f1ec] hover:text-[#1f2024]"
              >
                <RotateCcw className="h-3 w-3" />
                Clear
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <p className="mt-4 rounded-xl bg-[#f6e9e6] px-3.5 py-2.5 text-xs font-medium text-[#7b2e26]" role="alert">
            {errorMsg}
          </p>
        )}
      </div>

      {/* Live Transcripts */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-h-[130px] rounded-2xl border border-[#e6e2dc] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#787d87]">
              You spoke
            </span>
            {inputTranscript && onSearchTranslatedText && (
              <button
                type="button"
                onClick={() => onSearchTranslatedText(inputTranscript)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2f3b56] hover:underline"
              >
                <Search className="h-3 w-3" />
                Search roles
              </button>
            )}
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-[#2e3138]">
            {inputTranscript || 'Your spoken words appear here in real time...'}
          </p>
        </div>

        <div className="min-h-[130px] rounded-2xl border border-[#d6dbe6] bg-[#e9eef7]/70 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#2f3b56]">
              {selectedLangObj.label} ({selectedLangObj.nativeLabel})
            </span>
            {outputTranscript && onSearchTranslatedText && targetLang === 'en' && (
              <button
                type="button"
                onClick={() => onSearchTranslatedText(outputTranscript)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2f3b56] hover:underline"
              >
                <Search className="h-3 w-3" />
                Search roles
              </button>
            )}
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-[#1f2024]">
            {outputTranscript ||
              `Live ${selectedLangObj.label} translation appears and plays automatically...`}
          </p>
        </div>
      </div>

      {/* Quick Language Chips */}
      <div>
        <p className="text-[11px] font-medium uppercase tracking-wider text-[#787d87]">
          Quick target languages
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {TARGET_LANGUAGES.slice(0, 8).map((lang) => (
            <button
              key={lang.code}
              type="button"
              disabled={isRunning}
              onClick={() => setTargetLang(lang.code)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                targetLang === lang.code
                  ? 'bg-[#2f3b56] text-[#fbf9f7]'
                  : 'border border-[#e6e2dc] bg-white text-[#464a54] hover:border-[#2f3b56]/40'
              }`}
            >
              {lang.label} · {lang.nativeLabel}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
