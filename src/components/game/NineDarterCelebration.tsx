/** @file [A] Celebrates a perfect leg with gold confetti and a dismissible overlay. */
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import confetti from 'canvas-confetti';
import { Trophy } from 'lucide-react';

/** [A] Runs a bounded confetti sequence and cleans up its timers and canvas on dismissal. */
export function NineDarterCelebration({ playerName, language, onDismiss }: {
  playerName: string;
  language: 'fi' | 'en';
  onDismiss: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previousFocus = document.activeElement;
    closeButton.current?.focus();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fire = canvas.current ? confetti.create(canvas.current, { resize: true }) : null;
    let bursts = 0;
    const timer = window.setInterval(() => {
      if (!reducedMotion) {
        for (const x of [0.1, 0.9]) fire?.({ particleCount: 45, spread: 85, origin: { x, y: 0.6 },
          colors: ['#facc15', '#fff7cd', '#5DB283'], ticks: 150, disableForReducedMotion: true });
      }
      if (++bursts >= 6) window.clearInterval(timer);
    }, 350);
    return () => {
      window.clearInterval(timer);
      fire?.reset();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);
  const isFi = language === 'fi';
  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="nine-darter-title" data-keep-dark
      onKeyDown={event => { if (event.key === 'Escape') onDismiss(); if (event.key === 'Tab') { event.preventDefault(); closeButton.current?.focus(); } }}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 backdrop-blur-md">
      <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
      <div className="relative w-full max-w-lg rounded-3xl border border-amber-300/70 bg-[#171710] p-6 text-center shadow-[0_0_100px_#facc1533] sm:p-10">
        <Trophy aria-hidden="true" className="mx-auto mb-4 size-12 text-amber-300" />
        <h2 id="nine-darter-title" className="text-4xl font-black text-amber-200 sm:text-6xl">NINE DARTER</h2>
        <p className="my-4 text-7xl font-black text-white">9</p>
        <p className="text-lg font-semibold text-white">{playerName}</p>
        <p className="mt-2 text-amber-100">{isFi ? '501 pistettä. 9 tikkaa. Täydellinen legi.' : '501 points. 9 darts. A perfect leg.'}</p>
        <button ref={closeButton} type="button" onClick={onDismiss}
          className="mt-6 min-h-12 w-full rounded-xl bg-amber-300 px-5 font-bold text-black focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
          {isFi ? 'Jatka peliä' : 'Continue'}
        </button>
      </div>
    </div>, document.body
  );
}
