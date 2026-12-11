/**
 * @file Yksikkötestit äänikomentojen tulkinnalle (ajetaan npm test -komennolla).
 *
 * @ai AI-GENERATED (Claude)
 */

import { describeRemaining, parseFinnishNumber, parseVoiceCommand, speakDart } from './voiceCommands';

/**
 * Ajaa testit ja palauttaa tulokset.
 * AI-GENERATED (Claude)
 */
export function runVoiceCommandTests() {
  const results: { name: string; passed: boolean }[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });
  const parsed = (text: string) => JSON.stringify(parseVoiceCommand(text));

  const numbers: [string, number][] = [
    ['nolla', 0], ['seitsemän', 7], ['kymmenen', 10], ['yksitoista', 11], ['kaksikymmentä', 20],
    ['kahdeksankymmentäviisi', 85], ['sata', 100], ['sata neljäkymmentä', 140], ['satakahdeksankymmentä', 180]
  ];
  numbers.forEach(([word, n]) => check(`lukusana ${word}`, parseFinnishNumber(word) === n));
  check('muu sana ei ole luku', parseFinnishNumber('kissa') === null && parseFinnishNumber('viisikymmentäkissa') === null);

  check('"Heitin 85."', parsed('Heitin 85.') === '{"type":"score","total":85}');
  check('pelkkä lukusana', parsed('kuusikymmentä') === '{"type":"score","total":60}');
  check('peru', parsed('Peru heitto') === '{"type":"undo"}');
  check('yli', parsed('meni yli') === '{"type":"bust"}');
  check('paljonko jäljellä', parsed('Paljonko on jäljellä?') === '{"type":"checkout"}');
  check('tikkamäärä', parsed('kahdella tikalla') === '{"type":"dartsUsed","darts":2}');
  check('taustapuhetta ei tulkita', parseVoiceCommand('minulla on 2 kissaa') === null);

  check('"tripla 10"', parsed('Tripla 10.') === '{"type":"darts","darts":[{"sector":10,"multiplier":3}]}');
  check('"tupla kaksikymmentä"', parsed('tupla kaksikymmentä') === '{"type":"darts","darts":[{"sector":20,"multiplier":2}]}');
  check('yhteen kirjoitettu', parsed('triplakymppi') === '{"type":"darts","darts":[{"sector":10,"multiplier":3}]}');
  check('kolme tikkaa kerralla', parseVoiceCommand('tripla 20 sinkku 5 bull')?.type === 'darts');
  check('bull ja ulkobull', parsed('tupla bull') === '{"type":"darts","darts":[{"sector":25,"multiplier":2}]}' &&
    parsed('sinkku 25') === '{"type":"darts","darts":[{"sector":25,"multiplier":1}]}' &&
    parsed('ulkobull') === '{"type":"darts","darts":[{"sector":25,"multiplier":1}]}' &&
    parsed('sinkku bull') === '{"type":"darts","darts":[{"sector":25,"multiplier":1}]}');
  check('triplabull hylätään', parseVoiceCommand('tripla bull') === null);
  check('mahdoton tikka hylätään', parseVoiceCommand('tripla 25') === null && parseVoiceCommand('tupla kissa') === null);
  check('tripla puhuttuna', speakDart('T20', true) === 'tripla-20' && speakDart('16', true) === '16');
  check('reitti 116', describeRemaining(116, 'double_out', [], true).startsWith('Jäljellä 116. Suosittelen reittiä: tripla-'));
  check('ei reittiä', describeRemaining(300, 'double_out', [], true) === 'Jäljellä 300.');

  return { allPassed: results.every((r) => r.passed), results };
}
