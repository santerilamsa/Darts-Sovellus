/** @file Poistaa pelaajan odottavasta huoneesta, kun välilehti suljetaan tai sivu ladataan uudelleen. */

import { useEffect, useRef } from 'react';
import { activeFirebaseConfig, auth } from '../../firebase/config';
import { lobbyExit, sendLobbyExit, type LobbyRoom } from '../../firebase/leaveOnClose';

// Kirjautumistunniste haetaan valmiiksi, koska sivun sulkeutuessa ei ehditä odottaa sen hakua.
// Tunniste on voimassa tunnin; kirjasto uusii sen tarvittaessa.
const TOKEN_REFRESH_MS = 10 * 60 * 1000;

const restBase = () =>
  `https://firestore.googleapis.com/v1/projects/${activeFirebaseConfig.projectId}` +
  `/databases/${activeFirebaseConfig.firestoreDatabaseId || '(default)'}/documents`;

/**
 * `getTarget` palauttaa huoneen viimeisimmän tilan. Käynnissä olevaan peliin ei kosketa: siitä poistuminen on
 * luovutus, ja sen hoitaa luovutuksen aikakatkaisu.
 */
export function useLeaveLobbyOnClose(getTarget: () => LobbyRoom | null, userId: string | undefined): void {
  const getTargetRef = useRef(getTarget);
  getTargetRef.current = getTarget;
  const tokenRef = useRef<string | null>(null);

  // Haetaan tunniste jokaisella renderöinnillä (esim. kun huoneen tila muuttuu). Kirjasto palauttaa voimassa olevan
  // tunnisteen välimuistista, joten tämä ei tee verkkopyyntöä; näin tunniste on valmiina heti aulaan tultaessa.
  const refreshToken = () => {
    const user = auth.currentUser;
    if (!user || user.uid !== userId) return;
    user
      .getIdToken()
      .then((token) => {
        if (auth.currentUser?.uid === userId) tokenRef.current = token;
      })
      .catch(() => {});
  };
  const refreshRef = useRef(refreshToken);
  refreshRef.current = refreshToken;
  useEffect(() => refreshRef.current());

  useEffect(() => {
    if (!userId) return;
    tokenRef.current = null;
    const refreshToken = () => refreshRef.current();
    refreshToken();
    const timer = window.setInterval(refreshToken, TOKEN_REFRESH_MS);

    const onPageHide = (event: PageTransitionEvent) => {
      // persisted: sivu jää selaimen välimuistiin ja voi palata sellaisenaan, joten huoneesta ei poistuta.
      if (event.persisted || !tokenRef.current || auth.currentUser?.uid !== userId) return;
      const target = getTargetRef.current();
      const exit = target && lobbyExit(target, userId);
      if (exit) sendLobbyExit(exit, restBase(), tokenRef.current);
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [userId]);
}
