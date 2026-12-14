// Yksikkötestit kutsulinkille (ajetaan npm test -komennolla).

import { buildInviteLink, parseInviteCode, searchWithoutInvite } from './inviteLink';

export function runInviteLinkTests(): { allPassed: boolean; results: { name: string; passed: boolean }[] } {
  const results: { name: string; passed: boolean }[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  check('koodi luetaan', parseInviteCode('?huone=DART-AB12CD') === 'DART-AB12CD');
  check('pienet kirjaimet ja välilyönnit siistitään', parseInviteCode('?huone=%20dart-ab12cd%20') === 'DART-AB12CD');
  check('muut parametrit eivät haittaa', parseInviteCode('?lang=fi&huone=DART-AB12CD') === 'DART-AB12CD');
  check('ilman parametria null', parseInviteCode('') === null && parseInviteCode('?lang=fi') === null);
  check('väärä muoto hylätään', parseInviteCode('?huone=DART-AB12') === null && parseInviteCode('?huone=<script>') === null);
  check('linkki muodostetaan', buildInviteLink('https://x.app', '/', 'DART-AB12CD') === 'https://x.app/?huone=DART-AB12CD');
  check('parametri poistetaan', searchWithoutInvite('?huone=DART-AB12CD') === '');
  check('muut parametrit säilyvät', searchWithoutInvite('?lang=fi&huone=DART-AB12CD') === '?lang=fi');
  check('linkki ja luku täsmäävät', parseInviteCode(new URL(buildInviteLink('https://x.app', '/', 'DART-ZZ99ZZ')).search) === 'DART-ZZ99ZZ');

  return { allPassed: results.every((r) => r.passed), results };
}
