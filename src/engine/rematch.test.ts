// Yksikkötestit uusinnan havaitsemiselle (ajetaan npm test -komennolla).
import { missedResult, shouldJoinRematch, type RematchView } from './rematch';

export function runRematchTests() {
  const results: { name: string; passed: boolean }[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });
  const view = (status: RematchView['status'], gameId: string, memberIds = ['host', 'b']): RematchView => ({ status, gameId, memberIds });
  const lobby = view('waiting', 'm2', ['host']);

  check('liitytään, kun päättynyt ottelu vaihtuu uuteen', shouldJoinRematch(view('finished', 'm1'), lobby, 'b'));
  check('liitytään, vaikka päättymisen päivitys jäi välistä', shouldJoinRematch(view('playing', 'm1'), lobby, 'b'));
  check('sama ottelu aulassa (oma poistuminen) ei liitä takaisin', !shouldJoinRematch(view('waiting', 'm2'), lobby, 'b'));
  check('huoneen ulkopuolista ei liitetä', !shouldJoinRematch(view('finished', 'm1'), lobby, 'muu'));
  check('jo liittynyttä ei liitetä uudelleen', !shouldJoinRematch(view('finished', 'm1'), view('waiting', 'm2'), 'b'));
  check('ilman uutta ottelua ei tehdä mitään', !shouldJoinRematch(view('playing', 'm1'), view('finished', 'm1'), 'b'));

  const kept = { id: 'm1', isFinished: true, players: [{ id: 'host' }, { id: 'b' }] };
  check('väliin jäänyt tulos saadaan talteen', missedResult('m1', 'm2', kept, 'b') === kept);
  check('ilman uusintaa säilytettyyn tulokseen ei luoteta', missedResult('m1', 'm1', kept, 'b') === null);
  check('toisen ottelun tulosta ei tallenneta', missedResult('m0', 'm2', kept, 'b') === null);
  check('ottelussa mukana olematon ei tallenna', missedResult('m1', 'm2', kept, 'muu') === null);
  check('ilman säilytettyä peliä ei tallenneta', missedResult('m1', 'm2', undefined, 'b') === null);

  return { allPassed: results.every((r) => r.passed), results };
}
