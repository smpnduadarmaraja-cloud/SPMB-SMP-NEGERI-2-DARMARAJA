import { useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { DEFAULT_CREST_IMAGE } from '../lib/defaults';
import { isSafeDataUri } from '../lib/utils';

interface SchoolLogoProps {
  logoData?: string;
  schoolName: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-8 h-8',
  md: 'w-11 h-11',
  lg: 'w-16 h-16',
};

export function SchoolLogo({ logoData, schoolName, size = 'sm', className = '' }: SchoolLogoProps) {
  const [failed, setFailed] = useState(false);
  const src =
    logoData && isSafeDataUri(logoData, false) ? logoData : DEFAULT_CREST_IMAGE;

  if (failed) {
    return (
      <div
        className={`${SIZE_MAP[size]} rounded-md bg-brand-soft text-brand flex items-center justify-center shrink-0 border border-slate-200 ${className}`}
        aria-hidden="true"
      >
        <GraduationCap className={size === 'lg' ? 'w-8 h-8' : size === 'md' ? 'w-5 h-5' : 'w-4 h-4'} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`Logo ${schoolName}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${SIZE_MAP[size]} rounded-md object-contain bg-white border border-slate-200 p-0.5 shrink-0 ${className}`}
    />
  );
}
