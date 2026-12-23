import { describe, expect, it } from 'vitest';
import {
  TOTAL_PICKS,
  buildDraftSchedule,
  getCurrentSlot,
  getPlayerMacoteoUrl,
  getTeamCounts,
  getUpcomingSlots,
  normalizeSearchText,
  resolveOriginTeamId,
  validatePick,
} from './rules';
import { DraftPick, Player, TeamSlot } from './types';

const SAMPLE_TEAMS: TeamSlot[] = [
  { seed: 1, teamId: 'EO', ownerClientId: 'h', isBot: false },
  { seed: 2, teamId: 'LE', ownerClientId: 'p2', isBot: false },
  { seed: 3, teamId: 'TL', ownerClientId: 'p3', isBot: false },
  { seed: 4, teamId: 'AC', ownerClientId: 'p4', isBot: false },
];

describe('LIDOM Re-Entry Rules', () => {
  it('generates exactly 24 picks following the official 6-round order', () => {
    const schedule = buildDraftSchedule(SAMPLE_TEAMS);
    expect(schedule).toHaveLength(TOTAL_PICKS);

    const byRound = (r: number) =>
      schedule.filter((s) => s.round === r).map((s) => s.teamId);

    expect(byRound(1)).toEqual(['EO', 'LE', 'TL', 'AC']);
    expect(byRound(2)).toEqual(['LE', 'EO', 'AC', 'TL']);
    expect(byRound(3)).toEqual(['TL', 'AC', 'EO', 'LE']);
    expect(byRound(4)).toEqual(['AC', 'TL', 'LE', 'EO']);
    expect(byRound(5)).toEqual(['EO', 'LE', 'TL', 'AC']);
    expect(byRound(6)).toEqual(['LE', 'EO', 'AC', 'TL']);
  });

  it('returns current slot and next 3 upcoming slots', () => {
    const state = {
      phase: 'DRAFTING' as const,
      teams: SAMPLE_TEAMS,
      currentPickIndex: 2, // R1 Pick 3 -> TL
    };
    const current = getCurrentSlot(state);
    expect(current?.overallPick).toBe(3);
    expect(current?.teamId).toBe('TL');

    const upcoming = getUpcomingSlots(state, 3);
    expect(upcoming.map((s) => `${s.overallPick}:${s.teamId}`)).toEqual([
      '4:AC',
      '5:LE',
      '6:EO',
    ]);
  });

  it('blocks selecting a 4th import player while allowing natives', () => {
    const impPlayer: Player = {
      id: 'imp-4',
      nombre: 'Importado Cuatro',
      posicion: 'P',
      equipo_origen: 'Toros del Este',
      estatus: 'Importado',
    };
    const natPlayer: Player = {
      id: 'nat-1',
      nombre: 'Nativo Uno',
      posicion: 'INF',
      equipo_origen: 'Toros del Este',
      estatus: 'Nativo',
    };

    const picks: DraftPick[] = [1, 2, 3].map((i) => ({
      overallPick: i,
      round: i,
      pickInRound: 1,
      seed: 1,
      teamId: 'EO',
      player: {
        id: `imp-${i}`,
        nombre: `Importado ${i}`,
        posicion: 'P',
        equipo_origen: 'Toros del Este',
        estatus: 'Importado',
      },
      passed: false,
      pickedByClientId: 'h',
      pickedByName: 'Host',
      forcedByHost: false,
      timestamp: Date.now(),
    }));

    const counts = getTeamCounts(picks, 'EO');
    expect(counts.imports).toBe(3);
    expect(counts.importLimitReached).toBe(true);

    const state = {
      phase: 'DRAFTING' as const,
      teams: SAMPLE_TEAMS,
      currentPickIndex: 0, // EO on the clock
      availablePlayers: [impPlayer, natPlayer],
      picks,
    };

    const impCheck = validatePick(state, 'EO', impPlayer);
    expect(impCheck.ok).toBe(false);
    if (!impCheck.ok) {
      expect(impCheck.code).toBe('IMPORT_LIMIT_REACHED');
    }

    const natCheck = validatePick(state, 'EO', natPlayer);
    expect(natCheck.ok).toBe(true);
  });

  it('normalizes accented search text', () => {
    expect(normalizeSearchText('Ronny Simón')).toBe('ronny simon');
    expect(normalizeSearchText('Águilas Cibaeñas')).toBe('aguilas cibaenas');
  });

  it('resolves official team names and acronyms without substring collisions', () => {
    expect(resolveOriginTeamId('Gigantes del Cibao')).toBe('GC');
    expect(resolveOriginTeamId('Toros del Este')).toBe('TE');
    expect(resolveOriginTeamId('Águilas Cibaeñas')).toBe('AC');
    expect(resolveOriginTeamId('Estrellas Orientales')).toBe('EO');
    expect(resolveOriginTeamId('Leones del Escogido')).toBe('LE');
    expect(resolveOriginTeamId('Tigres del Licey')).toBe('TL');

    expect(resolveOriginTeamId('GC')).toBe('GC');
    expect(resolveOriginTeamId('te')).toBe('TE');
    expect(resolveOriginTeamId('AC')).toBe('AC');
    expect(resolveOriginTeamId('EO')).toBe('EO');
    expect(resolveOriginTeamId('LE')).toBe('LE');
    expect(resolveOriginTeamId('TL')).toBe('TL');
  });

  it('returns direct Macoteo URL or falls back to search URL', () => {
    expect(
      getPlayerMacoteoUrl({
        nombre: 'Ronny Simón',
        macoteoUrl: 'https://www.macoteo.com/jugadores/ronny-simon-682927',
      }),
    ).toBe('https://www.macoteo.com/jugadores/ronny-simon-682927');
    expect(getPlayerMacoteoUrl({ nombre: 'Juan Pérez' })).toBe(
      'https://www.macoteo.com/buscar?q=Juan%20P%C3%A9rez',
    );
  });
});
