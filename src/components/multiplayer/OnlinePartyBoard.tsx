/** @file Verkkoseurapelin pelitaulu huoneen tilasta. Yhteinen pelaajille ja katsojalle. */

import React from 'react';
import { KillerBoard, PartyBoardProps, ShanghaiBoard } from '../game/PartyGameView';
import { killerTableView } from '../../engine/killer';
import { ShanghaiHit, shanghaiTableView } from '../../engine/shanghai';
import { killerNumbers } from '../../engine/onlineParty';
import type { OnlinePartyRoom } from '../../firebase/service';
import type { Player } from '../../types/darts';

/** Pelaajat vuorojärjestyksessä (nimet ja värit huoneen pelaajalistasta). */
export function partyPlayers(room: OnlinePartyRoom): Player[] {
  return (room.party?.order ?? []).map((id) => {
    const row = room.connectedPlayers.find((p) => p.userId === id);
    return { id, name: row?.name ?? '?', avatarColor: row?.avatarColor ?? '#00C896', isGuest: false };
  });
}

type OnlinePartyBoardProps = PartyBoardProps & {
  room: OnlinePartyRoom;
  onKillerThrow?: (target: string | null) => void;
  onShanghaiThrow?: (hit: ShanghaiHit) => void;
};

const noop = () => {};

export const OnlinePartyBoard: React.FC<OnlinePartyBoardProps> = ({
  room,
  onKillerThrow = noop,
  onShanghaiThrow = noop,
  ...frame
}) => {
  const { party } = room;
  if (!party) return null;
  if (party.game === 'shanghai') {
    return (
      <ShanghaiBoard
        {...frame}
        players={partyPlayers(room)}
        view={shanghaiTableView(party)}
        rounds={party.rounds}
        onThrow={onShanghaiThrow}
      />
    );
  }
  return (
    <KillerBoard
      {...frame}
      players={partyPlayers(room)}
      view={killerTableView(party)}
      numbers={killerNumbers(party.order, room.startedAt?.toMillis() ?? 0)}
      maxLives={party.lives}
      onThrow={onKillerThrow}
    />
  );
};
