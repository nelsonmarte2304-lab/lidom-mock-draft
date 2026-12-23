import { DraftPick, Player, TeamId } from './types';

export type NeedGroup = 'SP' | 'RP' | 'C' | 'INF' | 'OF';

export interface TeamNeedProfile {
  metrics: Record<NeedGroup, number>; // ERA for SP/RP, OPS for C/INF/OF
  ranks: Record<NeedGroup, 1 | 2 | 3 | 4>; // 1 = strength, 4 = biggest need among qualifiers
  summaryLabel: string;
  tags: string[];
}

export const TEAM_NEEDS_2026_27: Record<TeamId, TeamNeedProfile> = {
  EO: {
    metrics: { SP: 4.72, RP: 3.84, C: 0.695, INF: 0.758, OF: 0.755 },
    ranks: { SP: 3, RP: 2, C: 1, INF: 2, OF: 2 },
    summaryLabel: 'Abridor (SP)',
    tags: ['Abridor'],
  },
  LE: {
    metrics: { SP: 4.28, RP: 3.59, C: 0.693, INF: 0.701, OF: 0.746 },
    ranks: { SP: 1, RP: 1, C: 2, INF: 3, OF: 3 },
    summaryLabel: 'INF · OF',
    tags: ['INF', 'OF'],
  },
  TL: {
    metrics: { SP: 5.36, RP: 4.6, C: 0.588, INF: 0.77, OF: 0.692 },
    ranks: { SP: 4, RP: 4, C: 4, INF: 1, OF: 4 },
    summaryLabel: 'P (SP/RP) · OF · C',
    tags: ['SP', 'RP', 'OF', 'C'],
  },
  AC: {
    metrics: { SP: 4.48, RP: 4.28, C: 0.662, INF: 0.694, OF: 0.769 },
    ranks: { SP: 2, RP: 3, C: 3, INF: 4, OF: 1 },
    summaryLabel: 'INF · Relevo · C',
    tags: ['INF', 'Relevo', 'C'],
  },
  GC: {
    metrics: { SP: 5.6, RP: 5.54, C: 0.806, INF: 0.743, OF: 0.781 },
    ranks: { SP: 4, RP: 4, C: 1, INF: 2, OF: 1 },
    summaryLabel: 'Pitcheo (SP/RP)',
    tags: ['SP', 'RP'],
  },
  TE: {
    metrics: { SP: 4.49, RP: 5.48, C: 0.788, INF: 0.664, OF: 0.785 },
    ranks: { SP: 2, RP: 4, C: 1, INF: 4, OF: 1 },
    summaryLabel: 'Relevo · INF',
    tags: ['Relevo', 'INF'],
  },
};

export function classifyPitcherRole(player: Player): 'SP' | 'RP' {
  const g = player.stats?.g ?? 0;
  const ip = player.stats?.ip ?? 0;
  if (g > 0 && ip / g >= 2.8) {
    return 'SP';
  }
  return 'RP';
}

export function getPlayerNeedGroup(player: Player): NeedGroup {
  if (player.posicion === 'P') {
    return classifyPitcherRole(player);
  }
  return player.posicion;
}

export function getTeamNeedSummary(teamId: TeamId): { label: string; tags: string[] } {
  const profile = TEAM_NEEDS_2026_27[teamId];
  return {
    label: profile.summaryLabel,
    tags: profile.tags,
  };
}

/**
 * Calibrated need bonus in [-5, +18]:
 * Acts as a realistic tie-breaker among comparable talent while ensuring
 * elite BPA players (e.g. Ronny Simón) are never skipped for positional need.
 */
export function getTeamNeedBonus(
  teamId: TeamId,
  player: Player,
  teamPicks: DraftPick[],
): number {
  const profile = TEAM_NEEDS_2026_27[teamId];
  const group = getPlayerNeedGroup(player);
  const rank = profile.ranks[group];

  const alreadyDraftedAtGroup = teamPicks.filter(
    (pk) => !pk.passed && pk.player && getPlayerNeedGroup(pk.player) === group,
  ).length;

  if (rank === 4) {
    if (alreadyDraftedAtGroup === 0) return 18;
    if (alreadyDraftedAtGroup === 1) return 6;
    return 0;
  }

  if (rank === 3) {
    if (alreadyDraftedAtGroup === 0) return 11;
    if (alreadyDraftedAtGroup === 1) return 3;
    return 0;
  }

  if (rank === 1) {
    return -5;
  }

  return 0;
}
