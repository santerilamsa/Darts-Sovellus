/** @file Ääni-, teema- ja kieliasetusten vienti selaimeen (ääniefektit, <html>-luokat ja lang-attribuutti). */
import { useEffect } from 'react';
import { sounds } from '../engine/audio';
import type { AppSettings } from '../types/darts';

export function useAppearance(settings: AppSettings): void {
  // Synchronize audio setting
  useEffect(() => {
    sounds.enabled = settings.soundEnabled;
  }, [settings.soundEnabled]);

  // [A] Teema: vaalea tila lisää <html>-elementtiin luokan theme-light (värit index.css:ssä).
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('theme-light', settings.theme === 'light');
    root.classList.toggle('dark', settings.theme !== 'light');
  }, [settings.theme]);

  // [A] Sivun kieli seuraa kieliasetusta (ruudunlukijat ja selaimen käännöstyökalut).
  useEffect(() => {
    document.documentElement.lang = settings.language;
  }, [settings.language]);
}
