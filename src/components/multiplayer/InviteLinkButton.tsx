/** @file Aulan kutsulinkkinappi: kopioi linkin, joka avaa liittymisen huoneeseen suoraan. */

import React, { useState } from 'react';
import { Check, Link2 } from 'lucide-react';
import { buildInviteLink } from '../../engine/inviteLink';

/** Kopioi kutsulinkin leikepöydälle. Puhelimessa avataan jakovalikko, jos selain tukee sitä. */
export const InviteLinkButton: React.FC<{ roomCode: string; language?: 'fi' | 'en' }> = ({ roomCode, language = 'fi' }) => {
  const isFi = language === 'fi';
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const url = buildInviteLink(window.location.origin, window.location.pathname, roomCode);
    // Jakovalikko vain kosketuslaitteilla: tietokoneella kopiointi on odotetumpi toiminto.
    if (navigator.share && window.matchMedia?.('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: 'Darts Pro', text: isFi ? 'Liity tikkapeliin' : 'Join my darts game', url });
        return;
      } catch {
        // Käyttäjä sulki jakovalikon tai jako epäonnistui: kopioidaan linkki varmuuden vuoksi.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.warn('Kutsulinkin kopiointi epäonnistui:', err);
    }
  };

  return (
    <button
      type="button"
      onClick={share}
      data-testid="invite-link-button"
      className="px-3 py-2.5 rounded-lg bg-raised hover:bg-raised-2 text-stone-300 hover:text-chalk transition-colors min-h-[44px] flex items-center gap-1.5 text-xs font-medium"
      title={isFi ? 'Kopioi kutsulinkki' : 'Copy invite link'}
    >
      {copied ? <Check className="w-4 h-4 text-accent" /> : <Link2 className="w-4 h-4" />}
      {copied ? (isFi ? 'Linkki kopioitu' : 'Link copied') : isFi ? 'Kutsulinkki' : 'Invite link'}
    </button>
  );
};
