import { describe, expect, it } from 'vitest';
import { gradeDraft, scoreToLetterGrade } from './grading';
import { DraftPick, Player, TeamSlot } from './types';

const TEAMS: TeamSlot[] = [
  { seed: 1, teamId: 'EO', ownerClientId: 'h', isBot: false },
  { seed: 2, teamId: 'LE', ownerClientId: 'p2', isBot: false },
  { seed: 3, teamId: 'TL', ownerClientId: 'p3', isBot: false },
  { seed: 4, teamId: 'AC', ownerClientId: 'p4', isBot: false },
];

function makePick(
  overallPick: number,
  round: number,
  teamId: TeamSlot['teamId'],
  player: Player | null,
): DraftPick {
  return {
    overallPick,
    round,
    pickInRound: 1,
    seed: 1,
    teamId,
    player,
    passed: player === null,
    pickedByClientId: 'h',
    pickedByName: 'Host',
    forcedByHost: false,
    timestamp: Date.now(),
  };
}

describe('Draft Grading Engine', () => {
  it('maps numeric scores to expected letter grades', () => {
    expect(scoreToLetterGrade(95)).toBe('A+');
    expect(scoreToLetterGrade(89)).toBe('A');
    expect(scoreToLetterGrade(85)).toBe('A-');
    expect(scoreToLetterGrade(80)).toBe('B+');
    expect(scoreToLetterGrade(75)).toBe('B');
    expect(scoreToLetterGrade(70)).toBe('B-');
    expect(scoreToLetterGrade(64)).toBe('C+');
    expect(scoreToLetterGrade(56)).toBe('C');
    expect(scoreToLetterGrade(40)).toBe('C-');
  });

  it('ranks a high-WAR balanced draft above a passed/unbalanced draft', () => {
    const picks: DraftPick[] = [
      // EO: 3 strong pitchers + 3 strong hitters
      makePick(1, 1, 'EO', {
        id: 'e1', nombre: 'Bateador Top', posicion: 'OF', equipo_origen: 'Toros del Este', estatus: 'Nativo',
        stats: { season: '2026-27', avg: 0.35, ops: 1.01, hr: 6, war: 3.1 },
      }),
      makePick(5, 2, 'EO', {
        id: 'e2', nombre: 'Ace Top', posicion: 'P', equipo_origen: 'Toros del Este', estatus: 'Nativo',
        stats: { season: '2026-27', era: 1.85, ip: 40, so: 42, war: 1.8 },
      }),
      makePick(9, 3, 'EO', {
        id: 'e3', nombre: 'INF Top', posicion: 'INF', equipo_origen: 'Gigantes del Cibao', estatus: 'Nativo',
        stats: { season: '2026-27', avg: 0.31, ops: 0.89, hr: 4, war: 1.4 },
      }),
      makePick(13, 4, 'EO', {
        id: 'e4', nombre: 'Relevista Top', posicion: 'P', equipo_origen: 'Gigantes del Cibao', estatus: 'Nativo',
        stats: { season: '2026-27', era: 2.1, ip: 22, so: 28, sv: 5, war: 1.1 },
      }),
      makePick(17, 5, 'EO', {
        id: 'e5', nombre: 'Catcher Solid', posicion: 'C', equipo_origen: 'Toros del Este', estatus: 'Nativo',
        stats: { season: '2026-27', avg: 0.28, ops: 0.78, hr: 2, war: 0.8 },
      }),
      makePick(21, 6, 'EO', {
        id: 'e6', nombre: 'Brazo 3', posicion: 'P', equipo_origen: 'Toros del Este', estatus: 'Nativo',
        stats: { season: '2026-27', era: 2.6, ip: 25, so: 22, war: 0.9 },
      }),

      // AC: 3 passed turns + 3 weak picks
      makePick(4, 1, 'AC', null),
      makePick(8, 2, 'AC', null),
      makePick(12, 3, 'AC', null),
      makePick(16, 4, 'AC', {
        id: 'a1', nombre: 'Flojo 1', posicion: 'P', equipo_origen: 'Toros del Este', estatus: 'Nativo',
        stats: { season: '2026-27', era: 6.5, ip: 5, so: 2, war: -0.4 },
      }),
      makePick(20, 5, 'AC', {
        id: 'a2', nombre: 'Flojo 2', posicion: 'P', equipo_origen: 'Toros del Este', estatus: 'Nativo',
        stats: { season: '2026-27', era: 5.9, ip: 6, so: 3, war: -0.2 },
      }),
      makePick(24, 6, 'AC', {
        id: 'a3', nombre: 'Flojo 3', posicion: 'P', equipo_origen: 'Toros del Este', estatus: 'Nativo',
        stats: { season: '2026-27', era: 5.4, ip: 4, so: 2, war: -0.1 },
      }),
    ];

    const results = gradeDraft({ teams: TEAMS, picks, availablePlayers: [] });
    expect(results).toHaveLength(4);
    expect(results[0].teamId).toBe('EO');
    expect(results[0].rank).toBe(1);
    expect(results[0].score).toBeGreaterThan(results[3].score);
    expect(results[3].teamId).toBe('AC');
    expect(results[3].rank).toBe(4);
    expect(results[0].verdict.length).toBeGreaterThan(10);
  });
});
