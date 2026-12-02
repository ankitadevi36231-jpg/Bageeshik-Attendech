import { useState } from 'react';
import { sanitizeExternalUrl } from '../shared/attendance.ts';

interface StudentAvatarProps {
  name: string;
  photoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
}

export function StudentAvatar({ name, photoUrl, size = 'md' }: StudentAvatarProps) {
  const [imgError, setImgError] = useState(false);
  const safeUrl = sanitizeExternalUrl(photoUrl);

  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase() || 'শ';

  const sizeClass =
    size === 'sm'
      ? 'w-9 h-9 text-xs'
      : size === 'lg'
      ? 'w-14 h-14 text-base'
      : 'w-11 h-11 text-sm';

  if (safeUrl && !imgError) {
    return (
      <img
        src={safeUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${sizeClass} rounded-full object-cover border-2 border-white shadow-xs bg-[#EDF2FA] shrink-0`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} rounded-full bg-[#ECE8FF] border border-[#D8CEFF] text-[#4C33DB] font-bold flex items-center justify-center shrink-0 select-none`}
    >
      {initials}
    </div>
  );
}
