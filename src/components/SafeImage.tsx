import {useState} from 'react';
import {Building2} from 'lucide-react';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  fallbackLabel?: string;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
}

export function SafeImage({
  src,
  alt,
  className = 'h-full w-full object-cover',
  fallbackClassName = 'bg-[#e6f0ec]',
  fallbackLabel = 'HireAI Studio',
  loading = 'lazy',
  fetchPriority = 'auto',
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center text-[#5a5e68] ${fallbackClassName}`}
        role="img"
        aria-label={alt}
      >
        <Building2 className="h-8 w-8 stroke-[1.5] text-[#2f3b56]/70" />
        <span className="font-display text-base text-[#1f2024]">{fallbackLabel}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      fetchPriority={fetchPriority}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
