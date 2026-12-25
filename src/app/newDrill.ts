import { PLAYER_DRILLS } from '../content/playerDrills';
import { playerDrillForHand } from '../content/playerHandedness';
import { copyPlayerDrill } from '../content/playerMigration';
import type { DrillDefinitionV2, OpponentHand } from '../content/types';
import { t } from '../i18n/locale';
import { drillNameKey } from '../storage/projectCatalog';

export function uniqueTitle(drills: readonly DrillDefinitionV2[], base: string) {
  let title = base, suffix = 2;
  while (drills.some(drill => drillNameKey(drill.title) === drillNameKey(title))) {
    const ending = ' ' + suffix++;
    title = base.slice(0, 100 - ending.length) + ending;
  }
  return title;
}

// The direct Editor entry and Drills library must create identical unsaved drafts.
export function newDrill(drills: readonly DrillDefinitionV2[], playerHand: OpponentHand): DrillDefinitionV2 {
  const source = copyPlayerDrill(playerDrillForHand(PLAYER_DRILLS[0]!, playerHand));
  return { ...source, title: uniqueTitle(drills, t('New drill')), description: '', events: [], defaultRepetitions: 1 };
}
