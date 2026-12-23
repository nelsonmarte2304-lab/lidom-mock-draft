import { describe, expect, it } from 'vitest';
import { chooseAutoPickPlayer } from './bot';
import { DraftPick, Player, TeamSlot } from './types';

const TEAMS: TeamSlot[] = [
  { seed: 1, teamId: 'EO', ownerClientId: 'h', isBot: false },
  { seed: 2, teamId: 'LE', ownerClientId: null, isBot: true },
  { seed: 3, teamId: 'TL', ownerClientId: null, isBot: true },
  { seed: 4, teamId: 'AC', ownerClientId: null, isBot: true },
];

describe('Bot & Auto-Pick Engine', () => {
  it('picks from private queue in priority order while skipping disallowed imports', () => {
    const imp4: Player = {
      id: 'imp-queued',
      nombre: 'Importado Cola',
      posicion: 'P',
      equipo_origen: 'Toros del Este',
      estatus: 'Importado',
    };
    const natQueued: Player = {
      id: 'nat-queued',
      nombre: 'Nativo Cola',
      posicion: 'INF',
      equipo_origen: 'Toros del Este',
      estatus: 'Nativo',
    };
    const natOther: Player = {
      id: 'nat-other',
      nombre: 'Nativo Alto WAR',
      posicion: 'OF',
      equipo_origen: 'Gigantes del Cibao',
      estatus: 'Nativo',
      stats: { season: '2026-27', war: 2.5, ops: 0.95, avg: 0.34, hr: 6 },
    };

    const existingPicks: DraftPick[] = [1, 2, 3].map((i) => ({
      overallPick: i,
      round: i,
      pickInRound: 1,
      seed: 1,
      teamId: 'EO',
      player: {
        id: `prev-imp-${i}`,
        nombre: `Prev Imp ${i}`,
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

    const state = {
      phase: 'DRAFTING' as const,
      teams: TEAMS,
      currentPickIndex: 0, // EO on the clock
      availablePlayers: [imp4, natOther, natQueued],
      picks: existingPicks,
    };

    // Queue puts imp4 first, natQueued second. Since EO has 3/3 imports, it must skip imp4 and pick natQueued!
    const chosen = chooseAutoPickPlayer(state, 'EO', ['imp-queued', 'nat-queued']);
    expect(chosen?.id).toBe('nat-queued');
  });

  it('uses stats and positional balance when no queue is provided', () => {
    const lowPitcher: Player = {
      id: 'p-low',
      nombre: 'Pitcher Bajo',
      posicion: 'P',
      equipo_origen: 'Toros del Este',
      estatus: 'Nativo',
      stats: { season: '2026-27', era: 6.2, ip: 10, so: 5, war: -0.2 },
    };
    const acePitcher: Player = {
      id: 'p-ace',
      nombre: 'Pitcher Ace',
      posicion: 'P',
      equipo_origen: 'Toros del Este',
      estatus: 'Nativo',
      stats: { season: '2026-27', era: 1.45, ip: 42, so: 44, war: 1.9 },
    };

    const state = {
      phase: 'DRAFTING' as const,
      teams: TEAMS,
      currentPickIndex: 0,
      availablePlayers: [lowPitcher, acePitcher],
      picks: [],
    };

    const chosen = chooseAutoPickPlayer(state, 'EO', []);
    expect(chosen?.id).toBe('p-ace');
  });

  it('never skips elite BPA talent like Ronny Simón for positional need', () => {
    const ronnySimon: Player = {
      id: 'te-33',
      nombre: 'Ronny Simón',
      posicion: 'OF',
      equipo_origen: 'Toros del Este',
      estatus: 'Nativo',
      stats: { season: '2026-27', avg: 0.358, ops: 1.036, hr: 4, sb: 22, war: 3.41 },
    };
    const avgInf: Player = {
      id: 'inf-avg',
      nombre: 'Infielder Promedio',
      posicion: 'INF',
      equipo_origen: 'Gigantes del Cibao',
      estatus: 'Nativo',
      stats: { season: '2026-27', avg: 0.255, ops: 0.72, hr: 1, sb: 2, war: 0.4 },
    };

    const state = {
      phase: 'DRAFTING' as const,
      teams: TEAMS,
      currentPickIndex: 3, // AC on the clock (AC is #1 in OF, #4 need in INF)
      availablePlayers: [avgInf, ronnySimon],
      picks: [],
    };

    const chosen = chooseAutoPickPlayer(state, 'AC', []);
    expect(chosen?.id).toBe('te-33');
  });

  it('uses PlayBall RD team needs as a decisive tie-breaker between comparable players', () => {
    const comparableStarter: Player = {
      id: 'sp-solid',
      nombre: 'Abridor Sólido',
      posicion: 'P',
      equipo_origen: 'Toros del Este',
      estatus: 'Nativo',
      stats: { season: '2026-27', g: 8, ip: 32, era: 3.1, so: 28, sv: 0, war: 0.9 },
    };
    const comparableInf: Player = {
      id: 'inf-solid',
      nombre: 'Infielder Sólido',
      posicion: 'INF',
      equipo_origen: 'Gigantes del Cibao',
      estatus: 'Nativo',
      stats: { season: '2026-27', g: 32, avg: 0.305, ops: 0.86, hr: 4, sb: 5, war: 1.05 },
    };

    // LE (#4 need in SP, #1 strength in INF) picks the Starter
    const leChosen = chooseAutoPickPlayer(
      {
        phase: 'DRAFTING',
        teams: TEAMS,
        currentPickIndex: 1, // LE
        availablePlayers: [comparableInf, comparableStarter],
        picks: [],
      },
      'LE',
      [],
    );
    expect(leChosen?.id).toBe('sp-solid');

    // TL (#1 strength in SP, #3 need in INF) picks the Infielder
    const tlChosen = chooseAutoPickPlayer(
      {
        phase: 'DRAFTING',
        teams: TEAMS,
        currentPickIndex: 2, // TL
        availablePlayers: [comparableStarter, comparableInf],
        picks: [],
      },
      'TL',
      [],
    );
    expect(tlChosen?.id).toBe('inf-solid');
  });
});
