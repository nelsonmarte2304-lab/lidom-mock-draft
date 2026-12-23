import {
  DraftPick,
  DraftSlot,
  LIDOM_TEAMS,
  Player,
  RoomState,
  TeamId,
  TeamSlot,
} from './types';

export const TOTAL_ROUNDS = 6;
export const TEAMS_COUNT = 4;
export const TOTAL_PICKS = TOTAL_ROUNDS * TEAMS_COUNT; // 24
export const MAX_IMPORTS_PER_TEAM = 3;
export const MIN_NATIVES_PER_TEAM = 3;

/**
 * Orden oficial por ronda del Draft de Reingreso LIDOM
 * según posición (1°, 2°, 3°, 4°) en la serie regular:
 * R1: 1-2-3-4 | R2: 2-1-4-3 | R3: 3-4-1-2
 * R4: 4-3-2-1 | R5: 1-2-3-4 | R6: 2-1-4-3
 */
export const LIDOM_ROUND_ORDER: readonly (readonly [
  1 | 2 | 3 | 4,
  1 | 2 | 3 | 4,
  1 | 2 | 3 | 4,
  1 | 2 | 3 | 4,
])[] = [
  [1, 2, 3, 4],
  [2, 1, 4, 3],
  [3, 4, 1, 2],
  [4, 3, 2, 1],
  [1, 2, 3, 4],
  [2, 1, 4, 3],
];

export function buildDraftSchedule(teams: TeamSlot[]): DraftSlot[] {
  if (teams.length !== TEAMS_COUNT) {
    throw new Error(`Se requieren exactamente ${TEAMS_COUNT} equipos.`);
  }

  const bySeed = new Map<number, TeamSlot>();
  const seenTeams = new Set<TeamId>();
  for (const slot of teams) {
    if (bySeed.has(slot.seed)) {
      throw new Error(`Posición duplicada: ${slot.seed}°`);
    }
    if (seenTeams.has(slot.teamId)) {
      throw new Error(`Equipo duplicado: ${slot.teamId}`);
    }
    bySeed.set(slot.seed, slot);
    seenTeams.add(slot.teamId);
  }

  const schedule: DraftSlot[] = [];
  let overallPick = 1;

  for (let roundIndex = 0; roundIndex < TOTAL_ROUNDS; roundIndex++) {
    const round = roundIndex + 1;
    const seedOrder = LIDOM_ROUND_ORDER[roundIndex];
    for (let i = 0; i < seedOrder.length; i++) {
      const seed = seedOrder[i];
      const teamSlot = bySeed.get(seed);
      if (!teamSlot) {
        throw new Error(`Falta equipo en posición ${seed}°`);
      }
      schedule.push({
        overallPick,
        round,
        pickInRound: i + 1,
        seed,
        teamId: teamSlot.teamId,
      });
      overallPick++;
    }
  }

  return schedule;
}

export function getCurrentSlot(
  state: Pick<RoomState, 'phase' | 'teams' | 'currentPickIndex'>,
): DraftSlot | null {
  if (state.phase !== 'DRAFTING' || state.currentPickIndex >= TOTAL_PICKS) {
    return null;
  }
  const schedule = buildDraftSchedule(state.teams);
  return schedule[state.currentPickIndex] ?? null;
}

export function getUpcomingSlots(
  state: Pick<RoomState, 'phase' | 'teams' | 'currentPickIndex'>,
  count = 3,
): DraftSlot[] {
  if (state.phase !== 'DRAFTING' || state.currentPickIndex >= TOTAL_PICKS) {
    return [];
  }
  const schedule = buildDraftSchedule(state.teams);
  return schedule.slice(state.currentPickIndex + 1, state.currentPickIndex + 1 + count);
}

export interface TeamPickCounts {
  natives: number;
  imports: number;
  passed: number;
  total: number;
  importLimitReached: boolean;
}

export function getTeamCounts(picks: DraftPick[], teamId: TeamId): TeamPickCounts {
  let natives = 0;
  let imports = 0;
  let passed = 0;
  let total = 0;

  for (const pick of picks) {
    if (pick.teamId !== teamId) continue;
    total++;
    if (pick.passed || !pick.player) {
      passed++;
    } else if (pick.player.estatus === 'Importado') {
      imports++;
    } else {
      natives++;
    }
  }

  return {
    natives,
    imports,
    passed,
    total,
    importLimitReached: imports >= MAX_IMPORTS_PER_TEAM,
  };
}

export type PickValidationResult =
  | { ok: true }
  | { ok: false; code: 'NOT_DRAFTING' | 'WRONG_TURN' | 'PLAYER_UNAVAILABLE' | 'IMPORT_LIMIT_REACHED'; message: string };

export function validatePick(
  state: Pick<RoomState, 'phase' | 'teams' | 'currentPickIndex' | 'availablePlayers' | 'picks'>,
  teamId: TeamId,
  player: Player,
): PickValidationResult {
  if (state.phase !== 'DRAFTING') {
    return { ok: false, code: 'NOT_DRAFTING', message: 'El draft no está activo.' };
  }

  const currentSlot = getCurrentSlot(state);
  if (!currentSlot || currentSlot.teamId !== teamId) {
    return { ok: false, code: 'WRONG_TURN', message: 'No es el turno de este equipo.' };
  }

  const exists = state.availablePlayers.some((p) => p.id === player.id);
  if (!exists) {
    return {
      ok: false,
      code: 'PLAYER_UNAVAILABLE',
      message: 'Este jugador ya fue seleccionado o no está disponible.',
    };
  }

  const counts = getTeamCounts(state.picks, teamId);
  if (player.estatus === 'Importado' && counts.imports >= MAX_IMPORTS_PER_TEAM) {
    const teamName = LIDOM_TEAMS[teamId].name;
    return {
      ok: false,
      code: 'IMPORT_LIMIT_REACHED',
      message: `${teamName} ya alcanzó el máximo de ${MAX_IMPORTS_PER_TEAM} importados. Debe seleccionar un jugador Nativo.`,
    };
  }

  return { ok: true };
}

export function normalizeSearchText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const ORIGIN_ACRONYM_MAP: Record<string, TeamId> = {
  te: 'TE',
  gc: 'GC',
  ac: 'AC',
  eo: 'EO',
  le: 'LE',
  tl: 'TL',
};

const ORIGIN_WORD_KEYWORDS: Array<{ id: TeamId; words: string[] }> = [
  { id: 'TE', words: ['toros'] },
  { id: 'GC', words: ['gigantes'] },
  { id: 'AC', words: ['aguilas'] },
  { id: 'EO', words: ['estrellas'] },
  { id: 'LE', words: ['escogido', 'leones'] },
  { id: 'TL', words: ['licey', 'tigres'] },
];

export function resolveOriginTeamId(originName: string): TeamId | null {
  const norm = normalizeSearchText(originName);
  if (!norm) return null;

  const exactAcronym = ORIGIN_ACRONYM_MAP[norm];
  if (exactAcronym) return exactAcronym;

  for (const entry of ORIGIN_WORD_KEYWORDS) {
    if (entry.words.some((w) => norm.includes(w))) {
      return entry.id;
    }
  }
  return null;
}

export function getPlayerMacoteoUrl(
  player: Pick<Player, 'nombre' | 'macoteoUrl'>,
): string {
  if (player.macoteoUrl) return player.macoteoUrl;
  return `https://www.macoteo.com/buscar?q=${encodeURIComponent(player.nombre)}`;
}
