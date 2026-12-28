import {useRef, useState, type ChangeEvent, type DragEvent} from 'react';
import {FileText, Loader2, Trash2, Upload, CheckCircle2, RefreshCw} from 'lucide-react';

export interface SavedResumeData {
  fileName: string;
  fileSizeLabel: string;
  uploadedAt: number;
  fullName: string;
  email: string;
  portfolioUrl: string;
  headline: string;
  yearsExperience: number | null;
  skills: string[];
  summary: string;
}

const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 MB
const STORAGE_KEY_PREFIX = 'hireai_saved_resume_';

function getStorageKey(uid?: string | null): string {
  return `${STORAGE_KEY_PREFIX}${uid && uid.trim() ? uid.trim() : 'guest'}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function loadSavedResume(uid?: string | null): SavedResumeData | null {
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedResumeData>;
    if (!parsed || typeof parsed.fileName !== 'string') return null;
    return {
      fileName: parsed.fileName,
      fileSizeLabel: typeof parsed.fileSizeLabel === 'string' ? parsed.fileSizeLabel : '',
      uploadedAt: typeof parsed.uploadedAt === 'number' ? parsed.uploadedAt : Date.now(),
      fullName: typeof parsed.fullName === 'string' ? parsed.fullName : '',
      email: typeof parsed.email === 'string' ? parsed.email : '',
      portfolioUrl: typeof parsed.portfolioUrl === 'string' ? parsed.portfolioUrl : '',
      headline: typeof parsed.headline === 'string' ? parsed.headline : '',
      yearsExperience:
        typeof parsed.yearsExperience === 'number' && Number.isFinite(parsed.yearsExperience)
          ? parsed.yearsExperience
          : null,
      skills: Array.isArray(parsed.skills)
        ? parsed.skills.filter((s): s is string => typeof s === 'string').slice(0, 15)
        : [],
      summary: typeof parsed.summary === 'string' ? parsed.summary : '',
    };
  } catch {
    return null;
  }
}

export function persistSavedResume(data: SavedResumeData, uid?: string | null): void {
  try {
    localStorage.setItem(getStorageKey(uid), JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearSavedResume(uid?: string | null): void {
  try {
    localStorage.removeItem(getStorageKey(uid));
  } catch {
    // Ignore storage errors gracefully
  }
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      if (!base64) {
        reject(new Error('Could not read the selected file.'));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

interface ResumeUploadCardProps {
  compact?: boolean;
  uid?: string | null;
  savedResume: SavedResumeData | null;
  onParsed: (data: SavedResumeData) => void;
  onClear?: () => void;
  title?: string;
  subtitle?: string;
}

export function ResumeUploadCard({
  compact = false,
  uid,
  savedResume,
  onParsed,
  onClear,
  title = 'Upload your resume',
  subtitle = 'PDF, TXT, or MD up to 4 MB — auto-fills your details.',
}: ResumeUploadCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState('');

  const handleFile = async (file: File) => {
    setError('');
    const lowerName = file.name.toLowerCase();

    if (lowerName.endsWith('.doc') || lowerName.endsWith('.docx')) {
      setError('Word files (.doc/.docx) are not supported yet. Please save as PDF or TXT and upload again.');
      return;
    }

    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isText =
      file.type === 'text/plain' ||
      file.type === 'text/markdown' ||
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.md');

    if (!isPdf && !isText) {
      setError('Please choose a PDF, TXT, or MD resume file.');
      return;
    }

    if (file.size === 0) {
      setError('The selected file is empty.');
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setError(`File is ${formatFileSize(file.size)}. Please upload a resume under 4 MB.`);
      return;
    }

    setParsing(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 20000);

    try {
      let bodyPayload: Record<string, unknown>;
      if (isPdf) {
        const dataBase64 = await readFileAsBase64(file);
        bodyPayload = {
          fileName: file.name,
          mimeType: 'application/pdf',
          dataBase64,
        };
      } else {
        const rawText = await file.text();
        bodyPayload = {
          fileName: file.name,
          mimeType: lowerName.endsWith('.md') ? 'text/markdown' : 'text/plain',
          rawText,
        };
      }

      const response = await fetch('/api/resume/parse', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(bodyPayload),
        signal: controller.signal,
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(
          typeof data?.error === 'string'
            ? data.error
            : 'Could not parse your resume right now. Please try again.',
        );
        return;
      }

      const saved: SavedResumeData = {
        fileName: typeof data.fileName === 'string' ? data.fileName : file.name,
        fileSizeLabel: formatFileSize(file.size),
        uploadedAt: Date.now(),
        fullName: typeof data.fullName === 'string' ? data.fullName : '',
        email: typeof data.email === 'string' ? data.email : '',
        portfolioUrl: typeof data.portfolioUrl === 'string' ? data.portfolioUrl : '',
        headline: typeof data.headline === 'string' ? data.headline : '',
        yearsExperience:
          typeof data.yearsExperience === 'number' && Number.isFinite(data.yearsExperience)
            ? data.yearsExperience
            : null,
        skills: Array.isArray(data.skills)
          ? data.skills.filter((s: unknown): s is string => typeof s === 'string').slice(0, 15)
          : [],
        summary: typeof data.summary === 'string' ? data.summary : '',
      };

      persistSavedResume(saved, uid);
      onParsed(saved);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError('Reading your resume took too long. Please try again or paste a summary below.');
      } else {
        setError('Could not upload your resume. Please check your connection and try again.');
      }
    } finally {
      window.clearTimeout(timeoutId);
      setParsing(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!parsing) setDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (parsing) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const handleRemove = () => {
    setError('');
    clearSavedResume(uid);
    if (inputRef.current) inputRef.current.value = '';
    onClear?.();
  };

  return (
    <div className="space-y-2.5">
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
        onChange={handleInputChange}
        className="sr-only"
        aria-label={title}
      />

      {savedResume && !parsing ? (
        <div className="rounded-2xl border border-[#cde0d8] bg-[#e6f0ec] p-3.5 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#27443c]">
                <FileText className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#27443c]" />
                  <p className="truncate text-sm font-medium text-[#1f2024]">
                    {savedResume.fileName}
                  </p>
                </div>
                <p className="mt-0.5 text-xs text-[#3e4f49]">
                  {[
                    savedResume.fileSizeLabel,
                    savedResume.skills.length > 0
                      ? `${savedResume.skills.length} skills extracted`
                      : null,
                    typeof savedResume.yearsExperience === 'number'
                      ? `${savedResume.yearsExperience} yrs exp`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-white px-3 text-xs font-medium text-[#1f2024] transition-colors hover:bg-[#f4f1ec]"
              >
                <RefreshCw className="h-3 w-3" />
                Replace
              </button>
              <button
                type="button"
                onClick={handleRemove}
                aria-label="Remove uploaded resume"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#6e2f27] transition-colors hover:bg-[#f6e9e6]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {!compact && savedResume.skills.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {savedResume.skills.slice(0, 10).map((skill) => (
                <span
                  key={skill}
                  className="rounded-md bg-white/80 px-2 py-0.5 text-xs font-medium text-[#27443c]"
                >
                  {skill}
                </span>
              ))}
              {savedResume.skills.length > 10 && (
                <span className="px-1 py-0.5 text-xs text-[#3e4f49]">
                  +{savedResume.skills.length - 10} more
                </span>
              )}
            </div>
          )}

          {!compact && savedResume.summary && (
            <p className="mt-3 border-t border-[#cde0d8] pt-3 text-xs leading-relaxed text-[#2f3d38]">
              {savedResume.summary}
            </p>
          )}
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={() => !parsing && inputRef.current?.click()}
          onKeyDown={(e) => {
            if (!parsing && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-dashed transition-colors ${
            compact ? 'px-4 py-3' : 'flex-col px-5 py-6 text-center sm:flex-row sm:text-left'
          } ${
            dragging
              ? 'border-[#2f3b56] bg-[#e9eef7]'
              : 'border-[#cfc8be] bg-[#fbf9f7] hover:border-[#2f3b56]/60 hover:bg-[#f4f1ec]/70'
          } ${parsing ? 'cursor-wait opacity-80' : ''}`}
        >
          <div
            className={`flex items-center gap-3 ${
              compact ? '' : 'flex-col sm:flex-row'
            }`}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e9eef7] text-[#2f3b56]">
              {parsing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
            </div>
            <div>
              <p className="text-sm font-medium text-[#1f2024]">
                {parsing ? 'Reading your resume...' : title}
              </p>
              <p className="mt-0.5 text-xs text-[#5a5e68]">
                {parsing ? 'Extracting name, skills, experience, and summary.' : subtitle}
              </p>
            </div>
          </div>

          {!parsing && (
            <span className="inline-flex h-8 shrink-0 items-center rounded-full border border-[#d9d2c8] bg-white px-3.5 text-xs font-medium text-[#1f2024]">
              Choose file
            </span>
          )}
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-[#f6e9e6] px-3.5 py-2 text-xs font-medium text-[#6e2f27]"
        >
          {error}
        </p>
      )}
    </div>
  );
}
