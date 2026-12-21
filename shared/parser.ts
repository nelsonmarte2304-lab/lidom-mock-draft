import { PlayerInput, PlayerPosition, PlayerStatus } from './types';

export interface ParsePlayersResult {
  players: PlayerInput[];
  errors: string[];
}

const POSITION_MAP: Record<string, PlayerPosition> = {
  P: 'P',
  RHP: 'P',
  LHP: 'P',
  SP: 'P',
  RP: 'P',
  CL: 'P',
  PITCHER: 'P',
  LANZADOR: 'P',
  C: 'C',
  CATCHER: 'C',
  RECEPTOR: 'C',
  INF: 'INF',
  IF: 'INF',
  INFIELD: 'INF',
  INFIELDER: 'INF',
  '1B': 'INF',
  '2B': 'INF',
  '3B': 'INF',
  SS: 'INF',
  UT: 'INF',
  UTIL: 'INF',
  OF: 'OF',
  LF: 'OF',
  CF: 'OF',
  RF: 'OF',
  OUTFIELD: 'OF',
  OUTFIELDER: 'OF',
  JARDINERO: 'OF',
};

const TEAM_NAME_MAP: Record<string, string> = {
  TE: 'Toros del Este',
  TOROS: 'Toros del Este',
  GC: 'Gigantes del Cibao',
  GIGANTES: 'Gigantes del Cibao',
  AC: 'Águilas Cibaeñas',
  AGUILAS: 'Águilas Cibaeñas',
  ÁGUILAS: 'Águilas Cibaeñas',
  EO: 'Estrellas Orientales',
  ESTRELLAS: 'Estrellas Orientales',
  LE: 'Leones del Escogido',
  ESCOGIDO: 'Leones del Escogido',
  TL: 'Tigres del Licey',
  LICEY: 'Tigres del Licey',
};

export function normalizePosition(raw: string): PlayerPosition | null {
  const key = raw.trim().toUpperCase();
  return POSITION_MAP[key] ?? null;
}

export function normalizeStatus(raw: string): PlayerStatus | null {
  const key = raw
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();

  if (key === 'NAT' || key === 'NATIVO' || key === 'NATIVA' || key === 'DOM' || key === 'DOMINICANO') {
    return 'Nativo';
  }
  if (
    key === 'IMP' ||
    key === 'IMPORTADO' ||
    key === 'IMPORTADA' ||
    key === 'EXT' ||
    key === 'EXTRANJERO' ||
    key === 'REFUERZO'
  ) {
    return 'Importado';
  }
  return null;
}

export function normalizeOriginTeam(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'Por definir';
  const mapped = TEAM_NAME_MAP[trimmed.toUpperCase()];
  return mapped ?? trimmed;
}

function splitDelimitedLine(line: string): string[] {
  if (line.includes('\t')) return line.split('\t').map((s) => s.trim());
  if (line.includes(';')) return line.split(';').map((s) => s.trim());
  if (line.includes('|')) return line.split('|').map((s) => s.trim());

  // Basic CSV split supporting quoted commas
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parsePlayersInput(raw: string): ParsePlayersResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { players: [], errors: ['El texto está vacío.'] };
  }

  // Try JSON array first
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (!Array.isArray(parsed)) {
        return { players: [], errors: ['El JSON debe ser un arreglo de jugadores.'] };
      }
      const players: PlayerInput[] = [];
      const errors: string[] = [];
      parsed.forEach((item, index) => {
        if (!item || typeof item !== 'object') {
          errors.push(`Elemento #${index + 1}: formato inválido.`);
          return;
        }
        const rec = item as Record<string, unknown>;
        const nombre = String(rec.nombre ?? rec.name ?? '').trim();
        const pos = normalizePosition(String(rec.posicion ?? rec.position ?? rec.pos ?? ''));
        const equipo = normalizeOriginTeam(String(rec.equipo_origen ?? rec.equipo ?? rec.team ?? ''));
        const estatus = normalizeStatus(String(rec.estatus ?? rec.status ?? 'Nativo'));

        if (!nombre) {
          errors.push(`Elemento #${index + 1}: falta el nombre.`);
          return;
        }
        if (!pos) {
          errors.push(`Elemento #${index + 1} (${nombre}): posición inválida.`);
          return;
        }
        if (!estatus) {
          errors.push(`Elemento #${index + 1} (${nombre}): estatus inválido.`);
          return;
        }
        players.push({ nombre, posicion: pos, equipo_origen: equipo, estatus });
      });
      return { players, errors };
    } catch {
      return { players: [], errors: ['JSON inválido. Verifica la sintaxis.'] };
    }
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const players: PlayerInput[] = [];
  const errors: string[] = [];

  lines.forEach((line, idx) => {
    const parts = splitDelimitedLine(line);
    // Skip header row
    if (
      idx === 0 &&
      /^(nombre|jugador|player|name)$/i.test(parts[0]?.replace(/^["']|["']$/g, '') ?? '')
    ) {
      return;
    }

    if (parts.length < 2) {
      errors.push(`Línea ${idx + 1}: se esperaba "Nombre, Posición, Equipo, Estatus".`);
      return;
    }

    const nombre = parts[0].replace(/^["']|["']$/g, '').trim();
    const pos = normalizePosition(parts[1] ?? '');

    let equipoRaw = parts[2] ?? '';
    let estatusRaw = parts[3] ?? '';

    // Allow 3-column format: Nombre, Posición, Estatus (if 3rd col is Nativo/Importado)
    if (parts.length === 3 && normalizeStatus(equipoRaw)) {
      estatusRaw = equipoRaw;
      equipoRaw = '';
    }

    const estatus = estatusRaw ? normalizeStatus(estatusRaw) : 'Nativo';
    const equipo = normalizeOriginTeam(equipoRaw);

    if (!nombre) {
      errors.push(`Línea ${idx + 1}: falta el nombre del jugador.`);
      return;
    }
    if (!pos) {
      errors.push(`Línea ${idx + 1} (${nombre}): posición "${parts[1]}" no reconocida (usa P, C, INF u OF).`);
      return;
    }
    if (!estatus) {
      errors.push(`Línea ${idx + 1} (${nombre}): estatus "${estatusRaw}" no reconocido (usa Nativo o Importado).`);
      return;
    }

    players.push({
      nombre,
      posicion: pos,
      equipo_origen: equipo,
      estatus,
    });
  });

  return { players, errors };
}
