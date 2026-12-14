/** @file Sähköpostin vahvistuksen tila ja uuden vahvistusviestin lähetys profiilissa. */

import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { MailCheck, Mail } from 'lucide-react';
import { refreshEmailVerified, sendVerificationEmail } from '../../firebase/auth';

interface EmailVerificationCardProps {
  user: User;
  isFi: boolean;
}

export const EmailVerificationCard: React.FC<EmailVerificationCardProps> = ({ user, isFi }) => {
  // Jo vahvistettua osoitetta ei näytetä; vahvistus tässä näkymässä näyttää kuittauksen.
  const [initiallyVerified] = useState(user.emailVerified);
  const [verified, setVerified] = useState(user.emailVerified);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const errorText = (err: unknown) => {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/too-many-requests') {
      return isFi ? 'Viestejä on lähetetty liian monta. Yritä hetken kuluttua uudelleen.' : 'Too many emails sent. Try again later.';
    }
    if (code === 'auth/network-request-failed') return isFi ? 'Verkkoyhteys epäonnistui.' : 'Network request failed.';
    return isFi ? 'Toiminto epäonnistui. Yritä uudelleen.' : 'Action failed. Please try again.';
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } catch (err) {
      setMessage({ text: errorText(err), isError: true });
    } finally {
      setBusy(false);
    }
  };

  const handleResend = () =>
    run(async () => {
      await sendVerificationEmail(user, isFi ? 'fi' : 'en');
      setMessage({
        text: isFi ? `Vahvistuslinkki lähetetty osoitteeseen ${user.email}.` : `Verification link sent to ${user.email}.`,
        isError: false
      });
    });

  const handleCheck = () =>
    run(async () => {
      const isVerified = await refreshEmailVerified(user);
      setVerified(isVerified);
      if (!isVerified) {
        setMessage({
          text: isFi
            ? 'Sähköpostia ei ole vielä vahvistettu. Avaa viestin linkki ja tarkista sitten uudelleen.'
            : 'Your email is not verified yet. Open the link in the email, then check again.',
          isError: true
        });
      }
    });

  if (initiallyVerified) return null;

  return (
    <div className="bg-panel border border-line rounded-xl p-6 sm:p-7 space-y-4">
      <div className="flex items-center gap-2">
        {verified ? <MailCheck className="w-4 h-4 text-accent" /> : <Mail className="w-4 h-4 text-amber-400" />}
        <h3 className="eyebrow">{isFi ? 'Sähköpostin vahvistus' : 'Email Verification'}</h3>
      </div>

      {verified ? (
        <p className="text-sm text-stone-300">
          {isFi ? `Sähköpostiosoite ${user.email} on vahvistettu.` : `Your email ${user.email} is verified.`}
        </p>
      ) : (
        <>
          <p className="text-sm text-stone-300 leading-relaxed">
            {isFi
              ? `Sähköpostiosoitetta ${user.email} ei ole vielä vahvistettu. Vahvistus varmistaa, että saat salasanan palautusviestit perille.`
              : `Your email ${user.email} is not verified yet. Verifying it makes sure password reset emails reach you.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleResend}
              disabled={busy}
              className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-chalk text-ink hover:bg-chalk-hi disabled:opacity-60 min-h-[44px]"
            >
              {isFi ? 'Lähetä vahvistuslinkki' : 'Send verification link'}
            </button>
            <button
              type="button"
              onClick={handleCheck}
              disabled={busy}
              className="px-4 py-2.5 rounded-lg text-xs font-semibold border border-line-strong text-stone-200 hover:bg-raised disabled:opacity-60 min-h-[44px]"
            >
              {isFi ? 'Olen vahvistanut' : 'I have verified'}
            </button>
          </div>
        </>
      )}

      {message && (
        <p role={message.isError ? 'alert' : 'status'} className={`text-xs ${message.isError ? 'text-amber-300' : 'text-accent'}`}>
          {message.text}
        </p>
      )}
    </div>
  );
};
