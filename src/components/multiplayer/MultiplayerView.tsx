/** @file Creates and joins online rooms and displays the synchronized match. Code provenance requires author verification. */

import React, { useState, useEffect, useRef } from 'react';
import { User } from 'firebase/auth';
import { UserProfile, MatchState, GameMode, FinishRule, StartRule, CricketState } from '../../types/darts';
import { DuelGame, DuelPlayerState, isDuelGame } from '../../engine/practiceDuel';
import {
  FirestoreService,
  OnlineRoomData,
  OnlineCricketRoom as CricketRoomData,
  OnlinePracticeRoom as PracticeRoomData,
  OnlinePartyRoom as PartyRoomData,
  SpectatedRoom
} from '../../firebase/service';
import { createCricket } from '../../engine/cricket';
import { OnlineCricketRoom } from './OnlineCricketRoom';
import { OnlinePracticeRoom } from './OnlinePracticeRoom';
import { OnlinePartyRoom } from './OnlinePartyRoom';
import type { PartyKind } from '../../engine/onlineParty';
import { loginWithGoogle } from '../../firebase/config';
import { finishRuleLabel, initializeMatch, startRuleLabel } from '../../engine/scoring';
import { bestOfText } from '../../engine/matchStats';
import { ActiveGameView } from '../game/ActiveGameView';
import { ForfeitBar, ForfeitConfirm } from './ForfeitControls';
import { useLeaveLobbyOnClose } from './useLeaveLobbyOnClose';
import { RematchControls } from './RematchControls';
import { InviteLinkButton } from './InviteLinkButton';
import { SpectatorView } from './SpectatorView';
import { missedResult, shouldJoinRematch } from '../../engine/rematch';
import { forfeiterRecord, hasForfeited, remainingPlayers } from '../../engine/forfeit';
import {
  Globe,
  Copy,
  Check,
  Play,
  LogIn,
  Plus,
  ArrowRight,
  ShieldAlert,
  Loader2,
  Eye
} from 'lucide-react';

interface MultiplayerViewProps {
  currentUser: User | null;
  profile: UserProfile;
  onFinishMatch: (match: MatchState) => void;
  language?: 'fi' | 'en';
  onLogin?: () => void;
  preferredDoubles?: number[];
  checkoutAlternatives?: number;
  // [AI] Päättynyt verkko-Cricket tallennetaan tilastoihin (paikalliseen Cricket-historiaan).
  onFinishCricket?: (game: CricketState) => void;
  // Päättynyt verkkoharjoituspeli (Halve-It, Around the Clock, Shanghai, JDC) tallennetaan harjoitushistoriaan.
  onFinishTraining?: (state: DuelPlayerState) => void;
  // Kertoo, onko x01-verkko-ottelu näkyvissä (sovellus piilottaa silloin mobiilin alapalkin).
  onMatchActiveChange?: (active: boolean) => void;
  // Kutsulinkillä (?huone=) avattu huonekoodi: liitytään heti, kun käyttäjä on kirjautunut.
  inviteCode?: string | null;
  // Kutsu on käytetty (onnistui tai ei), joten sovellus unohtaa sen.
  onInviteHandled?: () => void;
}

// [AI] Huonekoodi kryptografisesti satunnaisista merkeistä. Sekoittuvat merkit (0/O, 1/I/L) on jätetty pois.
const ROOM_CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function generateRoomCode(): string {
  const bytes = new Uint32Array(6);
  crypto.getRandomValues(bytes);
  return 'DART-' + Array.from(bytes, (b) => ROOM_CODE_CHARS[b % ROOM_CODE_CHARS.length]).join('');
}

/** Creates and joins online rooms and displays the synchronized match.  @remarks Code provenance requires author verification. */
export const MultiplayerView: React.FC<MultiplayerViewProps> = ({
  currentUser,
  profile,
  onFinishMatch,
  language = 'fi',
  onLogin,
  preferredDoubles,
  checkoutAlternatives,
  onFinishCricket,
  onFinishTraining,
  onMatchActiveChange,
  inviteCode,
  onInviteHandled
}) => {
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [currentRoom, setCurrentRoom] = useState<OnlineRoomData | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // [AI] Kesken olevasta ottelusta poistuminen on luovutus, joten se vahvistetaan ensin.
  const [confirmForfeit, setConfirmForfeit] = useState(false);
  const [isForfeiting, setIsForfeiting] = useState(false);
  // Katsojatila: huonetta seurataan liittymättä peliin.
  const [spectating, setSpectating] = useState<SpectatedRoom | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);

  // Match configuration for new room
  const [mode, setMode] = useState<GameMode>(501);
  // [AI] Cricket-huone ja huonetyypin valinnat: Cricket on oma pelimuotonsa, harjoituspeli valitaan pudotusvalikosta.
  const [currentCricketRoom, setCurrentCricketRoom] = useState<CricketRoomData | null>(null);
  const [isCricketMode, setIsCricketMode] = useState(false);
  const [practiceGame, setPracticeGame] = useState<'' | '101' | DuelGame>('');
  const [currentPracticeRoom, setCurrentPracticeRoom] = useState<PracticeRoomData | null>(null);
  // Seurapeli (Killer tai Shanghai) korvaa pelimuodon kuten harjoittelukin.
  const [partyGame, setPartyGame] = useState<'' | PartyKind>('');
  const [currentPartyRoom, setCurrentPartyRoom] = useState<PartyRoomData | null>(null);
  const [finishRule, setFinishRule] = useState<FinishRule>('double_out');
  // [AI] Verkko-x01:n aloitussääntö ja ottelun pituus kuten paikallisessa pelissä.
  const [startRule, setStartRule] = useState<StartRule>('straight_in');
  const [setsToWin, setSetsToWin] = useState(1);
  const [legsToWin, setLegsToWin] = useState(2);

  const isFi = language === 'fi';

  // [AI] Päättynyt verkkopeli tallennetaan jokaiselle pelaajalle (myös häviäjille) täsmälleen kerran.
  // Ref pitää uusimman onFinishMatch-funktion, koska huonekuuntelija luodaan vain kerran per huone.
  const onFinishMatchRef = useRef(onFinishMatch);
  onFinishMatchRef.current = onFinishMatch;
  const savedMatchIdsRef = useRef<Set<string>>(new Set());
  const saveFinishedMatchOnce = (match: MatchState) => {
    if (!match.isFinished || savedMatchIdsRef.current.has(match.id)) return;
    savedMatchIdsRef.current.add(match.id);
    onFinishMatchRef.current(match);
  };

  // [AI] Huoneen viimeisin tila kuuntelijan käyttöön (kuuntelija luodaan vain kerran per huone).
  const currentRoomRef = useRef(currentRoom);
  currentRoomRef.current = currentRoom;
  const profileRef = useRef(profile);
  profileRef.current = profile;

  // Huone, josta pelaaja on juuri poistunut. Kuuntelija voi vielä saada poistumisen jälkeisen päivityksen ennen
  // kuin React ehtii purkaa sen, ja ilman tätä päivitys palauttaisi pelaajan huoneeseen.
  const exitedRoomRef = useRef<string | null>(null);
  const exitRoom = () => {
    exitedRoomRef.current = currentRoomRef.current?.roomCode ?? null;
    setCurrentRoom(null);
  };

  // Listen to room updates
  useEffect(() => {
    if (!currentRoom?.roomCode) return;
    const code = currentRoom.roomCode;
    // Samaan huoneeseen voi liittyä myöhemmin uudelleen.
    if (exitedRoomRef.current === code) exitedRoomRef.current = null;

    const unsubscribe = FirestoreService.subscribeToRoom(
      code,
      (updatedRoom) => {
        if (exitedRoomRef.current === code) return;
        const previous = currentRoomRef.current;
        currentRoomRef.current = updatedRoom;
        setCurrentRoom(updatedRoom);
        // [AI] Kaikki pelaajat saavat päättyneen ottelun historiaansa, ei vain voittavan heiton tekijä.
        if (updatedRoom.matchState) saveFinishedMatchOnce(updatedRoom.matchState);
        const uid = currentUser?.uid;
        if (!uid || !previous?.matchState || !updatedRoom.matchState) return;
        // Päättymisen päivitys voi jäädä välistä: uusinta on säilyttänyt päättyneen ottelun.
        const missed = missedResult(previous.matchState.id, updatedRoom.matchState.id, updatedRoom.previousMatch, uid);
        if (missed) saveFinishedMatchOnce(missed);
        // Isäntä aloitti uusinnan: tulosnäkymässä vielä oleva pelaaja liittyy takaisin samaan huoneeseen.
        const view = (r: OnlineRoomData) => ({
          status: r.status,
          gameId: r.matchState.id,
          memberIds: r.connectedPlayers.map((p) => p.userId)
        });
        if (shouldJoinRematch(view(previous), view(updatedRoom), uid)) {
          FirestoreService.joinRoom(updatedRoom.roomCode, { ...profileRef.current, id: uid }).catch((err) => {
            console.warn('Uusintaan liittyminen epäonnistui:', err);
            setCurrentRoom(null);
            setErrorMsg(isFi ? 'Uusintaan liittyminen epäonnistui.' : 'Could not join the rematch.');
          });
        }
      },
      () => {
        // [AI] Huone poistui (isäntä lähti): palataan aulaan ja kerrotaan syy, ellei peli ollut jo päättynyt.
        const wasFinished = currentRoomRef.current?.status === 'finished';
        const iAmHost = !!currentUser && currentRoomRef.current?.hostUserId === currentUser.uid;
        setCurrentRoom(null);
        // Isäntä poisti huoneen itse, joten hänelle ei näytetä virhettä.
        if (!wasFinished && !iAmHost) {
          setErrorMsg(isFi ? 'Isäntä sulki huoneen.' : 'The host closed the room.');
        }
      },
      () => {
        // [AI] Huoneen kuuntelu katkesi virheeseen: palataan aulaan eikä jäädä jumiin.
        setCurrentRoom(null);
        setErrorMsg(isFi ? 'Yhteys huoneeseen katkesi.' : 'Lost connection to the room.');
      }
    );

    return () => unsubscribe();
  }, [currentRoom?.roomCode]);

  // Sivunvaihto tai välilehden sulkeminen: poistutaan aulasta, ja isännän huone poistetaan.
  useLeaveLobbyOnClose(() => (currentRoom ? { kind: 'x01', room: currentRoom } : null), currentUser?.uid);

  // [AI] Poistuminen huoneesta. Isäntä poistaa päättyneen tai odottavan huoneen,
  // jotta vanhat huoneet eivät jää tietokantaan; odottavan huoneen muut pelaajat saavat ilmoituksen.
  // Kesken olevasta ottelusta poistuminen on luovutus (vahvistetaan ensin, ks. handleForfeitAndLeave).
  const handleLeaveRoom = async () => {
    const room = currentRoom;
    const uid = currentUser?.uid;
    const match = room?.matchState;
    if (
      room?.status === 'playing' &&
      match &&
      uid &&
      !match.isFinished &&
      match.players.some((p) => p.id === uid) &&
      !hasForfeited(match, uid)
    ) {
      setConfirmForfeit(true);
      return;
    }
    // [AI] Liittynyt pelaaja poistetaan odottavasta huoneesta. Jos ottelu ehti alkaa, jäädään näkymään.
    if (room?.status === 'waiting' && uid && room.hostUserId !== uid) {
      try {
        if (!(await FirestoreService.leaveRoom(room.roomCode, uid))) return;
      } catch (err) {
        console.warn('Huoneesta poistuminen epäonnistui:', err);
      }
      exitRoom();
      return;
    }
    exitRoom();
    // Luovuttaneen isännän päättyneen huoneen voi poistaa kuka tahansa pelaaja (säännöt sallivat sen).
    const hostLeft = !!match && hasForfeited(match, room?.hostUserId ?? '');
    const canDelete =
      !!room &&
      !!currentUser &&
      ((room.hostUserId === currentUser.uid && (room.status === 'finished' || room.status === 'waiting')) || // [AI] odottava huone poistuu isännän mukana, muut saavat ilmoituksen
        (room.status === 'finished' && hostLeft));
    if (room && canDelete) {
      try {
        await FirestoreService.deleteRoom(room.roomCode);
      } catch (err) {
        console.warn('Huoneen poisto epäonnistui:', err);
      }
    }
  };

  // [AI] Luovutus ja poistuminen. Jos ottelu päättyy (vastustaja voittaa), luovuttaja saa sen tappiona
  // historiaansa; jos peli jatkuu muilla, luovuttajalle tallennetaan oma päättynyt kopio ilman voittoa.
  const handleForfeitAndLeave = async () => {
    const room = currentRoom;
    if (!room || !currentUser) return;
    setIsForfeiting(true);
    try {
      const next = await FirestoreService.forfeitRoomPlayer(room.roomCode, currentUser.uid);
      saveFinishedMatchOnce(next.isFinished ? next : forfeiterRecord(next));
      setConfirmForfeit(false);
      exitRoom();
    } catch (err) {
      console.error(err);
      setConfirmForfeit(false);
      setErrorMsg(isFi ? 'Luovutus epäonnistui. Yritä uudelleen.' : 'Forfeit failed. Please try again.');
    } finally {
      setIsForfeiting(false);
    }
  };

  /** Creates an online room for the signed-in player.  @remarks Code provenance requires author verification. */
  const handleCreateRoom = async () => {
    if (!currentUser) return;
    setErrorMsg(null);
    setIsCreating(true);

    try {
      // [AI] Arvotaan vapaa huonekoodi, jottei uusi huone törmää olemassa olevaan.
      let code = '';
      for (let attempt = 0; attempt < 5 && !code; attempt++) {
        const candidate = generateRoomCode(); // [AI] 6 satunnaismerkkiä (noin 900 miljoonaa vaihtoehtoa)
        if (await FirestoreService.isRoomCodeFree(candidate)) code = candidate;
      }
      if (!code) throw new Error('No free room code found');
      const hostUser: UserProfile = {
        ...profile,
        id: currentUser.uid
      };
      if (partyGame !== '') {
        setCurrentPartyRoom(await FirestoreService.createPartyRoom(code, hostUser, partyGame));
        return;
      }
      if (practiceGame !== '' && isDuelGame(practiceGame)) {
        const room = await FirestoreService.createPracticeRoom(code, hostUser, practiceGame);
        setCurrentPracticeRoom(room);
        return;
      }
      if (isCricketMode && practiceGame === '') {
        const game = createCricket([
          {
            id: currentUser.uid,
            name: profile.nickname || profile.firstName,
            isGuest: false,
            avatarColor: profile.avatarColor || '#00C896'
          }
        ]);
        await FirestoreService.createCricketRoom(code, hostUser, game);
        setCurrentCricketRoom({
          roomCode: code,
          hostUserId: currentUser.uid,
          hostName: profile.nickname || profile.firstName,
          cricket: game,
          status: 'waiting',
          version: 1,
          connectedPlayers: [
            {
              userId: currentUser.uid,
              name: profile.nickname || profile.firstName,
              avatarColor: profile.avatarColor || '#00C896',
              isHost: true
            }
          ],
          createdAt: Date.now(),
          updatedAt: Date.now()
        });
        return;
      }
      const initialMatch = initializeMatch(
        [
          {
            id: currentUser.uid,
            name: profile.nickname || profile.firstName,
            isGuest: false,
            avatarColor: profile.avatarColor || '#00C896'
          }
        ],
        mode,
        finishRule,
        setsToWin,
        legsToWin,
        'online',
        startRule
      );

      await FirestoreService.createRoom(code, hostUser, initialMatch);

      setCurrentRoom({
        roomCode: code,
        hostUserId: currentUser.uid,
        hostName: profile.nickname || profile.firstName,
        matchState: initialMatch,
        status: 'waiting',
        version: 1,
        connectedPlayers: [
          {
            userId: currentUser.uid,
            name: profile.nickname || profile.firstName,
            avatarColor: profile.avatarColor || '#00C896',
            isHost: true
          }
        ],
        createdAt: Date.now(),
        updatedAt: Date.now()
      });
    } catch (err) {
      console.error(err);
      setErrorMsg(
        isFi
          ? 'Virhe huoneen luonnissa. Tarkista verkkoyhteys.'
          : 'Failed to create room. Please check connection.'
      );
    } finally {
      setIsCreating(false);
    }
  };

  /** Validates the room code and joins the waiting room.  @remarks Code provenance requires author verification. */
  const handleJoinRoom = () => joinByCode(roomCodeInput);

  const joinByCode = async (code: string) => {
    if (!currentUser) return;
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return;

    setErrorMsg(null);
    setIsJoining(true);

    try {
      const userToJoin: UserProfile = {
        ...profile,
        id: currentUser.uid
      };
      const room = await FirestoreService.joinRoom(cleanCode, userToJoin);
      if (room) {
        setCurrentRoom(room);
      } else {
        // [AI] Koodi voi olla Cricket-huoneen koodi.
        const cricketRoom = await FirestoreService.joinCricketRoom(cleanCode, userToJoin);
        if (cricketRoom) {
          setCurrentCricketRoom(cricketRoom);
        } else {
          // Koodi voi olla harjoitushuoneen (Halve-It, Around the Clock, Shanghai, JDC) koodi.
          const practiceRoom = await FirestoreService.joinPracticeRoom(cleanCode, userToJoin);
          if (practiceRoom) {
            setCurrentPracticeRoom(practiceRoom);
          } else {
            const partyRoom = await FirestoreService.joinPartyRoom(cleanCode, userToJoin);
            if (partyRoom) {
              setCurrentPartyRoom(partyRoom);
            } else {
              setErrorMsg(isFi ? 'Huonetta ei löytynyt.' : 'Room not found.');
            }
          }
        }
      }
    } catch (err: unknown) {
      console.error(err);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isFi
          ? 'Huonetta ei löytynyt tai liittyminen epäonnistui.'
          : 'Room not found or join failed.'
      );
    } finally {
      setIsJoining(false);
    }
  };

  /** Avaa huoneen katsojana: huonetta ei muuteta, joten katsoa voi myös käynnissä olevaa peliä. */
  const handleSpectate = async () => {
    if (!currentUser) return;
    const cleanCode = roomCodeInput.trim().toUpperCase();
    if (!cleanCode) return;
    setErrorMsg(null);
    setIsLookingUp(true);
    try {
      const found = await FirestoreService.findRoomToSpectate(cleanCode);
      if (found) {
        setSpectating(found);
      } else {
        setErrorMsg(isFi ? 'Huonetta ei löytynyt.' : 'Room not found.');
      }
    } catch (err) {
      console.error(err);
      setErrorMsg(isFi ? 'Huoneen haku epäonnistui. Tarkista verkkoyhteys.' : 'Could not look up the room. Please check connection.');
    } finally {
      setIsLookingUp(false);
    }
  };

  // Kutsulinkki: liitytään kerran, kun käyttäjä on kirjautunut eikä ole jo jossain huoneessa.
  // Kirjautumisen jälkeen profiili voi olla hetken vielä vierasprofiili, joten odotetaan käyttäjän omaa.
  const inviteUsedRef = useRef(false);
  const inRoom = !!(currentRoom || currentCricketRoom || currentPracticeRoom || currentPartyRoom || spectating);
  useEffect(() => {
    if (!inviteCode || !currentUser || profile.id !== currentUser.uid || inviteUsedRef.current) return;
    inviteUsedRef.current = true;
    onInviteHandled?.();
    // Jo avoinna olevasta huoneesta ei siirrytä toiseen huomaamatta: koodi jää kenttään, josta sen voi käyttää itse.
    setRoomCodeInput(inviteCode);
    if (!inRoom) void joinByCode(inviteCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inviteCode, currentUser, profile.id]);

  /** Starts the hosted online match.  @remarks Code provenance requires author verification. */
  const handleStartRoomMatch = async () => {
    if (!currentRoom || !currentUser) return;
    if (currentRoom.hostUserId !== currentUser.uid) return;
    // [AI] Verkko-ottelu vaatii vähintään kaksi pelaajaa (yksin pelattu "verkko-ottelu" päätyisi tulostauluun).
    if (currentRoom.connectedPlayers.length < 2) return;

    try {
      await FirestoreService.updateRoomMatch(currentRoom.roomCode, {
        ...currentRoom.matchState,
        updatedAt: Date.now()
      });
    } catch (err) {
      console.error(err);
      setErrorMsg(isFi ? 'Pelin käynnistys epäonnistui.' : 'Failed to start game.');
    }
  };

  /** Synchronizes the updated match with the online room.  @remarks Code provenance requires author verification. */
  const handleUpdateOnlineMatch = async (updated: MatchState) => {
    if (!currentRoom) return;
    try {
      await FirestoreService.updateRoomMatch(currentRoom.roomCode, updated);
    } catch (err) {
      console.warn('Sync throw warning:', err);
    }
  };

  /** Copies the invitation code and updates copy feedback.  @remarks Code provenance requires author verification. */
  const copyRoomCode = () => {
    if (!currentRoom) return;
    navigator.clipboard.writeText(currentRoom.roomCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // Ottelunäkymässä alapalkki piilotetaan, jotta näppäimistö mahtuu. Poistuttaessa palkki palaa.
  const isMatchActive =
    !!currentRoom?.matchState && (currentRoom.status === 'playing' || currentRoom.status === 'finished');
  useEffect(() => {
    onMatchActiveChange?.(isMatchActive);
    return () => onMatchActiveChange?.(false);
  }, [isMatchActive, onMatchActiveChange]);

  // Katsojatila korvaa koko näkymän.
  if (currentUser && spectating) {
    return (
      <SpectatorView
        key={`${spectating.kind}-${spectating.room.roomCode}`}
        initial={spectating}
        language={language}
        onExit={(message) => {
          setSpectating(null);
          if (message) setErrorMsg(message);
        }}
      />
    );
  }

  // Verkkoharjoitushuone (Halve-It, Around the Clock, Shanghai, JDC) korvaa koko näkymän.
  if (currentUser && currentPracticeRoom) {
    return (
      <OnlinePracticeRoom
        key={currentPracticeRoom.roomCode}
        initialRoom={currentPracticeRoom}
        userId={currentUser.uid}
        language={language}
        onExit={(message) => {
          setCurrentPracticeRoom(null);
          if (message) setErrorMsg(message);
        }}
        onFinished={(state) => onFinishTraining?.(state)}
      />
    );
  }

  // Verkkoseurapelihuone (Killer tai Shanghai) korvaa koko näkymän.
  if (currentUser && currentPartyRoom) {
    return (
      <OnlinePartyRoom
        key={currentPartyRoom.roomCode}
        initialRoom={currentPartyRoom}
        userId={currentUser.uid}
        language={language}
        onExit={(message) => {
          setCurrentPartyRoom(null);
          if (message) setErrorMsg(message);
        }}
      />
    );
  }

  // [AI] Verkko-Cricket-huone (odotushuone ja peli) korvaa koko näkymän.
  if (currentUser && currentCricketRoom) {
    return (
      <OnlineCricketRoom
        key={currentCricketRoom.roomCode}
        initialRoom={currentCricketRoom}
        userId={currentUser.uid}
        language={language}
        onExit={(message) => {
          setCurrentCricketRoom(null);
          if (message) setErrorMsg(message);
        }}
        onFinished={(game) => onFinishCricket?.(game)}
      />
    );
  }

  // If in active online match
  if (currentRoom && (currentRoom.status === 'playing' || currentRoom.status === 'finished') && currentRoom.matchState) {
    return (
      <div className="w-full">
        {/* Banner with Room info */}
        <div className="max-w-4xl mx-auto mb-3 flex items-center justify-between px-3 py-1.5 rounded-lg bg-panel border border-line text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-chalk" />
            <span className="font-medium text-chalk">Online: {currentRoom.roomCode}</span>
          </div>
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="text-stone-400 hover:text-chalk font-medium"
          >
            {isFi ? 'Poistu huoneesta' : 'Leave Room'}
          </button>
        </div>

        {errorMsg && (
          <div className="max-w-4xl mx-auto mb-3 bg-red-500/20 border border-red-500/50 text-red-200 px-4 py-3 rounded-lg text-xs font-medium flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <ForfeitBar
          players={currentRoom.matchState.players}
          forfeitedPlayerIds={currentRoom.matchState.forfeitedPlayerIds}
          activePlayerId={currentRoom.matchState.players[currentRoom.matchState.activePlayerIndex]?.id}
          myId={currentUser?.uid}
          lastActionAt={currentRoom.lastActionAt}
          isPlaying={currentRoom.status === 'playing' && !currentRoom.matchState.isFinished}
          onClaimTimeout={async () => {
            const active = currentRoom.matchState.players[currentRoom.matchState.activePlayerIndex];
            if (active) await FirestoreService.forfeitRoomPlayer(currentRoom.roomCode, active.id);
          }}
          language={language}
        />

        <ForfeitConfirm
          open={confirmForfeit}
          othersContinue={remainingPlayers(currentRoom.matchState.players, currentRoom.matchState.forfeitedPlayerIds).length > 2}
          busy={isForfeiting}
          onConfirm={handleForfeitAndLeave}
          onCancel={() => setConfirmForfeit(false)}
          language={language}
        />

        <ActiveGameView
          preferredDoubles={preferredDoubles}
          checkoutAlternatives={checkoutAlternatives}
          match={currentRoom.matchState}
          onUpdateMatch={handleUpdateOnlineMatch}
          onFinishMatch={(completed) => {
            // [AI] Ei enää ylimääräistä huonekirjoitusta: päättynyt ottelu on jo tallennettu heiton transaktiossa,
            // ja säännöt estävät päättyneen ottelun muokkauksen.
            saveFinishedMatchOnce(completed);
          }}
          onExit={handleLeaveRoom}
          currentUserId={currentUser?.uid}
          isOnlineGame={true}
          resultExtra={
            currentUser &&
            currentRoom.matchState.players.some((p) => p.id === currentUser.uid) &&
            !hasForfeited(currentRoom.matchState, currentRoom.hostUserId) ? (
              <RematchControls
                isHost={currentRoom.hostUserId === currentUser.uid}
                onRematch={() => FirestoreService.rematchRoom(currentRoom.roomCode, currentUser.uid)}
                language={language}
              />
            ) : undefined
          }
          canOnlineUndo={!!currentUser && currentRoom.undo?.by === currentUser.uid}
          onOnlineUndo={async () => {
            if (!currentUser) return;
            await FirestoreService.undoRoomThrow(currentRoom.roomCode, currentUser.uid);
          }}
          onOnlineThrow={async (dart, continuesVisit) => {
            if (!currentUser) return;
            const res = await FirestoreService.submitDartToRoom(
              currentRoom.roomCode,
              dart,
              currentUser.uid,
              continuesVisit
            );
            if (res.isFinished) {
              saveFinishedMatchOnce(res.matchState); // [AI] ei tuplatallennusta huonekuuntelijan kanssa
            }
          }}
          language={language}
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6 pb-16">
      {/* Header */}
      <div className="bg-panel border border-line rounded-xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Globe className="w-4 h-4 text-stone-500" />
            <span className="eyebrow">
              {isFi ? 'Verkkomoninpeli' : 'Online Multiplayer'}
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl break-words font-display font-bold uppercase text-chalk leading-none">
            {isFi ? 'Darts Pro Online' : 'Darts Pro Online'}
          </h1>
          <p className="text-xs text-stone-400 mt-1">
            {isFi
              ? 'Pelaa ystäviä vastaan reaaliajassa huonekoodilla tai liity käynnissä olevaan peliin.'
              : 'Play friends in real time with invite room codes or join an ongoing lobby.'}
          </p>
        </div>

        {!currentUser ? (
          <button
            type="button"
            onClick={onLogin ?? loginWithGoogle}
            className="flex items-center gap-2 px-6 py-3 rounded-lg font-semibold text-xs bg-chalk hover:bg-chalk-hi text-ink transition-all min-h-[44px]"
          >
            <LogIn className="w-4 h-4" />
            {isFi ? 'Kirjaudu sisään' : 'Sign in'}
          </button>
        ) : (
          <div className="flex items-center gap-2 bg-raised px-4 py-2.5 rounded-lg border border-line-strong">
            <span className="w-2.5 h-2.5 rounded-full bg-chalk" />
            {/* Nimimerkki, jolla muut näkevät pelaajan; Google-tilin nimi tai sähköposti ei kuulu tähän. */}
            <span className="text-xs font-medium text-chalk">{profile.nickname || profile.firstName}</span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="bg-red-500/20 border border-red-500/50 text-red-200 px-4 py-3 rounded-lg text-xs font-medium flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!currentUser ? (
        <div className="bg-panel border border-line rounded-xl p-10 text-center space-y-4">
          <Globe className="w-12 h-12 mx-auto text-accent/70" />
          <h3 className="text-lg font-semibold text-chalk">
            {isFi ? 'Kirjaudu sisään pelataksesi verkossa' : 'Sign in to play online'}
          </h3>
          {inviteCode && (
            <p className="text-sm text-accent" data-testid="invite-pending">
              {isFi
                ? `Sinut on kutsuttu huoneeseen ${inviteCode}. Liityt siihen kirjautumisen jälkeen.`
                : `You have been invited to room ${inviteCode}. You will join it after signing in.`}
            </p>
          )}
          <p className="text-xs text-stone-400 max-w-md mx-auto">
            {isFi
              ? 'Verkkomoninpeli ja pilvipohjainen tilastojen synkronointi edellyttävät kirjautumista.'
              : 'Multiplayer matches and cloud synchronization require signing in.'}
          </p>
          <button
            type="button"
            onClick={onLogin ?? loginWithGoogle}
            className="px-6 py-3.5 rounded-lg font-semibold text-sm bg-chalk hover:bg-chalk-hi text-ink transition-all inline-flex items-center gap-2 min-h-[48px]"
          >
            <LogIn className="w-4 h-4" />
            {isFi ? 'Kirjaudu sisään' : 'Sign in'}
          </button>
        </div>
      ) : currentRoom ? (
        /* Room Lobby */
        <div className="bg-panel border border-line rounded-xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-line">
            <div>
              <span className="text-xs font-medium text-stone-400 uppercase tracking-wider block">
                {isFi ? 'Pelihuone' : 'Match Lobby'}
              </span>
              <div className="flex items-center gap-3 mt-1">
                <span className="text-3xl font-display font-bold tracking-wider text-chalk">
                  {currentRoom.roomCode}
                </span>
                <button
                  type="button"
                  onClick={copyRoomCode}
                  className="p-2.5 rounded-lg bg-raised hover:bg-raised-2 text-stone-300 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
                  title={isFi ? 'Kopioi koodi' : 'Copy code'}
                >
                  {copiedCode ? <Check className="w-4 h-4 text-stone-500" /> : <Copy className="w-4 h-4" />}
                </button>
                <InviteLinkButton roomCode={currentRoom.roomCode} language={language} />
              </div>
              {/* [AI] Ottelun säännöt näkyvät myös liittyneille pelaajille */}
              <p className="text-xs text-stone-400 mt-2" data-testid="room-rules">
                {[
                  String(currentRoom.matchState.mode),
                  finishRuleLabel(currentRoom.matchState.finishRule),
                  startRuleLabel(currentRoom.matchState.startRule),
                  bestOfText(currentRoom.matchState.setsToWin, currentRoom.matchState.legsToWin, isFi)
                ].join(' · ')}
              </p>
            </div>

            <button
              type="button"
              onClick={handleLeaveRoom}
              className="px-4 py-2.5 rounded-lg text-xs font-medium bg-raised text-stone-400 hover:text-chalk min-h-[44px]"
            >
              {isFi ? 'Poistu' : 'Exit'}
            </button>
          </div>

          {/* Connected Players */}
          <div>
            <h4 className="eyebrow mb-3">
              {isFi ? 'Liittyneet pelaajat' : 'Connected Players'} ({currentRoom.connectedPlayers.length})
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {currentRoom.connectedPlayers.map((p) => (
                <div
                  key={p.userId}
                  className="bg-sunk border border-line p-3.5 rounded-lg flex items-center justify-between"
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-3.5 h-3.5 rounded-full ring-2 ring-white/20"
                      style={{ backgroundColor: p.avatarColor }}
                    />
                    <span className="text-sm font-medium text-chalk">{p.name}</span>
                  </div>
                  {p.isHost && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-accent/20 text-accent border border-accent/30">
                      Host
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Host Start Button */}
          {currentRoom.hostUserId === currentUser.uid ? (
            <div className="pt-4 border-t border-line flex justify-end">
              <button
                type="button"
                onClick={handleStartRoomMatch}
                disabled={currentRoom.connectedPlayers.length < 2}
                title={currentRoom.connectedPlayers.length < 2 ? (isFi ? 'Odotetaan toista pelaajaa' : 'Waiting for another player') : undefined}
                className="flex items-center gap-2 px-7 py-3.5 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi text-ink transition-all min-h-[48px] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Play className="w-4 h-4 fill-ink" />
                {isFi ? 'Aloita peli' : 'Start Match'}
              </button>
            </div>
          ) : (
            <div className="text-center py-4 text-xs font-medium text-stone-400">
              {isFi ? 'Odotetaan huoneen ylläpitäjän käynnistystä...' : 'Waiting for host to start match...'}
            </div>
          )}
        </div>
      ) : (
        /* Create / Join Cards */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Create Room */}
          <div className="bg-panel border border-line rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <Plus className="w-4 h-4 text-stone-500" />
              <h3 className="eyebrow">
                {isFi ? 'Luo uusi huone' : 'Create New Room'}
              </h3>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-stone-400 block mb-1">
                  {isFi ? 'Pelimuoto' : 'Mode'}
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {([501, 301, 701, 1001, 'cricket'] as const).map((m) => {
                    const selected = practiceGame === '' && partyGame === '' && (m === 'cricket' ? isCricketMode : !isCricketMode && mode === m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setPracticeGame('');
                          setPartyGame('');
                          if (m === 'cricket') {
                            setIsCricketMode(true);
                          } else {
                            setIsCricketMode(false);
                            setMode(m);
                          }
                        }}
                        aria-pressed={selected}
                        className={`py-2.5 rounded-lg text-xs font-semibold transition-all min-h-[44px] ${
                          selected ? 'bg-chalk text-ink' : 'bg-raised text-stone-400 hover:text-chalk'
                        }`}
                      >
                        {m === 'cricket' ? 'Cricket' : m}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* [AI] Harjoittelupelit pudotusvalikossa: valinta korvaa yllä olevan pelimuodon */}
              <div>
                <label htmlFor="mp-practice" className="text-xs font-medium text-stone-400 block mb-1">
                  {isFi ? 'Harjoittelu' : 'Practice'}
                </label>
                <select
                  id="mp-practice"
                  value={practiceGame}
                  onChange={(e) => {
                    const value = e.target.value as '' | '101' | DuelGame;
                    setPracticeGame(value);
                    if (value !== '') setPartyGame('');
                    if (value === '101') {
                      setIsCricketMode(false);
                      setMode(101);
                    } else if (value !== '' && isDuelGame(value)) {
                      setIsCricketMode(false);
                    } else if (mode === 101) {
                      setMode(501);
                    }
                  }}
                  className="w-full bg-raised border border-line-strong rounded-lg px-3 py-2.5 text-xs font-medium text-chalk focus:outline-none focus:border-stone-400 min-h-[44px]"
                >
                  <option value="">{isFi ? 'Ei harjoittelua (ottelu)' : 'No practice (match)'}</option>
                  <option value="101">{isFi ? '101 harjoitusottelu' : '101 practice match'}</option>
                  <option value="halveit">Halve-It</option>
                  <option value="atc">Around the Clock</option>
                  <option value="shanghai_practice">Shanghai</option>
                  <option value="jdc">JDC Challenge</option>
                </select>
                {practiceGame !== '' && (
                  <p className="text-[11px] text-stone-500 mt-1">
                    {isFi
                      ? 'Harjoitusottelun tulokset eivät näy tilastoissa eikä tulostaulussa.'
                      : 'Practice match results are not included in statistics or the leaderboard.'}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="mp-party" className="text-xs font-medium text-stone-400 block mb-1">
                  {isFi ? 'Seurapeli' : 'Party game'}
                </label>
                <select
                  id="mp-party"
                  value={partyGame}
                  onChange={(e) => {
                    const value = e.target.value as '' | PartyKind;
                    setPartyGame(value);
                    if (value !== '') {
                      setPracticeGame('');
                      setIsCricketMode(false);
                      if (mode === 101) setMode(501);
                    }
                  }}
                  className="w-full bg-raised border border-line-strong rounded-lg px-3 py-2.5 text-xs font-medium text-chalk focus:outline-none focus:border-stone-400 min-h-[44px]"
                >
                  <option value="">{isFi ? 'Ei seurapeliä (ottelu)' : 'No party game (match)'}</option>
                  <option value="killer">Killer</option>
                  <option value="shanghai">Shanghai</option>
                </select>
                {partyGame !== '' && (
                  <p className="text-[11px] text-stone-500 mt-1">
                    {isFi
                      ? '2–6 pelaajaa. Seurapelejä ei tallenneta tilastoihin.'
                      : '2–6 players. Party games are not saved to statistics.'}
                  </p>
                )}
              </div>

              {partyGame === '' && !(isCricketMode && practiceGame === '') && !(practiceGame !== '' && isDuelGame(practiceGame)) && (
              <div>
                <label className="text-xs font-medium text-stone-400 block mb-1">
                  {isFi ? 'Lopetussääntö' : 'Finish Rule'}
                </label>
                <select
                  value={finishRule}
                  onChange={(e) => setFinishRule(e.target.value as FinishRule)}
                  className="w-full bg-raised border border-line-strong rounded-lg px-3 py-2.5 text-xs font-medium text-chalk focus:outline-none focus:border-stone-400 min-h-[44px]"
                >
                  <option value="double_out">Double Out {isFi ? '(virallinen)' : '(official)'}</option>
                  <option value="master_out">Master Out</option>
                  <option value="straight_out">Straight Out</option>
                </select>
              </div>
              )}

              {/* Aloitussääntö ja ottelun pituus x01-otteluun (ei Cricket- tai harjoitushuoneisiin) */}
              {partyGame === '' && !isCricketMode && !(practiceGame !== '' && isDuelGame(practiceGame)) && (
              <>
                <div>
                  <label htmlFor="mp-start-rule" className="text-xs font-medium text-stone-400 block mb-1">
                    {isFi ? 'Aloitussääntö' : 'Start Rule'}
                  </label>
                  <select
                    id="mp-start-rule"
                    value={startRule}
                    onChange={(e) => setStartRule(e.target.value as StartRule)}
                    className="w-full bg-raised border border-line-strong rounded-lg px-3 py-2.5 text-xs font-medium text-chalk focus:outline-none focus:border-stone-400 min-h-[44px]"
                  >
                    <option value="straight_in">Straight In {isFi ? '(virallinen)' : '(official)'}</option>
                    <option value="double_in">Double In</option>
                    <option value="master_in">Master In</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="mp-sets" className="text-xs font-medium text-stone-400 block mb-1">
                      {isFi ? 'Erät voittoon' : 'Sets to Win'}
                    </label>
                    <select
                      id="mp-sets"
                      value={setsToWin}
                      onChange={(e) => setSetsToWin(Number(e.target.value))}
                      className="w-full bg-raised border border-line-strong rounded-lg px-3 py-2.5 text-xs font-medium text-chalk focus:outline-none focus:border-stone-400 min-h-[44px]"
                    >
                      {[1, 2, 3, 5].map((num) => (
                        <option key={num} value={num}>
                          {num} {isFi ? (num === 1 ? 'erä' : 'erää') : num === 1 ? 'set' : 'sets'}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="mp-legs" className="text-xs font-medium text-stone-400 block mb-1">
                      {isFi ? 'Legit erävoittoon' : 'Legs to Win Set'}
                    </label>
                    <select
                      id="mp-legs"
                      value={legsToWin}
                      onChange={(e) => setLegsToWin(Number(e.target.value))}
                      className="w-full bg-raised border border-line-strong rounded-lg px-3 py-2.5 text-xs font-medium text-chalk focus:outline-none focus:border-stone-400 min-h-[44px]"
                    >
                      {[1, 2, 3, 4, 5].map((num) => (
                        <option key={num} value={num}>
                          {num} {isFi ? (num === 1 ? 'legi' : 'legiä') : num === 1 ? 'leg' : 'legs'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="text-[11px] text-stone-500" data-testid="mp-best-of">{bestOfText(setsToWin, legsToWin, isFi)}</p>
              </>
              )}
            </div>

            <button
              type="button"
              disabled={isCreating}
              onClick={handleCreateRoom}
              className="w-full py-3.5 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi disabled:opacity-50 text-ink transition-all flex items-center justify-center gap-2 text-xs mt-2 min-h-[48px]"
            >
              {isCreating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-ink" />}
              {isFi ? 'Luo pelihuone' : 'Generate Room'}
            </button>
          </div>

          {/* Join Room */}
          <div className="bg-panel border border-line rounded-xl p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <LogIn className="w-4 h-4 text-stone-500" />
                <h3 className="eyebrow">
                  {isFi ? 'Liity koodilla' : 'Join with Code'}
                </h3>
              </div>
              <p className="text-xs text-stone-400 mb-4">
                {isFi
                  ? 'Syötä ystävältäsi saatu koodi liittyäksesi otteluun. Katsojana voit seurata myös jo alkanutta peliä pelaamatta.'
                  : 'Enter the invite code from your friend to join the match lobby. As a spectator you can also follow a game that has already started.'}
              </p>

              <div>
                <label className="text-xs font-medium text-stone-400 block mb-1.5">
                  {isFi ? 'Huonekoodi' : 'Room Code'}
                </label>
                <input
                  type="text"
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value)}
                  placeholder="esim. DART-K7M2QX"
                  className="w-full bg-raised border border-line-strong rounded-lg px-4 py-3 text-sm font-mono font-medium text-chalk uppercase placeholder-stone-500 focus:outline-none focus:border-stone-400 min-h-[44px]"
                />
              </div>
            </div>

            <div>
            <button
              type="button"
              disabled={!roomCodeInput.trim() || isJoining}
              onClick={handleJoinRoom}
              className="w-full py-3.5 rounded-lg font-semibold bg-raised hover:bg-raised-2 disabled:opacity-50 text-chalk transition-all flex items-center justify-center gap-2 text-xs mt-4 min-h-[48px]"
            >
              {isJoining ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
              {isFi ? 'Liity otteluun' : 'Join Match'}
            </button>
            <button
              type="button"
              disabled={!roomCodeInput.trim() || isLookingUp || isJoining}
              onClick={handleSpectate}
              data-testid="spectate-button"
              className="w-full py-3 rounded-lg font-medium border border-line-strong text-stone-300 hover:text-chalk hover:bg-raised disabled:opacity-50 transition-all flex items-center justify-center gap-2 text-xs mt-2 min-h-[44px]"
            >
              {isLookingUp ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
              {isFi ? 'Katsele peliä' : 'Watch game'}
            </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
