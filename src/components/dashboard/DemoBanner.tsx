import React from 'react';
import { FlaskConical } from 'lucide-react';

interface DemoBannerProps {
  language: 'fi' | 'en';
  onRemove: () => void;
}

/** Muistuttaa, että näkyvä data on keksittyä esimerkkidataa, ja tarjoaa sen poiston. */
export const DemoBanner: React.FC<DemoBannerProps> = ({ language, onRemove }) => {
  const isFi = language === 'fi';
  return (
    <div
      role="status"
      className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-accent/30 bg-accent/10 px-4 py-3 text-xs text-stone-200"
    >
      <FlaskConical className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
      <p className="flex-1 min-w-[12rem]">
        {isFi
          ? 'Näet keksittyä esimerkkidataa. Se ei tallennu tilille eikä pilveen, ja omat pelisi säilyvät, kun poistat sen.'
          : 'You are viewing made-up sample data. It is never saved to an account or the cloud, and your own games are kept when you remove it.'}
      </p>
      <button
        type="button"
        onClick={onRemove}
        className="px-3 py-2 rounded-lg font-semibold bg-raised text-stone-200 hover:text-chalk min-h-[40px]"
      >
        {isFi ? 'Poista esimerkkidata' : 'Remove sample data'}
      </button>
    </div>
  );
};
