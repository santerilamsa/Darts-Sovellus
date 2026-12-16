/** @file Poistaa pelaajan huoneesta, kun näkymä suljetaan ilman Poistu-painiketta: sivunvaihto, välilehden
 * sulkeminen tai uudelleenlataus. */

import { useEffect, useRef } from 'react';
import { auth, firestoreRestBase } from '../../firebase/config';
import { lobbyExit, sendLobbyExit, type LobbyExit, type LobbyRoom } from '../../firebase/leaveOnClose';
import { FirestoreService } from '../../firebase/service';
import { useOnUnmount } from './useOnUnmount';

// Kirjautumistunniste haetaan valmiiksi, koska sivun sulkeutuessa ei ehditä odottaa sen hakua.
// Tunniste on voimassa tunnin; kirjasto uusii sen tarvittaessa.
const TOKEN_REFRESH_MS = 10 * 60 * 1000;

/** Sama poistuminen kirjaston kautta, kun sivu pysyy auki (sivunvaihto sovelluksen sisällä). */
function leaveInApp(target: LobbyRoom, exit: LobbyExit, userId: string): Promise<unknown> {
  const code = target.room.roomCode;
  const remove = exit.type === 'delete';
  switch (target.kind) {
    case 'x01':
      return remove ? FirestoreService.deleteRoom(code) : FirestoreService.leaveRoom(code, userId);
    case 'cricket':
      return remove ? FirestoreService.deleteCricketRoom(code) : FirestoreService.leaveCricketRoom(code, userId);
    case 'practice':
      if (remove) return FirestoreService.deletePracticeRoom(code);
      return target.room.status === 'waiting'
        ? FirestoreService.leavePracticeRoom(code, userId)
        : FirestoreService.exitFinishedPracticeRoom(code, userId);
    case 'party':
      if (remove) return FirestoreService.deletePartyRoom(code);
      return target.room.status === 'waiting'
        ? FirestoreService.leavePartyRoom(code, userId)
        : FirestoreService.markLeftPartyRoom(code, userId);
  }
}

/**
 * `getTarget` palauttaa huoneen viimeisimmän tilan, tai null, kun huoneesta on jo poistuttu. Kesken olevaan omaan
 * peliin ei kosketa: siitä poistuminen on luovutus, ja sen hoitaa luovutuksen aikakatkaisu.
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

  useOnUnmount(() => {
    // Uloskirjautuneena kirjoitus ei enää onnistuisi.
    if (!userId || auth.currentUser?.uid !== userId) return;
    const target = getTargetRef.current();
    const exit = target && lobbyExit(target, userId);
    if (exit) leaveInApp(target, exit, userId).catch((err) => console.warn('Huoneesta poistuminen epäonnistui:', err));
  });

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
      if (exit) sendLobbyExit(exit, firestoreRestBase(), tokenRef.current);
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [userId]);
}
