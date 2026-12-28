import {useCallback, useEffect, useMemo, useRef, useState, type FormEvent} from 'react';
import {
  ArrowRight,
  Building2,
  Languages,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {COMPANIES, getCompanyBySlug} from '../data/catalog';
import {filterJobsByCriteria} from '../utils/regionMatch';
import {analyzeVoiceQuestion} from '../utils/voiceFilterParser';
import {LiveTranslatePanel} from './LiveTranslatePanel';
import type {
  JobListing,
  VoiceCompanyMatch,
  VoiceFilterCriteria,
} from '../types';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

const SAMPLE_PROMPTS = [
  'Which company pays the highest salary?',
  'Compare TCS and Infosys',
  'What skills do I need for PhonePe?',
  'Jobs in Mumbai or Pune',
];

function groupCompaniesFromJobs(jobs: JobListing[]): VoiceCompanyMatch[] {
  const map = new Map<
    string,
    {
      companyName: string;
      companySlug: string;
      locations: Set<string>;
      jobIds: string[];
      sampleRoles: string[];
    }
  >();

  for (const job of jobs) {
    const key = job.companySlug || job.companyName.toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.locations.add(job.location);
      existing.jobIds.push(job.id);
      if (existing.sampleRoles.length < 3) existing.sampleRoles.push(job.title);
    } else {
      map.set(key, {
        companyName: job.companyName,
        companySlug: job.companySlug,
        locations: new Set([job.location]),
        jobIds: [job.id],
        sampleRoles: [job.title],
      });
    }
  }

  return Array.from(map.values())
    .map((entry) => ({
      companyName: entry.companyName,
      companySlug: entry.companySlug,
      locationSummary: Array.from(entry.locations).slice(0, 2).join(' · '),
      roleCount: entry.jobIds.length,
      jobIds: entry.jobIds,
      sampleRoles: entry.sampleRoles,
    }))
    .sort((a, b) => b.roleCount - a.roleCount);
}

function buildDynamicSummary(
  filters: VoiceFilterCriteria,
  matchedJobs: JobListing[],
  companies: VoiceCompanyMatch[],
): string {
  const bits: string[] = [];
  if (filters.seniority !== 'All') bits.push(filters.seniority.toLowerCase());
  if (filters.workMode !== 'All') bits.push(filters.workMode.toLowerCase());
  if (filters.department !== 'All') bits.push(filters.department);
  if (filters.query) bits.push(`"${filters.query}"`);
  const desc = bits.length > 0 ? bits.join(' ') : 'matching';
  const regionPart = filters.location ? ` in ${filters.location}` : '';
  const salaryPart = filters.minSalary
    ? ` paying at least ₹${(filters.minSalary / 100000).toFixed(1).replace(/\.0$/, '')}L`
    : '';

  if (matchedJobs.length === 0) {
    return `No open ${desc} roles found${regionPart}${salaryPart}. Try removing a filter or searching cities like Mumbai, Hyderabad, Bengaluru, Delhi NCR, Pune, or Chennai.`;
  }

  const names = companies
    .slice(0, 4)
    .map((c) => c.companyName)
    .join(', ');
  const extra = companies.length > 4 ? ` and ${companies.length - 4} more` : '';
  return `You can apply to ${companies.length} ${companies.length === 1 ? 'company' : 'companies'} with ${matchedJobs.length} open ${desc} ${matchedJobs.length === 1 ? 'role' : 'roles'}${regionPart}${salaryPart}: ${names}${extra}.`;
}

interface VoiceAssistantWidgetProps {
  open: boolean;
  onClose: () => void;
  jobs: JobListing[];
  onApplyFilters: (filters: VoiceFilterCriteria) => void;
  onOpenCompany: (slug: string) => void;
  onApplyJob: (job: JobListing) => void;
  onOpenDetail: (job: JobListing) => void;
}

export function VoiceAssistantWidget({
  open,
  onClose,
  jobs,
  onApplyFilters,
  onOpenCompany,
  onApplyJob,
  onOpenDetail,
}: VoiceAssistantWidgetProps) {
  const [speechSupported] = useState(() => getSpeechRecognitionCtor() !== null);
  const [ttsSupported] = useState(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window,
  );
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const [inputText, setInputText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [lastQuery, setLastQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState('');

  const [activeTab, setActiveTab] = useState<'search' | 'translate'>('search');
  const [activeFilters, setActiveFilters] = useState<VoiceFilterCriteria | null>(null);
  const [matchedJobIdOverride, setMatchedJobIdOverride] = useState<string[] | null>(null);
  const [spokenReply, setSpokenReply] = useState('');
  const [hasAsked, setHasAsked] = useState(false);
  const [parserMode, setParserMode] = useState<'instant' | 'gemini' | 'smart-filter' | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const finalTranscriptRef = useRef('');
  const latestInterimRef = useRef('');
  const hasSubmittedRef = useRef(false);
  const manualCancelRef = useRef(false);
  const jobsRef = useRef(jobs);
  jobsRef.current = jobs;

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const stopListening = useCallback(
    (cancelPendingSubmit = true) => {
      clearSilenceTimer();
      if (cancelPendingSubmit) {
        manualCancelRef.current = true;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore already-stopped recognition
        }
        recognitionRef.current = null;
      }
      setIsListening(false);
    },
    [clearSilenceTimer],
  );

  const speakText = useCallback(
    (text: string) => {
      if (!voiceOutputEnabled || !ttsSupported || !text.trim()) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.02;
        utterance.pitch = 1.0;
        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
      }
    },
    [voiceOutputEnabled, ttsSupported],
  );

  useEffect(() => {
    if (open) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        // Pre-warm voices so the first spoken reply starts with zero lag
        try {
          window.speechSynthesis.getVoices();
        } catch {
          // Ignore voice list access errors
        }
      }
    } else {
      stopListening(true);
      stopSpeaking();
    }
  }, [open, stopListening, stopSpeaking]);

  useEffect(() => {
    return () => {
      stopListening(true);
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  const submitVoiceQuery = useCallback(
    async (rawQuery: string) => {
      const cleaned = rawQuery.trim();
      if (!cleaned) {
        setErrorMsg('Speak or ask any question about companies, salaries, cities, or roles.');
        return;
      }

      setErrorMsg('');
      setNotice('');
      setLastQuery(cleaned);
      setInputText(cleaned);
      setInterimText('');
      setHasAsked(true);
      stopSpeaking();

      const analysis = analyzeVoiceQuestion(cleaned, jobsRef.current, COMPANIES);

      // Fast, tailored on-device answer for structured/fact/comparison questions (<10ms)
      if (!analysis.needsAi) {
        setActiveFilters(analysis.filters);
        setMatchedJobIdOverride(
          analysis.relevantJobIds.length > 0 || analysis.intent === 'app_help'
            ? analysis.relevantJobIds
            : null,
        );
        setSpokenReply(analysis.spokenReply);
        setParserMode('instant');
        setIsProcessing(false);
        speakText(analysis.spokenReply);
        return;
      }

      // Open-ended / advisory / comparison-with-reasoning question -> ask Gemini /api/voice-ask
      setActiveFilters(analysis.filters);
      setMatchedJobIdOverride(
        analysis.relevantJobIds.length > 0 ? analysis.relevantJobIds : null,
      );
      if (analysis.spokenReply) {
        setSpokenReply(analysis.spokenReply);
      } else {
        setSpokenReply('');
      }
      setIsProcessing(true);

      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 8500);
      try {
        const response = await fetch('/api/voice-ask', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          signal: controller.signal,
          body: JSON.stringify({
            question: cleaned,
            companies: COMPANIES.map((c) => ({
              name: c.name,
              hq: c.hq,
              founded: c.founded,
              teamSize: c.teamSize,
              industry: c.industry,
              offices: c.offices,
              websiteLabel: c.websiteLabel,
            })),
            jobs: jobsRef.current.slice(0, 40).map((j) => ({
              id: j.id,
              title: j.title,
              companyName: j.companyName,
              location: j.location,
              workMode: j.workMode,
              seniority: j.seniority,
              salaryMin: j.salaryMin,
              salaryMax: j.salaryMax,
              equity: j.equity,
              skills: j.skills,
            })),
          }),
        });

        const data = (await response.json()) as {
          spokenReply?: string;
          relevantJobIds?: string[];
          error?: string;
        };

        if (!response.ok || !data.spokenReply) {
          const fallbackText =
            analysis.spokenReply ||
            data.error ||
            'Could not analyze that question right now. Please try again.';
          setSpokenReply(fallbackText);
          setParserMode('smart-filter');
          if (data.error && analysis.spokenReply) setNotice(data.error);
          else if (!analysis.spokenReply) setErrorMsg(fallbackText);
          return;
        }

        setSpokenReply(data.spokenReply);
        setMatchedJobIdOverride(
          Array.isArray(data.relevantJobIds) && data.relevantJobIds.length > 0
            ? data.relevantJobIds
            : analysis.relevantJobIds.length > 0
              ? analysis.relevantJobIds
              : [],
        );
        setParserMode('gemini');
        speakText(data.spokenReply);
      } catch {
        const fallbackMsg =
          analysis.spokenReply ||
          'The AI took too long to respond to that question. Please try asking again.';
        setSpokenReply(fallbackMsg);
        if (!analysis.spokenReply) {
          setErrorMsg(fallbackMsg);
        } else {
          setNotice('AI was slow to reply; showing instant details above.');
        }
      } finally {
        window.clearTimeout(timer);
        setIsProcessing(false);
      }
    },
    [speakText, stopSpeaking],
  );

  const getCapturedTranscript = () =>
    `${finalTranscriptRef.current} ${latestInterimRef.current}`.replace(/\s+/g, ' ').trim();

  const finalizeAndSubmit = () => {
    if (hasSubmittedRef.current) return;
    const captured = getCapturedTranscript();
    if (!captured) return;
    hasSubmittedRef.current = true;
    clearSilenceTimer();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore already-stopped recognition
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setInterimText('');
    void submitVoiceQuery(captured);
  };

  const startListening = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMsg(
        'Voice recognition is not available in this browser. You can type your request below instead.',
      );
      return;
    }

    stopSpeaking();
    clearSilenceTimer();
    setErrorMsg('');
    setInterimText('');
    setInputText('');
    finalTranscriptRef.current = '';
    latestInterimRef.current = '';
    hasSubmittedRef.current = false;
    manualCancelRef.current = false;

    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-IN';

    recognition.onresult = (event) => {
      let finalChunk = '';
      let interimChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const transcript = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalChunk += ` ${transcript}`;
        } else {
          interimChunk += ` ${transcript}`;
        }
      }
      if (finalChunk.trim()) {
        finalTranscriptRef.current = `${finalTranscriptRef.current} ${finalChunk}`
          .replace(/\s+/g, ' ')
          .trim();
        setInputText(finalTranscriptRef.current);
      }
      latestInterimRef.current = interimChunk.replace(/\s+/g, ' ').trim();
      setInterimText(latestInterimRef.current);

      // Wait exactly 1 second of silence after the latest speech before replying
      const fullSoFar = getCapturedTranscript();
      if (fullSoFar) {
        clearSilenceTimer();
        silenceTimerRef.current = window.setTimeout(() => {
          finalizeAndSubmit();
        }, 1000);
      }
    };

    recognition.onerror = (event) => {
      clearSilenceTimer();
      setIsListening(false);
      recognitionRef.current = null;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setErrorMsg(
          'Microphone access is blocked. Click the lock/settings icon in your browser address bar, set Microphone to Allow, then reload the page. You can also type your request below.',
        );
      } else if (event.error === 'no-speech') {
        if (!getCapturedTranscript()) {
          setErrorMsg('No speech detected. Tap the microphone and try speaking again.');
        }
      } else if (event.error !== 'aborted') {
        setErrorMsg('Could not capture audio. Please try again or type your request.');
      }
    };

    recognition.onend = () => {
      clearSilenceTimer();
      setIsListening(false);
      recognitionRef.current = null;
      setInterimText('');
      if (!manualCancelRef.current && !hasSubmittedRef.current) {
        const captured = getCapturedTranscript();
        if (captured) {
          hasSubmittedRef.current = true;
          void submitVoiceQuery(captured);
        }
      }
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    try {
      recognition.start();
    } catch {
      clearSilenceTimer();
      setIsListening(false);
      recognitionRef.current = null;
      setErrorMsg('Could not start the microphone. Please try again.');
    }
  };

  const toggleMic = () => {
    if (isListening) {
      const captured = getCapturedTranscript();
      if (captured) {
        finalizeAndSubmit();
      } else {
        stopListening(true);
      }
    } else {
      startListening();
    }
  };

  const handleTextSubmit = (e: FormEvent) => {
    e.preventDefault();
    stopListening(true);
    void submitVoiceQuery(inputText);
  };

  const matchedJobs = useMemo(() => {
    if (!activeFilters) return [];
    if (matchedJobIdOverride !== null) {
      const idSet = new Set(matchedJobIdOverride);
      const byId = jobs.filter((j) => idSet.has(j.id));
      // Preserve order returned by analyzer (e.g., highest salary first)
      const orderMap = new Map(matchedJobIdOverride.map((id, idx) => [id, idx]));
      return byId.sort((a, b) => (orderMap.get(a.id) ?? 999) - (orderMap.get(b.id) ?? 999));
    }
    return filterJobsByCriteria(jobs, activeFilters);
  }, [jobs, activeFilters, matchedJobIdOverride]);

  const matchedCompanies = useMemo(
    () => groupCompaniesFromJobs(matchedJobs),
    [matchedJobs],
  );

  const removeFilter = (key: keyof VoiceFilterCriteria) => {
    if (!activeFilters) return;
    setMatchedJobIdOverride(null);
    const next: VoiceFilterCriteria = {
      ...activeFilters,
      [key]:
        key === 'query' || key === 'location'
          ? ''
          : key === 'minSalary'
            ? null
            : 'All',
    };
    setActiveFilters(next);
    const nextJobs = filterJobsByCriteria(jobs, next);
    const nextCompanies = groupCompaniesFromJobs(nextJobs);
    setSpokenReply(buildDynamicSummary(next, nextJobs, nextCompanies));
  };

  const clearAll = () => {
    stopListening();
    stopSpeaking();
    setActiveFilters(null);
    setMatchedJobIdOverride(null);
    setHasAsked(false);
    setSpokenReply('');
    setLastQuery('');
    setInputText('');
    setInterimText('');
    setErrorMsg('');
    setNotice('');
    setParserMode(null);
  };

  const filterChips = useMemo(() => {
    if (!activeFilters) return [];
    const chips: Array<{key: keyof VoiceFilterCriteria; label: string}> = [];
    if (activeFilters.location) {
      chips.push({key: 'location', label: `Region: ${activeFilters.location}`});
    }
    if (activeFilters.department !== 'All') {
      chips.push({key: 'department', label: `Role area: ${activeFilters.department}`});
    }
    if (activeFilters.workMode !== 'All') {
      chips.push({key: 'workMode', label: activeFilters.workMode});
    }
    if (activeFilters.seniority !== 'All') {
      chips.push({key: 'seniority', label: activeFilters.seniority});
    }
    if (activeFilters.minSalary) {
      chips.push({
        key: 'minSalary',
        label: `Min ₹${(activeFilters.minSalary / 100000).toFixed(1).replace(/\.0$/, '')}L`,
      });
    }
    if (activeFilters.query) {
      chips.push({key: 'query', label: `Keyword: ${activeFilters.query}`});
    }
    return chips;
  }, [activeFilters]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1f2024]/30 p-3 backdrop-blur-[2px] sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Voice Role and Company Assistant"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[2rem] border border-[#e6e2dc] bg-[#fbf9f7] shadow-[0_28px_80px_rgba(31,32,36,0.22)] animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e6e2dc] bg-white px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#e9eef7] text-[#2f3b56]">
              {activeTab === 'translate' ? (
                <Languages className="h-5 w-5" />
              ) : (
                <Mic className="h-5 w-5" />
              )}
            </span>
            <div>
              <h2 className="font-display text-xl font-medium tracking-tight text-[#1f2024]">
                {activeTab === 'translate' ? 'Live Voice Translate' : 'Voice Role Finder'}
              </h2>
              <p className="text-xs text-[#5a5e68]">
                {activeTab === 'translate'
                  ? 'Real-time speech translation in Telugu, Hindi, Tamil & more'
                  : 'Ask which companies match your region, role, work mode, or pay'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {activeTab === 'search' && ttsSupported && (
              <button
                type="button"
                onClick={() => {
                  if (voiceOutputEnabled) stopSpeaking();
                  setVoiceOutputEnabled((v) => !v);
                }}
                aria-label={voiceOutputEnabled ? 'Mute voice replies' : 'Enable voice replies'}
                title={voiceOutputEnabled ? 'Voice replies on' : 'Voice replies muted'}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
                  voiceOutputEnabled
                    ? 'border-[#d6dbe6] bg-[#e9eef7] text-[#2f3b56]'
                    : 'border-[#e6e2dc] bg-white text-[#787d87] hover:text-[#1f2024]'
                }`}
              >
                {voiceOutputEnabled ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close voice assistant"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#e6e2dc] bg-white text-[#5a5e68] transition-colors hover:bg-[#f1ede7] hover:text-[#1f2024]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex border-b border-[#e6e2dc] bg-[#f6f3ee] px-6 py-2">
          <div className="inline-flex w-full rounded-full bg-white p-1 border border-[#e6e2dc]">
            <button
              type="button"
              onClick={() => setActiveTab('search')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'search'
                  ? 'bg-[#2f3b56] text-[#fbf9f7]'
                  : 'text-[#5a5e68] hover:text-[#1f2024]'
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
              Voice Search
            </button>
            <button
              type="button"
              onClick={() => {
                stopListening(true);
                stopSpeaking();
                setActiveTab('translate');
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'translate'
                  ? 'bg-[#2f3b56] text-[#fbf9f7]'
                  : 'text-[#5a5e68] hover:text-[#1f2024]'
              }`}
            >
              <Languages className="h-3.5 w-3.5" />
              Live Translate
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {activeTab === 'translate' ? (
            <LiveTranslatePanel
              active={open && activeTab === 'translate'}
              onSearchTranslatedText={(text) => {
                setActiveTab('search');
                void submitVoiceQuery(text);
              }}
            />
          ) : (
          <>
          {/* Mic + Transcript Control */}
          <div className="rounded-3xl border border-[#e6e2dc] bg-white p-5">
            <div className="flex flex-col items-center text-center">
              <button
                type="button"
                onClick={toggleMic}
                disabled={isProcessing}
                aria-label={isListening ? 'Stop listening' : 'Start speaking'}
                className={`flex h-20 w-20 items-center justify-center rounded-full transition-all duration-200 disabled:opacity-60 ${
                  isListening
                    ? 'bg-[#c94a38] text-white ring-8 ring-[#f6e9e6] scale-105'
                    : 'bg-[#2f3b56] text-[#fbf9f7] shadow-[0_10px_28px_rgba(47,59,86,0.25)] hover:bg-[#222b40]'
                }`}
              >
                {isListening ? (
                  <Square className="h-6 w-6 fill-current" />
                ) : speechSupported ? (
                  <Mic className="h-8 w-8" />
                ) : (
                  <MicOff className="h-7 w-7" />
                )}
              </button>

              <p className="mt-3 text-sm font-medium text-[#1f2024]">
                {isListening
                  ? 'Listening... I’ll reply 1s after you finish'
                  : isProcessing
                    ? 'Finding matching companies...'
                    : speechSupported
                      ? 'Tap the microphone and ask where to apply'
                      : 'Voice input unavailable — type your filter request below'}
              </p>

              {(interimText || (isListening && !interimText)) && (
                <p className="mt-1.5 min-h-[1.25rem] text-sm text-[#5a5e68] italic">
                  {interimText || 'Go ahead — pause 1 second when you finish speaking'}
                </p>
              )}
            </div>

            <form onSubmit={handleTextSubmit} className="mt-4 flex items-center gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder='e.g. "TCS or Infosys jobs in Mumbai or Bengaluru"'
                aria-label="Voice or typed filter query"
                className="h-11 flex-1 rounded-full border border-[#e2ddd5] bg-[#fbf9f7] px-4 text-sm text-[#1f2024] placeholder:text-[#8f939c] focus:border-[#2f3b56] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isProcessing || !inputText.trim()}
                aria-label="Search matching companies"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#2f3b56] text-[#fbf9f7] transition-colors hover:bg-[#222b40] disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>

            {errorMsg && (
              <p className="mt-3 rounded-xl bg-[#f6e9e6] px-3.5 py-2.5 text-xs font-medium text-[#7b2e26]">
                {errorMsg}
              </p>
            )}
          </div>

          {/* Starter voice examples when no results yet */}
          {!hasAsked && !isProcessing && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[#787d87]">
                Try asking
              </p>
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {SAMPLE_PROMPTS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => void submitVoiceQuery(sample)}
                    className="rounded-2xl border border-[#e6e2dc] bg-white px-4 py-3 text-left text-sm text-[#2e3138] transition-colors hover:border-[#2f3b56]/40 hover:bg-[#e9eef7]/50"
                  >
                    “{sample}”
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Results */}
          {hasAsked && (
            <div className="space-y-4 animate-fade-in">
              {/* Spoken reply card */}
              <div className="rounded-3xl bg-[#e9eef7] p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    {lastQuery && (
                      <p className="text-xs text-[#4e5361]">Heard: “{lastQuery}”</p>
                    )}
                    <p className="mt-1.5 text-[15px] leading-relaxed font-medium text-[#1f2024]">
                      {isProcessing && !spokenReply
                        ? 'Analyzing your question...'
                        : spokenReply}
                    </p>
                    {notice && (
                      <p className="mt-2 text-xs text-[#4e5361]">{notice}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {ttsSupported && spokenReply && (
                      <button
                        type="button"
                        onClick={() =>
                          isSpeaking ? stopSpeaking() : speakText(spokenReply)
                        }
                        aria-label={isSpeaking ? 'Stop speaking' : 'Read answer aloud'}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-[#2f3b56] hover:bg-white"
                      >
                        {isSpeaking ? (
                          <Square className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Volume2 className="h-4 w-4" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={clearAll}
                      aria-label="Reset voice search"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-[#4e5361] hover:bg-white hover:text-[#1f2024]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Active filter chips */}
                {filterChips.length > 0 && (
                  <div className="mt-3.5 flex flex-wrap gap-1.5">
                    {filterChips.map((chip) => (
                      <button
                        key={chip.key}
                        type="button"
                        onClick={() => removeFilter(chip.key)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-medium text-[#2f3b56] transition-colors hover:bg-[#f6e9e6] hover:text-[#7b2e26]"
                        title="Click to remove filter"
                      >
                        <span>{chip.label}</span>
                        <X className="h-3 w-3" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Matching companies */}
              {matchedCompanies.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-medium uppercase tracking-wider text-[#5a5e68]">
                      Companies you can apply to ({matchedCompanies.length})
                    </h3>
                    {parserMode === 'gemini' && (
                      <span className="text-[11px] text-[#787d87]">Parsed with Gemini</span>
                    )}
                  </div>

                  {matchedCompanies.map((comp) => {
                    const catalogCompany = comp.companySlug
                      ? getCompanyBySlug(comp.companySlug)
                      : undefined;
                    const companyJobs = matchedJobs.filter((j) =>
                      comp.jobIds.includes(j.id),
                    );
                    const primaryJob = companyJobs[0];

                    return (
                      <div
                        key={comp.companySlug || comp.companyName}
                        className="rounded-2xl border border-[#e6e2dc] bg-white p-4"
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="flex items-start gap-3">
                            <span
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-display text-sm font-medium"
                              style={{
                                backgroundColor: catalogCompany?.pastelBg ?? '#e9eef7',
                                color: catalogCompany?.accentInk ?? '#2f3b56',
                              }}
                            >
                              {catalogCompany?.monogram ?? (
                                <Building2 className="h-4 w-4" />
                              )}
                            </span>
                            <div>
                              <h4 className="font-display text-lg font-medium leading-tight text-[#1f2024]">
                                {comp.companyName}
                              </h4>
                              <p className="mt-0.5 text-xs text-[#5a5e68]">
                                {comp.locationSummary} · {comp.roleCount}{' '}
                                {comp.roleCount === 1 ? 'open role' : 'open roles'}
                              </p>
                              <ul className="mt-2 space-y-1">
                                {companyJobs.slice(0, 2).map((job) => (
                                  <li key={job.id}>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onClose();
                                        onOpenDetail(job);
                                      }}
                                      className="text-left text-xs font-medium text-[#2f3b56] hover:underline"
                                    >
                                      {job.title} ({job.workMode})
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {catalogCompany && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenCompany(catalogCompany.slug);
                                }}
                                className="rounded-full border border-[#e6e2dc] px-3.5 py-1.5 text-xs font-medium text-[#2e3138] transition-colors hover:bg-[#f4f1ec]"
                              >
                                Company
                              </button>
                            )}
                            {primaryJob && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onApplyJob(primaryJob);
                                }}
                                className="rounded-full bg-[#2f3b56] px-3.5 py-1.5 text-xs font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40]"
                              >
                                Apply
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : filterChips.length > 0 ? (
                <div className="rounded-2xl border border-[#e6e2dc] bg-white p-6 text-center">
                  <p className="text-sm text-[#5a5e68]">
                    Try removing one of the filter chips above or ask for cities like
                    Mumbai, Hyderabad, Bengaluru, Delhi NCR, Pune, or Chennai.
                  </p>
                </div>
              ) : null}
            </div>
          )}
          </>
          )}
        </div>

        {/* Footer */}
        {activeTab === 'search' && activeFilters && matchedCompanies.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-[#e6e2dc] bg-white px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs text-[#5a5e68] tabular-nums">
              {matchedJobs.length} {matchedJobs.length === 1 ? 'role' : 'roles'} across{' '}
              {matchedCompanies.length}{' '}
              {matchedCompanies.length === 1 ? 'company' : 'companies'}
            </span>
            <button
              type="button"
              onClick={() => {
                onApplyFilters(activeFilters);
                onClose();
              }}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#2f3b56] px-5 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40]"
            >
              View filtered roles
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
