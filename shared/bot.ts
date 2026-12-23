import { validatePick } from './rules';
import { getTeamNeedBonus } from './teamNeeds';
import { DraftPick, Player, PlayerPosition, RoomState, TeamId } from './types';

function countPositions(teamPicks: DraftPick[]): Record<PlayerPosition, number> {
  const counts: Record<PlayerPosition, number> = { P: 0, C: 0, INF: 0, OF: 0 };
  for (const pk of teamPicks) {
    if (!pk.passed && pk.player) {
      counts[pk.player.posicion]++;
    }
  }
  return counts;
}

export function scorePlayerForTeam(
  player: Player,
  teamPicks: DraftPick[],
  teamId?: TeamId,
): number {
  const st = player.stats;
  let baseScore = 45;

  if (st) {
    if (player.posicion === 'P') {
      const warPart = (st.war ?? 0) * 42;
      const eraPart = st.era !== undefined ? Math.max(-15, (4.5 - st.era) * 10) : 0;
      const ipPart = Math.min(25, (st.ip ?? 0) * 0.6);
      const soPart = Math.min(18, (st.so ?? 0) * 0.45);
      const svPart = Math.min(12, (st.sv ?? 0) * 2.2);
      baseScore = 50 + warPart + eraPart + ipPart + soPart + svPart;
    } else {
      const warPart = (st.war ?? 0) * 40;
      const opsPart = st.ops !== undefined ? (st.ops - 0.65) * 95 : 0;
      const hrPart = (st.hr ?? 0) * 3.5;
      const sbPart = (st.sb ?? 0) * 1.4;
      baseScore = 50 + warPart + opsPart + hrPart + sbPart;
    }
    if (st.season === '2025-26') {
      baseScore -= 6;
    }
  }

  // Positional balance for a 6-pick LIDOM Re-Entry roster
  const posCounts = countPositions(teamPicks);
  let posAdjustment = 0;

  if (player.posicion === 'C') {
    posAdjustment = posCounts.C >= 1 ? -35 : 4;
  } else if (player.posicion === 'P') {
    if (posCounts.P < 2) posAdjustment = 10;
    else if (posCounts.P === 2) posAdjustment = 4;
    else if (posCounts.P >= 4) posAdjustment = -18;
  } else if (player.posicion === 'INF') {
    if (posCounts.INF === 0) posAdjustment = 8;
    else if (posCounts.INF >= 3) posAdjustment = -15;
  } else if (player.posicion === 'OF') {
    if (posCounts.OF === 0) posAdjustment = 8;
    else if (posCounts.OF >= 3) posAdjustment = -15;
  }

  const needBonus = teamId ? getTeamNeedBonus(teamId, player, teamPicks) : 0;

  return Number((baseScore + posAdjustment + needBonus).toFixed(2));
}

export function chooseAutoPickPlayer(
  state: Pick<RoomState, 'phase' | 'teams' | 'currentPickIndex' | 'availablePlayers' | 'picks'>,
  teamId: TeamId,
  preferredQueueIds: string[] = [],
): Player | null {
  const eligible = state.availablePlayers.filter(
    (p) => validatePick(state, teamId, p).ok,
  );
  if (eligible.length === 0) return null;

  const eligibleMap = new Map(eligible.map((p) => [p.id, p]));
  for (const qId of preferredQueueIds) {
    const queuedPlayer = eligibleMap.get(qId);
    if (queuedPlayer) return queuedPlayer;
  }

  const teamPicks = state.picks.filter((pk) => pk.teamId === teamId);
  let best = eligible[0];
  let bestScore = scorePlayerForTeam(best, teamPicks, teamId);

  for (let i = 1; i < eligible.length; i++) {
    const candidate = eligible[i];
    const score = scorePlayerForTeam(candidate, teamPicks, teamId);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }

  return best;
}
