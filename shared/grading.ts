import { Player, RoomState, TeamId } from './types';

export type LetterGrade = 'A+' | 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C+' | 'C' | 'C-';

export interface TeamDraftGrade {
  rank: number;
  teamId: TeamId;
  seed: 1 | 2 | 3 | 4;
  score: number;
  grade: LetterGrade;
  productionScore: number;
  balanceScore: number;
  valueScore: number;
  totalWar: number;
  avgOps: number | null;
  avgEra: number | null;
  pitchersCount: number;
  hittersCount: number;
  passedCount: number;
  verdict: string;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function getPlayerDraftValue(player: Player): number {
  const st = player.stats;
  if (!st) return 50;

  if (player.posicion === 'P') {
    const warPart = (st.war ?? 0) * 18;
    const eraPart = st.era !== undefined ? (4.0 - st.era) * 6.5 : 0;
    const ipPart = Math.min(14, (st.ip ?? 0) * 0.32);
    const soPart = Math.min(10, (st.so ?? 0) * 0.22);
    const svPart = Math.min(8, (st.sv ?? 0) * 1.4);
    return Math.round(clamp(54 + warPart + eraPart + ipPart + soPart + svPart, 10, 98));
  }

  const warPart = (st.war ?? 0) * 16;
  const opsPart = st.ops !== undefined ? (st.ops - 0.68) * 52 : 0;
  const hrPart = (st.hr ?? 0) * 1.6;
  const sbPart = (st.sb ?? 0) * 0.7;
  const avgPart = st.avg !== undefined ? (st.avg - 0.25) * 45 : 0;
  return Math.round(clamp(54 + warPart + opsPart + hrPart + sbPart + avgPart, 10, 98));
}

export function scoreToLetterGrade(score: number): LetterGrade {
  if (score >= 93) return 'A+';
  if (score >= 88) return 'A';
  if (score >= 84) return 'A-';
  if (score >= 80) return 'B+';
  if (score >= 75) return 'B';
  if (score >= 70) return 'B-';
  if (score >= 64) return 'C+';
  if (score >= 56) return 'C';
  return 'C-';
}

function buildVerdict(params: {
  avgOps: number | null;
  avgEra: number | null;
  pitchersCount: number;
  hittersCount: number;
  totalWar: number;
  passedCount: number;
  balanceScore: number;
  valueScore: number;
  rank: number;
}): string {
  const {
    avgOps,
    avgEra,
    pitchersCount,
    hittersCount,
    totalWar,
    passedCount,
    balanceScore,
    valueScore,
    rank,
  } = params;

  if (passedCount >= 2) {
    return `Dejó ${passedCount} turnos sin elegir y perdió profundidad clave para el Round Robin.`;
  }
  if (pitchersCount === 0) {
    return 'Ofensiva completa, pero no seleccionó lanzadores para reforzar el pitcheo.';
  }
  if (hittersCount === 0) {
    return 'Puro pitcheo en el tablero; faltó añadir bateo para equilibrar la alineación.';
  }
  if (avgEra !== null && avgEra <= 2.75 && pitchersCount >= 2 && avgOps !== null && avgOps >= 0.80) {
    return `Draft muy completo: combinó bateo de poder (${avgOps.toFixed(3)} OPS) con pitcheo sólido (${avgEra.toFixed(2)} ERA).`;
  }
  if (avgOps !== null && avgOps >= 0.84 && pitchersCount <= 1) {
    return `Mejor ataque proyectado (${avgOps.toFixed(3)} OPS), aunque algo corto de brazos (${pitchersCount} P).`;
  }
  if (avgEra !== null && avgEra <= 2.85 && pitchersCount >= 3) {
    return `Cuerpo de lanzadores blindado (${avgEra.toFixed(2)} ERA combinada entre ${pitchersCount} brazos).`;
  }
  if (valueScore >= 82 && balanceScore >= 82) {
    return `Excelente lectura del tablero: sacó gran valor en rondas medias (+${totalWar.toFixed(1)} WAR).`;
  }
  if (rank === 1) {
    return `El grupo más sólido en conjunto (+${totalWar.toFixed(1)} WAR acumulado y buen balance).`;
  }
  if (balanceScore >= 85) {
    return `Roster bien equilibrado entre ${pitchersCount} lanzadores y ${hittersCount} jugadores de posición.`;
  }
  return `Selección competitiva con +${totalWar.toFixed(1)} WAR combinado para la serie semifinal.`;
}

export function gradeDraft(
  state: Pick<RoomState, 'teams' | 'picks' | 'availablePlayers'>,
): TeamDraftGrade[] {
  const draftedPlayers = state.picks
    .map((pk) => pk.player)
    .filter((p): p is Player => p !== null);

  const allEvaluated = [...draftedPlayers, ...state.availablePlayers];
  const avgLeagueValue =
    allEvaluated.length > 0
      ? allEvaluated.reduce((acc, p) => acc + getPlayerDraftValue(p), 0) / allEvaluated.length
      : 55;

  const rawGrades = state.teams.map((slot) => {
    const teamPicks = state.picks.filter((pk) => pk.teamId === slot.teamId);

    let valueSum = 0;
    let totalWar = 0;
    let pitchersCount = 0;
    let hittersCount = 0;
    let catchersCount = 0;
    let passedCount = 0;

    const opsList: number[] = [];
    const eraList: number[] = [];
    let lateRoundBonusSum = 0;
    let lateRoundCount = 0;

    for (const pk of teamPicks) {
      if (pk.passed || !pk.player) {
        passedCount++;
        continue;
      }

      const pl = pk.player;
      const val = getPlayerDraftValue(pl);
      valueSum += val;
      totalWar += pl.stats?.war ?? 0;

      if (pl.posicion === 'P') {
        pitchersCount++;
        if (pl.stats?.era !== undefined) eraList.push(pl.stats.era);
      } else {
        hittersCount++;
        if (pl.posicion === 'C') catchersCount++;
        if (pl.stats?.ops !== undefined) opsList.push(pl.stats.ops);
      }

      if (pk.round >= 3) {
        lateRoundBonusSum += val - avgLeagueValue;
        lateRoundCount++;
      }
    }

    const totalSlots = Math.max(6, teamPicks.length);
    const avgPickValue = valueSum / totalSlots;
    const productionScore = Math.round(
      clamp(avgPickValue + clamp(totalWar * 2.5, -8, 14), 0, 100),
    );

    let balance = 100;
    balance -= passedCount * 22;
    if (pitchersCount === 0) balance -= 32;
    else if (pitchersCount === 1) balance -= 14;
    else if (pitchersCount === 5) balance -= 12;
    else if (pitchersCount >= 6) balance -= 28;

    if (hittersCount === 0) balance -= 30;
    else if (hittersCount === 1) balance -= 14;

    if (catchersCount >= 2) balance -= (catchersCount - 1) * 16;
    const balanceScore = Math.round(clamp(balance, 0, 100));

    const lateAvgDelta = lateRoundCount > 0 ? lateRoundBonusSum / lateRoundCount : 0;
    const overallDelta = avgPickValue - avgLeagueValue;
    const valueScore = Math.round(
      clamp(70 + lateAvgDelta * 1.15 + overallDelta * 0.65 - passedCount * 10, 0, 100),
    );

    const score = Math.round(
      clamp(productionScore * 0.5 + balanceScore * 0.25 + valueScore * 0.25, 0, 100),
    );

    const avgOps =
      opsList.length > 0
        ? Number((opsList.reduce((a, b) => a + b, 0) / opsList.length).toFixed(3))
        : null;
    const avgEra =
      eraList.length > 0
        ? Number((eraList.reduce((a, b) => a + b, 0) / eraList.length).toFixed(2))
        : null;

    return {
      rank: 1,
      teamId: slot.teamId,
      seed: slot.seed,
      score,
      grade: scoreToLetterGrade(score),
      productionScore,
      balanceScore,
      valueScore,
      totalWar: Number(totalWar.toFixed(2)),
      avgOps,
      avgEra,
      pitchersCount,
      hittersCount,
      passedCount,
      verdict: '',
    };
  });

  rawGrades.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.totalWar !== a.totalWar) return b.totalWar - a.totalWar;
    return b.productionScore - a.productionScore;
  });

  return rawGrades.map((item, idx) => {
    const rank = idx + 1;
    return {
      ...item,
      rank,
      verdict: buildVerdict({
        avgOps: item.avgOps,
        avgEra: item.avgEra,
        pitchersCount: item.pitchersCount,
        hittersCount: item.hittersCount,
        totalWar: item.totalWar,
        passedCount: item.passedCount,
        balanceScore: item.balanceScore,
        valueScore: item.valueScore,
        rank,
      }),
    };
  });
}
