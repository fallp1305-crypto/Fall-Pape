import React, { useEffect, useState } from 'react';
import { Package } from 'lucide-react';

interface MediaFallbackProps {
  src?: string;
  alt: string;
  className?: string;
  label?: string;
}

export const MediaFallback: React.FC<MediaFallbackProps> = ({ src, alt, className = '', label }) => {
  const [failed, setFailed] = useState(false);
  const normalizedSrc = src?.startsWith('/src/assets/') ? `.${src}` : src;

  useEffect(() => {
    setFailed(false);
  }, [normalizedSrc]);

  if (!normalizedSrc || failed) {
    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-stone-100 via-stone-200/70 to-stone-100 dark:from-stone-900 dark:via-stone-800 dark:to-stone-900 text-stone-500 dark:text-stone-400 p-4 text-center ${className}`}
      >
        <Package className="w-8 h-8 mb-2 opacity-60" strokeWidth={1.5} />
        <span className="text-xs font-medium line-clamp-2 max-w-[180px]">{label || alt}</span>
      </div>
    );
  }

  return (
    <img
      src={normalizedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
};
