export type TeamId = 'EO' | 'LE' | 'TL' | 'AC' | 'GC' | 'TE';

export interface TeamInfo {
  id: TeamId;
  name: string;
  shortName: string;
  color: string;
  softBg: string;
  textColor: string;
  borderColor: string;
}

export const LIDOM_TEAMS: Record<TeamId, TeamInfo> = {
  EO: {
    id: 'EO',
    name: 'Estrellas Orientales',
    shortName: 'Estrellas',
    color: '#15803D',
    softBg: 'rgba(21, 128, 61, 0.10)',
    textColor: '#15803D',
    borderColor: 'rgba(21, 128, 61, 0.30)',
  },
  LE: {
    id: 'LE',
    name: 'Leones del Escogido',
    shortName: 'Escogido',
    color: '#DC2626',
    softBg: 'rgba(220, 38, 38, 0.10)',
    textColor: '#DC2626',
    borderColor: 'rgba(220, 38, 38, 0.30)',
  },
  TL: {
    id: 'TL',
    name: 'Tigres del Licey',
    shortName: 'Licey',
    color: '#1D4ED8',
    softBg: 'rgba(29, 78, 216, 0.10)',
    textColor: '#1D4ED8',
    borderColor: 'rgba(29, 78, 216, 0.30)',
  },
  AC: {
    id: 'AC',
    name: 'Águilas Cibaeñas',
    shortName: 'Águilas',
    color: '#CA8A04',
    softBg: 'rgba(202, 138, 4, 0.12)',
    textColor: '#A16207',
    borderColor: 'rgba(202, 138, 4, 0.32)',
  },
  GC: {
    id: 'GC',
    name: 'Gigantes del Cibao',
    shortName: 'Gigantes',
    color: '#9F1239',
    softBg: 'rgba(159, 18, 57, 0.10)',
    textColor: '#9F1239',
    borderColor: 'rgba(159, 18, 57, 0.30)',
  },
  TE: {
    id: 'TE',
    name: 'Toros del Este',
    shortName: 'Toros',
    color: '#EA580C',
    softBg: 'rgba(234, 88, 12, 0.10)',
    textColor: '#C2410C',
    borderColor: 'rgba(234, 88, 12, 0.30)',
  },
};

export const ALL_TEAM_IDS: TeamId[] = ['EO', 'LE', 'TL', 'AC', 'GC', 'TE'];
export const DEFAULT_2026_2027_TEAMS: TeamId[] = ['EO', 'LE', 'TL', 'AC'];

export type PlayerPosition = 'P' | 'C' | 'INF' | 'OF';
export type PlayerStatus = 'Nativo' | 'Importado';

export interface PlayerStats {
  season?: string;
  g?: number;
  avg?: number;
  obp?: number;
  slg?: number;
  ops?: number;
  hr?: number;
  sb?: number;
  ip?: number;
  era?: number;
  so?: number;
  bb?: number;
  sv?: number;
  war?: number;
}

export interface Player {
  id: string;
  nombre: string;
  posicion: PlayerPosition;
  equipo_origen: string;
  estatus: PlayerStatus;
  stats?: PlayerStats;
  macoteoUrl?: string;
}

export type PlayerInput = Omit<Player, 'id'>;

export interface TeamSlot {
  seed: 1 | 2 | 3 | 4;
  teamId: TeamId;
  ownerClientId: string | null;
  isBot: boolean;
}

export interface Participant {
  clientId: string;
  name: string;
  connected: boolean;
  isHost: boolean;
}

export interface DraftSlot {
  overallPick: number;
  round: number;
  pickInRound: number;
  seed: 1 | 2 | 3 | 4;
  teamId: TeamId;
}

export interface DraftPick {
  overallPick: number;
  round: number;
  pickInRound: number;
  seed: 1 | 2 | 3 | 4;
  teamId: TeamId;
  player: Player | null;
  passed: boolean;
  pickedByClientId: string;
  pickedByName: string;
  forcedByHost: boolean;
  autoPicked?: boolean;
  botPicked?: boolean;
  timestamp: number;
}

export type TimerStatus = 'IDLE' | 'RUNNING' | 'PAUSED' | 'EXPIRED' | 'UNLIMITED';

export interface TimerState {
  durationSec: number | null;
  status: TimerStatus;
  endsAt: number | null;
  remainingMs: number;
}

export type RoomPhase = 'LOBBY' | 'DRAFTING' | 'COMPLETED';

export interface RoomState {
  code: string;
  phase: RoomPhase;
  hostClientId: string;
  teams: TeamSlot[];
  participants: Participant[];
  availablePlayers: Player[];
  picks: DraftPick[];
  currentPickIndex: number;
  timer: TimerState;
  autoPickOnExpire: boolean;
  serverTime: number;
  createdAt: number;
}

export interface RoomEventNotice {
  id: string;
  type: 'pick' | 'pass' | 'undo' | 'timer' | 'system';
  message: string;
  pick?: DraftPick;
  timestamp: number;
}

export type AckResponse<T = RoomState> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string };

export interface ClientToServerEvents {
  'room:create': (
    payload: { clientId: string; name: string },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:join': (
    payload: { code: string; clientId: string; name: string },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:configure_teams': (
    payload: { code: string; clientId: string; teamIds: TeamId[] },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:claim_team': (
    payload: { code: string; clientId: string; teamId: TeamId },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:release_team': (
    payload: { code: string; clientId: string; teamId: TeamId },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:assign_team': (
    payload: { code: string; clientId: string; teamId: TeamId; targetClientId: string | null },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:set_bot': (
    payload: { code: string; clientId: string; teamId: TeamId; isBot: boolean },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:set_timer': (
    payload: { code: string; clientId: string; durationSec: number | null },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:set_auto_pick': (
    payload: { code: string; clientId: string; enabled: boolean },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:set_queue': (
    payload: { code: string; clientId: string; playerIds: string[] },
    cb: (res: AckResponse<string[]>) => void,
  ) => void;
  'room:transfer_host': (
    payload: { code: string; clientId: string; targetClientId: string },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:restore_room': (
    payload: { clientId: string; name: string; backup: RoomState },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:start_draft': (
    payload: { code: string; clientId: string },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:make_pick': (
    payload: { code: string; clientId: string; playerId: string },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:pass_turn': (
    payload: { code: string; clientId: string },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:undo_pick': (
    payload: { code: string; clientId: string },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:pause_timer': (
    payload: { code: string; clientId: string },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:resume_timer': (
    payload: { code: string; clientId: string },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:reset_timer': (
    payload: { code: string; clientId: string },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:add_player': (
    payload: { code: string; clientId: string; player: PlayerInput },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:update_player': (
    payload: { code: string; clientId: string; player: Player },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:delete_player': (
    payload: { code: string; clientId: string; playerId: string },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:import_players': (
    payload: { code: string; clientId: string; players: PlayerInput[]; mode: 'append' | 'replace' },
    cb: (res: AckResponse) => void,
  ) => void;
  'room:reset_draft': (
    payload: { code: string; clientId: string },
    cb: (res: AckResponse) => void,
  ) => void;
}

export interface ServerToClientEvents {
  'room:state': (state: RoomState) => void;
  'room:event': (notice: RoomEventNotice) => void;
  'room:queue': (playerIds: string[]) => void;
}
