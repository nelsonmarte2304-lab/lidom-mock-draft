import { describe, expect, it } from 'vitest';
import { parsePlayersInput } from './parser';

describe('Player Input Parser', () => {
  it('parses CSV with header and normalizes positions, origin teams and status', () => {
    const csv = [
      'Nombre, Posicion, Equipo, Estatus',
      'Ronny Simón, SS, TE, NAT',
      'Troy Johnston, 1B, Toros del Este, IMP',
      'Nabil Crismatt, RHP, GC, Importado',
      'Mel Rojas Jr., LF, Gigantes del Cibao, Nativo',
    ].join('\n');

    const res = parsePlayersInput(csv);
    expect(res.errors).toHaveLength(0);
    expect(res.players).toEqual([
      {
        nombre: 'Ronny Simón',
        posicion: 'INF',
        equipo_origen: 'Toros del Este',
        estatus: 'Nativo',
      },
      {
        nombre: 'Troy Johnston',
        posicion: 'INF',
        equipo_origen: 'Toros del Este',
        estatus: 'Importado',
      },
      {
        nombre: 'Nabil Crismatt',
        posicion: 'P',
        equipo_origen: 'Gigantes del Cibao',
        estatus: 'Importado',
      },
      {
        nombre: 'Mel Rojas Jr.',
        posicion: 'OF',
        equipo_origen: 'Gigantes del Cibao',
        estatus: 'Nativo',
      },
    ]);
  });

  it('parses JSON arrays', () => {
    const json = JSON.stringify([
      {
        nombre: 'Tres Barrera',
        posicion: 'C',
        equipo_origen: 'Toros del Este',
        estatus: 'Importado',
      },
    ]);
    const res = parsePlayersInput(json);
    expect(res.errors).toHaveLength(0);
    expect(res.players).toHaveLength(1);
    expect(res.players[0].posicion).toBe('C');
  });
});
