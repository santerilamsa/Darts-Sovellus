/**
 * @file Ajaa kaikki yksikkötestit (npm test). Tulostaa tuloksen ryhmittäin ja kaatuneet testit.
 *
 * @ai AI-GENERATED (Claude)
 */

import { runAtcTests } from '../src/engine/atc.test';
import { runBobs27Tests } from '../src/engine/bobs27.test';
import { runBotTests } from '../src/engine/bot.test';
import { runCatch40Tests } from '../src/engine/catch40.test';
import { runCheckout121Tests } from '../src/engine/checkout121.test';
import { runCheckoutTests } from '../src/engine/checkouts.test';
import { runCloudSyncTests } from '../src/engine/cloudSync.test';
import { runCricketTests } from '../src/engine/cricket.test';
import { runDemoDataTests } from '../src/engine/demoData.test';
import { runDoubleStatsTests } from '../src/engine/doubleStats.test';
import { runGuestMatchTests } from '../src/engine/guestMatches.test';
import { runHalveItTests } from '../src/engine/halveit.test';
import { runHeadToHeadTests } from '../src/engine/headToHead.test';
import { runInviteLinkTests } from '../src/engine/inviteLink.test';
import { runTrainingSyncTests } from '../src/engine/trainingSync.test';
import { runTrainingTrendsTests } from '../src/engine/trainingTrends.test';
import { runLeaderboardTests } from '../src/engine/leaderboard.test';
import { runLegHistoryTests } from '../src/engine/legHistory.test';
import { runLegTrendsTests } from '../src/engine/legTrends.test';
import { runMatchCompactTests } from '../src/engine/matchCompact.test';
import { runLeaveOnCloseTests } from '../src/firebase/leaveOnClose.test';
import { runRematchTests } from '../src/engine/rematch.test';
import { runMatchStatsTests } from '../src/engine/matchStats.test';
import { runOnlinePartyTests } from '../src/engine/onlineParty.test';
import { runPartyGameTests } from '../src/engine/partyGames.test';
import { runPracticeDuelTests } from '../src/engine/practiceDuel.test';
import { runScoringTests } from '../src/engine/scoring.test';
import { runSettingsTests } from '../src/engine/settings.test';
import { runSettingsSyncTests } from '../src/engine/settingsSync.test';
import { runShanghaiJdcTests } from '../src/engine/shanghaiJdc.test';
import { runStorageTests } from '../src/engine/storage.test';
import { runTrainingAdviceTests } from '../src/engine/trainingAdvice.test';
import { runTrainingDuelTests } from '../src/engine/trainingDuel.test';
import { runWeakDoublesTests } from '../src/engine/weakDoubles.test';
import { runTrainingProgramTests } from '../src/engine/trainingProgram.test';
import { runFatigueTests } from '../src/engine/fatigue.test';
import { runTurnTotalTests } from '../src/engine/turnTotal.test';
import { runVoiceCommandTests } from '../src/engine/voiceCommands.test';
import { runWakeLockTests } from '../src/engine/wakeLock.test';
import { runFirebaseIntegrationTests } from '../src/firebase/firebase.test';
import { runSecurityRulesSimulationTests } from '../src/firebase/rules_simulation.test';

const SUITES: Record<string, () => { allPassed: boolean } | Promise<{ allPassed: boolean }>> = {
  Scoring: runScoringTests,
  Firebase: runFirebaseIntegrationTests,
  Rules: runSecurityRulesSimulationTests,
  Settings: runSettingsTests,
  SettingsSync: runSettingsSyncTests,
  LegHistory: runLegHistoryTests,
  LegTrends: runLegTrendsTests,
  Checkout: runCheckoutTests,
  Doubles: runDoubleStatsTests,
  GuestMatches: runGuestMatchTests,
  Storage: runStorageTests,
  Bobs27: runBobs27Tests,
  Checkout121: runCheckout121Tests,
  Cricket: runCricketTests,
  ATC: runAtcTests,
  Catch40: runCatch40Tests,
  HalveIt: runHalveItTests,
  HeadToHead: runHeadToHeadTests,
  Leaderboard: runLeaderboardTests,
  PracticeDuel: runPracticeDuelTests,
  PartyGames: runPartyGameTests,
  OnlineParty: runOnlinePartyTests,
  ShanghaiJdc: runShanghaiJdcTests,
  TrainingDuel: runTrainingDuelTests,
  MatchStats: runMatchStatsTests,
  MatchCompact: runMatchCompactTests,
  LeaveOnClose: runLeaveOnCloseTests,
  Rematch: runRematchTests,
  Bot: runBotTests,
  TurnTotal: runTurnTotalTests,
  InviteLink: runInviteLinkTests,
  TrainingSync: runTrainingSyncTests,
  TrainingTrends: runTrainingTrendsTests,
  TrainingAdvice: runTrainingAdviceTests,
  WeakDoubles: runWeakDoublesTests,
  TrainingProgram: runTrainingProgramTests,
  Fatigue: runFatigueTests,
  Voice: runVoiceCommandTests,
  WakeLock: runWakeLockTests,
  DemoData: runDemoDataTests,
  // Viimeisenä: muokkaa globaaleja olioita testin ajaksi.
  CloudSync: runCloudSyncTests
};

/**
 * Ajaa ryhmät järjestyksessä ja asettaa poistumiskoodin 1, jos yksikin kaatuu.
 * AI-GENERATED (Claude)
 */
async function main() {
  for (const [name, run] of Object.entries(SUITES)) {
    const result: { allPassed: boolean; results?: { passed: boolean }[]; tests?: { passed: boolean }[] } = await run();
    console.log(`${name}: ${result.allPassed}`);
    if (!result.allPassed) {
      console.error((result.results ?? result.tests ?? []).filter((test) => !test.passed));
      process.exitCode = 1;
    }
  }
}

void main();
