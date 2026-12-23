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
});
