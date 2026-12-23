import fs from 'node:fs';
import path from 'node:path';
import { chooseAutoPickPlayer } from '../shared/bot';
import {
  TOTAL_PICKS,
  buildDraftSchedule,
  getCurrentSlot,
  validatePick,
} from '../shared/rules';
import {
  AckResponse,
  ALL_TEAM_IDS,
  DEFAULT_2026_2027_TEAMS,
  DraftPick,
  LIDOM_TEAMS,
  Player,
  PlayerInput,
  RoomState,
  TeamId,
  TeamSlot,
  TimerState,
} from '../shared/types';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas
const DEFAULT_TIMER_SEC = 90;

function loadDefaultPlayers(): Player[] {
  const candidates = [
    path.resolve(process.cwd(), 'server', 'data', 'players.json'),
    path.resolve(__dirname, 'data', 'players.json'),
    path.resolve(__dirname, '..', '..', 'server', 'data', 'players.json'),
  ];

  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Player[];
      return parsed;
    }
  }

  return [];
}

function clonePlayers(players: Player[]): Player[] {
  return players.map((p) => ({
    ...p,
    stats: p.stats ? { ...p.stats } : undefined,
  }));
}

function cloneRoom(room: RoomState, nowMs: number): RoomState {
  const remainingMs =
    room.timer.status === 'RUNNING' && room.timer.endsAt !== null
      ? Math.max(0, room.timer.endsAt - nowMs)
      : room.timer.remainingMs;

  return {
    ...room,
    teams: room.teams.map((t) => ({ ...t })),
    participants: room.participants.map((p) => ({ ...p })),
    availablePlayers: clonePlayers(room.availablePlayers),
    picks: room.picks.map((pk) => ({
      ...pk,
      player: pk.player
        ? { ...pk.player, stats: pk.player.stats ? { ...pk.player.stats } : undefined }
        : null,
    })),
    timer: {
      ...room.timer,
      remainingMs,
    },
    serverTime: nowMs,
  };
}

interface PersistedData {
  rooms: RoomState[];
  queues: Record<string, Record<string, string[]>>;
}

export interface RoomManagerOptions {
  initialPool?: Player[];
  now?: () => number;
  persistencePath?: string;
}

export class RoomManager {
  private rooms = new Map<string, RoomState>();
  private initialPoolsByRoom = new Map<string, Player[]>();
  private queuesByRoom = new Map<string, Map<string, string[]>>();
  private defaultPool: Player[];
  private now: () => number;
  private persistencePath?: string;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private playerSeq = 1;

  constructor(options: RoomManagerOptions = {}) {
    this.defaultPool = options.initialPool
      ? clonePlayers(options.initialPool)
      : loadDefaultPlayers();
    this.now = options.now ?? (() => Date.now());
    this.persistencePath = options.persistencePath;
    if (this.persistencePath) {
      this.loadFromDisk();
    }
  }

  private loadFromDisk(): void {
    if (!this.persistencePath || !fs.existsSync(this.persistencePath)) return;
    try {
      const raw = fs.readFileSync(this.persistencePath, 'utf-8');
      const data = JSON.parse(raw) as PersistedData;
      if (!data || !Array.isArray(data.rooms)) return;

      const nowMs = this.now();
      for (const room of data.rooms) {
        if (!room || !room.code || !Array.isArray(room.teams) || room.teams.length !== 4) continue;
        if (nowMs - room.createdAt > ROOM_TTL_MS) continue;

        room.participants = (room.participants ?? []).map((p) => ({
          ...p,
          connected: false,
        }));
        room.teams = room.teams.map((t) => ({
          ...t,
          isBot: Boolean(t.isBot),
        }));
        room.autoPickOnExpire = Boolean(room.autoPickOnExpire);

        if (room.phase === 'DRAFTING' && room.timer?.status === 'RUNNING') {
          const rem = room.timer.endsAt ? Math.max(0, room.timer.endsAt - nowMs) : (room.timer.durationSec ?? 90) * 1000;
          room.timer = {
            ...room.timer,
            status: 'PAUSED',
            endsAt: null,
            remainingMs: rem > 0 ? rem : (room.timer.durationSec ?? 90) * 1000,
          };
        }

        this.rooms.set(room.code, room);
        const roomQueues = new Map<string, string[]>();
        const savedQueues = data.queues?.[room.code];
        if (savedQueues && typeof savedQueues === 'object') {
          for (const [cid, q] of Object.entries(savedQueues)) {
            if (Array.isArray(q)) roomQueues.set(cid, q);
          }
        }
        this.queuesByRoom.set(room.code, roomQueues);
      }
    } catch {
      // ignore corrupted backup file on startup
    }
  }

  private schedulePersist(): void {
    if (!this.persistencePath) return;
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      this.persistNow();
    }, 250);
  }

  private persistNow(): void {
    if (!this.persistencePath) return;
    try {
      const queues: Record<string, Record<string, string[]>> = {};
      for (const [code, qMap] of this.queuesByRoom.entries()) {
        const obj: Record<string, string[]> = {};
        for (const [cid, arr] of qMap.entries()) {
          obj[cid] = arr;
        }
        queues[code] = obj;
      }

      const payload: PersistedData = {
        rooms: Array.from(this.rooms.values()),
        queues,
      };
      fs.mkdirSync(path.dirname(this.persistencePath), { recursive: true });
      fs.writeFileSync(this.persistencePath, JSON.stringify(payload), 'utf-8');
    } catch {
      // ignore disk persistence failures
    }
  }

  flushPersistence(): void {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    this.persistNow();
  }

  private generateCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < 5; i++) {
        code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `L${Date.now().toString(36).slice(-4).toUpperCase()}`;
  }

  private generatePlayerId(): string {
    return `pl-${this.now().toString(36)}-${this.playerSeq++}`;
  }

  private buildInitialTimer(durationSec: number | null): TimerState {
    if (durationSec === null) {
      return {
        durationSec: null,
        status: 'UNLIMITED',
        endsAt: null,
        remainingMs: 0,
      };
    }
    return {
      durationSec,
      status: 'IDLE',
      endsAt: null,
      remainingMs: durationSec * 1000,
    };
  }

  private startTurnTimer(room: RoomState): void {
    if (room.timer.durationSec === null) {
      room.timer = {
        durationSec: null,
        status: 'UNLIMITED',
        endsAt: null,
        remainingMs: 0,
      };
      return;
    }
    const durationMs = room.timer.durationSec * 1000;
    const nowMs = this.now();
    room.timer = {
      durationSec: room.timer.durationSec,
      status: 'RUNNING',
      endsAt: nowMs + durationMs,
      remainingMs: durationMs,
    };
  }

  private resetTurnTimerPaused(room: RoomState): void {
    if (room.timer.durationSec === null) {
      room.timer = {
        durationSec: null,
        status: 'UNLIMITED',
        endsAt: null,
        remainingMs: 0,
      };
      return;
    }
    const durationMs = room.timer.durationSec * 1000;
    room.timer = {
      durationSec: room.timer.durationSec,
      status: 'PAUSED',
      endsAt: null,
      remainingMs: durationMs,
    };
  }

  private prunePlayerFromQueues(roomCode: string, playerId: string): void {
    const qMap = this.queuesByRoom.get(roomCode);
    if (!qMap) return;
    for (const [cid, list] of qMap.entries()) {
      const next = list.filter((id) => id !== playerId);
      if (next.length !== list.length) {
        qMap.set(cid, next);
      }
    }
  }

  private requireRoom(code: string): RoomState | null {
    return this.rooms.get(code.trim().toUpperCase()) ?? null;
  }

  private requireHost(room: RoomState, clientId: string): boolean {
    return room.hostClientId === clientId;
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  getRoomSnapshot(code: string): RoomState | null {
    const room = this.requireRoom(code);
    return room ? cloneRoom(room, this.now()) : null;
  }

  getClientQueue(code: string, clientId: string): string[] {
    const room = this.requireRoom(code);
    if (!room) return [];
    const qMap = this.queuesByRoom.get(room.code);
    const list = qMap?.get(clientId) ?? [];
    const availableSet = new Set(room.availablePlayers.map((p) => p.id));
    return list.filter((id) => availableSet.has(id));
  }

  setClientQueue(code: string, clientId: string, playerIds: string[]): AckResponse<string[]> {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };

    const availableSet = new Set(room.availablePlayers.map((p) => p.id));
    const seen = new Set<string>();
    const clean: string[] = [];
    for (const id of playerIds) {
      if (availableSet.has(id) && !seen.has(id)) {
        seen.add(id);
        clean.push(id);
      }
    }

    let qMap = this.queuesByRoom.get(room.code);
    if (!qMap) {
      qMap = new Map();
      this.queuesByRoom.set(room.code, qMap);
    }
    qMap.set(clientId, clean);
    this.schedulePersist();
    return { ok: true, data: clean };
  }

  createRoom(clientId: string, rawName: string): AckResponse {
    const name = rawName.trim().slice(0, 32) || 'Comisionado';
    const code = this.generateCode();
    const nowMs = this.now();
    const pool = clonePlayers(this.defaultPool);

    const teams: TeamSlot[] = DEFAULT_2026_2027_TEAMS.map((teamId, idx) => ({
      seed: (idx + 1) as 1 | 2 | 3 | 4,
      teamId,
      ownerClientId: idx === 0 ? clientId : null,
      isBot: false,
    }));

    const room: RoomState = {
      code,
      phase: 'LOBBY',
      hostClientId: clientId,
      teams,
      participants: [
        {
          clientId,
          name,
          connected: true,
          isHost: true,
        },
      ],
      availablePlayers: pool,
      picks: [],
      currentPickIndex: 0,
      timer: this.buildInitialTimer(DEFAULT_TIMER_SEC),
      autoPickOnExpire: false,
      serverTime: nowMs,
      createdAt: nowMs,
    };

    this.rooms.set(code, room);
    this.initialPoolsByRoom.set(code, clonePlayers(pool));
    this.queuesByRoom.set(code, new Map());
    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, nowMs) };
  }

  joinRoom(rawCode: string, clientId: string, rawName: string): AckResponse {
    const code = rawCode.trim().toUpperCase();
    const room = this.requireRoom(code);
    if (!room) {
      return { ok: false, error: `No existe ninguna sala con el código "${code}".`, code: 'ROOM_NOT_FOUND' };
    }

    const name = rawName.trim().slice(0, 32);
    const existing = room.participants.find((p) => p.clientId === clientId);
    if (existing) {
      existing.connected = true;
      if (name) existing.name = name;
    } else {
      room.participants.push({
        clientId,
        name: name || `Jugador ${room.participants.length + 1}`,
        connected: true,
        isHost: room.hostClientId === clientId,
      });
    }

    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, this.now()) };
  }

  markDisconnected(clientId: string): string[] {
    const affected: string[] = [];
    for (const room of this.rooms.values()) {
      const p = room.participants.find((part) => part.clientId === clientId);
      if (p && p.connected) {
        p.connected = false;
        affected.push(room.code);
      }
    }
    return affected;
  }

  configureTeams(code: string, clientId: string, teamIds: TeamId[]): AckResponse {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!this.requireHost(room, clientId)) {
      return { ok: false, error: 'Solo el Comisionado (Host) puede configurar los equipos.' };
    }
    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Solo puedes cambiar los equipos antes de iniciar el draft.' };
    }
    if (teamIds.length !== 4) {
      return { ok: false, error: 'Debes seleccionar exactamente 4 equipos.' };
    }
    const unique = new Set(teamIds);
    if (unique.size !== 4) {
      return { ok: false, error: 'Los 4 equipos clasificados deben ser distintos.' };
    }
    for (const id of teamIds) {
      if (!ALL_TEAM_IDS.includes(id)) {
        return { ok: false, error: `Equipo inválido: ${id}` };
      }
    }

    const previousSlots = new Map<TeamId, { ownerClientId: string | null; isBot: boolean }>();
    for (const slot of room.teams) {
      previousSlots.set(slot.teamId, {
        ownerClientId: slot.ownerClientId,
        isBot: slot.isBot,
      });
    }

    room.teams = teamIds.map((teamId, idx) => {
      const prev = previousSlots.get(teamId);
      return {
        seed: (idx + 1) as 1 | 2 | 3 | 4,
        teamId,
        ownerClientId: prev?.ownerClientId ?? null,
        isBot: prev?.isBot ?? false,
      };
    });

    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, this.now()) };
  }

  claimTeam(code: string, clientId: string, teamId: TeamId): AckResponse {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };

    const participant = room.participants.find((p) => p.clientId === clientId);
    if (!participant) {
      return { ok: false, error: 'Debes unirte a la sala primero.' };
    }

    const targetSlot = room.teams.find((t) => t.teamId === teamId);
    if (!targetSlot) {
      return { ok: false, error: 'Ese equipo no está en el draft de esta sala.' };
    }

    if (targetSlot.isBot && !this.requireHost(room, clientId)) {
      return { ok: false, error: `${LIDOM_TEAMS[teamId].name} está configurado como Bot CPU.` };
    }

    if (targetSlot.ownerClientId && targetSlot.ownerClientId !== clientId && !this.requireHost(room, clientId)) {
      const owner = room.participants.find((p) => p.clientId === targetSlot.ownerClientId);
      return {
        ok: false,
        error: `${LIDOM_TEAMS[teamId].name} ya fue reclamado por ${owner?.name ?? 'otro jugador'}.`,
      };
    }

    if (!this.requireHost(room, clientId)) {
      for (const slot of room.teams) {
        if (slot.ownerClientId === clientId) {
          slot.ownerClientId = null;
        }
      }
    }

    targetSlot.ownerClientId = clientId;
    targetSlot.isBot = false;
    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, this.now()) };
  }

  releaseTeam(code: string, clientId: string, teamId: TeamId): AckResponse {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };

    const targetSlot = room.teams.find((t) => t.teamId === teamId);
    if (!targetSlot) return { ok: false, error: 'Equipo no encontrado.' };

    if (targetSlot.ownerClientId !== clientId && !this.requireHost(room, clientId)) {
      return { ok: false, error: 'No tienes permiso para liberar este equipo.' };
    }

    targetSlot.ownerClientId = null;
    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, this.now()) };
  }

  assignTeam(
    code: string,
    clientId: string,
    teamId: TeamId,
    targetClientId: string | null,
  ): AckResponse {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!this.requireHost(room, clientId)) {
      return { ok: false, error: 'Solo el Host puede asignar equipos.' };
    }

    const slot = room.teams.find((t) => t.teamId === teamId);
    if (!slot) return { ok: false, error: 'Equipo no encontrado.' };

    if (targetClientId !== null) {
      const targetExists = room.participants.some((p) => p.clientId === targetClientId);
      if (!targetExists) return { ok: false, error: 'Participante no encontrado.' };
    }

    slot.ownerClientId = targetClientId;
    slot.isBot = false;
    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, this.now()) };
  }

  setTeamBot(code: string, clientId: string, teamId: TeamId, isBot: boolean): AckResponse {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!this.requireHost(room, clientId)) {
      return { ok: false, error: 'Solo el Host puede activar o desactivar Bots CPU.' };
    }

    const slot = room.teams.find((t) => t.teamId === teamId);
    if (!slot) return { ok: false, error: 'Equipo no encontrado.' };

    slot.isBot = isBot;
    if (isBot) {
      slot.ownerClientId = null;
    }
    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, this.now()) };
  }

  setTimerDuration(code: string, clientId: string, durationSec: number | null): AckResponse {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!this.requireHost(room, clientId)) {
      return { ok: false, error: 'Solo el Host puede configurar el reloj.' };
    }
    if (durationSec !== null && (!Number.isInteger(durationSec) || durationSec < 15 || durationSec > 600)) {
      return { ok: false, error: 'El tiempo debe estar entre 15 y 600 segundos, o sin límite.' };
    }

    room.timer.durationSec = durationSec;
    if (room.phase === 'LOBBY') {
      room.timer = this.buildInitialTimer(durationSec);
    } else if (room.phase === 'DRAFTING') {
      this.startTurnTimer(room);
    }

    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, this.now()) };
  }

  setAutoPickOnExpire(code: string, clientId: string, enabled: boolean): AckResponse {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!this.requireHost(room, clientId)) {
      return { ok: false, error: 'Solo el Host puede configurar el Auto-Pick.' };
    }

    room.autoPickOnExpire = Boolean(enabled);
    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, this.now()) };
  }

  transferHost(code: string, clientId: string, targetClientId: string): AckResponse {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!this.requireHost(room, clientId)) {
      return { ok: false, error: 'Solo el Host actual puede transferir el control.' };
    }

    const target = room.participants.find((p) => p.clientId === targetClientId);
    if (!target) {
      return { ok: false, error: 'Participante no encontrado.' };
    }

    room.hostClientId = targetClientId;
    for (const p of room.participants) {
      p.isHost = p.clientId === targetClientId;
    }

    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, this.now()) };
  }

  restoreRoom(clientId: string, rawName: string, backup: RoomState): AckResponse {
    if (
      !backup ||
      !Array.isArray(backup.teams) ||
      backup.teams.length !== 4 ||
      !Array.isArray(backup.availablePlayers) ||
      !Array.isArray(backup.picks)
    ) {
      return { ok: false, error: 'El archivo de respaldo no tiene un formato válido.' };
    }

    try {
      buildDraftSchedule(backup.teams);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Equipos inválidos en respaldo.' };
    }

    const nowMs = this.now();
    const rawCode = typeof backup.code === 'string' ? backup.code.trim().toUpperCase() : '';
    const codeValid = /^[A-Z0-9]{4,6}$/.test(rawCode) && !this.rooms.has(rawCode);
    const code = codeValid ? rawCode : this.generateCode();

    const name = rawName.trim().slice(0, 32) || 'Comisionado';
    const oldHostId = backup.hostClientId;

    const teams: TeamSlot[] = backup.teams.map((t) => ({
      seed: t.seed,
      teamId: t.teamId,
      isBot: Boolean(t.isBot),
      ownerClientId: t.isBot
        ? null
        : t.ownerClientId === oldHostId
          ? clientId
          : t.ownerClientId ?? null,
    }));

    const participants = [
      {
        clientId,
        name,
        connected: true,
        isHost: true,
      },
    ];

    let timer: TimerState = this.buildInitialTimer(backup.timer?.durationSec ?? DEFAULT_TIMER_SEC);
    if (backup.phase === 'DRAFTING') {
      if (timer.durationSec === null) {
        timer = { durationSec: null, status: 'UNLIMITED', endsAt: null, remainingMs: 0 };
      } else {
        timer = {
          durationSec: timer.durationSec,
          status: 'PAUSED',
          endsAt: null,
          remainingMs: timer.durationSec * 1000,
        };
      }
    } else if (backup.phase === 'COMPLETED') {
      timer = { durationSec: timer.durationSec, status: 'IDLE', endsAt: null, remainingMs: 0 };
    }

    const restored: RoomState = {
      code,
      phase: backup.phase === 'DRAFTING' || backup.phase === 'COMPLETED' ? backup.phase : 'LOBBY',
      hostClientId: clientId,
      teams,
      participants,
      availablePlayers: clonePlayers(backup.availablePlayers),
      picks: backup.picks.map((pk) => ({
        ...pk,
        player: pk.player
          ? { ...pk.player, stats: pk.player.stats ? { ...pk.player.stats } : undefined }
          : null,
      })),
      currentPickIndex: Math.min(TOTAL_PICKS, Math.max(0, backup.picks.length)),
      timer,
      autoPickOnExpire: Boolean(backup.autoPickOnExpire),
      serverTime: nowMs,
      createdAt: nowMs,
    };

    this.rooms.set(code, restored);
    this.initialPoolsByRoom.set(code, clonePlayers(restored.availablePlayers));
    this.queuesByRoom.set(code, new Map());
    this.schedulePersist();
    return { ok: true, data: cloneRoom(restored, nowMs) };
  }

  startDraft(code: string, clientId: string): AckResponse {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!this.requireHost(room, clientId)) {
      return { ok: false, error: 'Solo el Host puede iniciar el draft.' };
    }
    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'El draft ya fue iniciado.' };
    }

    try {
      buildDraftSchedule(room.teams);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Configuración de equipos inválida.' };
    }

    if (room.availablePlayers.length === 0) {
      return { ok: false, error: 'Agrega al menos un jugador disponible antes de iniciar.' };
    }

    this.initialPoolsByRoom.set(room.code, clonePlayers(room.availablePlayers));
    room.phase = 'DRAFTING';
    room.picks = [];
    room.currentPickIndex = 0;
    this.startTurnTimer(room);

    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, this.now()) };
  }

  makePick(
    code: string,
    clientId: string,
    playerId: string,
  ): AckResponse<{ state: RoomState; pick: DraftPick }> {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };

    const currentSlot = getCurrentSlot(room);
    if (!currentSlot) {
      return { ok: false, error: 'El draft no está en curso.' };
    }

    const teamSlot = room.teams.find((t) => t.teamId === currentSlot.teamId);
    const isHost = this.requireHost(room, clientId);
    const isOwner = teamSlot?.ownerClientId === clientId;

    if (!isOwner && !isHost) {
      return {
        ok: false,
        error: `Es el turno de ${LIDOM_TEAMS[currentSlot.teamId].name}.`,
        code: 'NOT_YOUR_TURN',
      };
    }

    const playerIndex = room.availablePlayers.findIndex((p) => p.id === playerId);
    if (playerIndex === -1) {
      return {
        ok: false,
        error: 'Este jugador ya no está disponible.',
        code: 'PLAYER_UNAVAILABLE',
      };
    }

    const player = room.availablePlayers[playerIndex];
    const validation = validatePick(room, currentSlot.teamId, player);
    if (!validation.ok) {
      return { ok: false, error: validation.message, code: validation.code };
    }

    const actor = room.participants.find((p) => p.clientId === clientId);
    const nowMs = this.now();

    room.availablePlayers.splice(playerIndex, 1);
    this.prunePlayerFromQueues(room.code, player.id);

    const pick: DraftPick = {
      overallPick: currentSlot.overallPick,
      round: currentSlot.round,
      pickInRound: currentSlot.pickInRound,
      seed: currentSlot.seed,
      teamId: currentSlot.teamId,
      player: { ...player, stats: player.stats ? { ...player.stats } : undefined },
      passed: false,
      pickedByClientId: clientId,
      pickedByName: actor?.name ?? 'Comisionado',
      forcedByHost: isHost && !isOwner,
      timestamp: nowMs,
    };

    room.picks.push(pick);
    room.currentPickIndex++;

    if (room.currentPickIndex >= TOTAL_PICKS) {
      room.phase = 'COMPLETED';
      room.timer = {
        durationSec: room.timer.durationSec,
        status: 'IDLE',
        endsAt: null,
        remainingMs: 0,
      };
    } else {
      this.startTurnTimer(room);
    }

    this.schedulePersist();
    return {
      ok: true,
      data: {
        state: cloneRoom(room, nowMs),
        pick,
      },
    };
  }

  performAutoPick(
    code: string,
    source: 'bot' | 'timeout',
  ): AckResponse<{ state: RoomState; pick: DraftPick }> {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };

    const currentSlot = getCurrentSlot(room);
    if (!currentSlot) {
      return { ok: false, error: 'El draft no está activo.' };
    }

    const teamSlot = room.teams.find((t) => t.teamId === currentSlot.teamId);
    const queueIds =
      source === 'timeout' && teamSlot?.ownerClientId
        ? this.getClientQueue(room.code, teamSlot.ownerClientId)
        : [];

    const chosen = chooseAutoPickPlayer(room, currentSlot.teamId, queueIds);
    const nowMs = this.now();

    let pick: DraftPick;
    if (!chosen) {
      pick = {
        overallPick: currentSlot.overallPick,
        round: currentSlot.round,
        pickInRound: currentSlot.pickInRound,
        seed: currentSlot.seed,
        teamId: currentSlot.teamId,
        player: null,
        passed: true,
        pickedByClientId: source === 'bot' ? 'bot' : 'auto',
        pickedByName: source === 'bot' ? 'Bot CPU' : 'Auto-Pick',
        forcedByHost: false,
        autoPicked: source === 'timeout',
        botPicked: source === 'bot',
        timestamp: nowMs,
      };
    } else {
      const idx = room.availablePlayers.findIndex((p) => p.id === chosen.id);
      if (idx !== -1) room.availablePlayers.splice(idx, 1);
      this.prunePlayerFromQueues(room.code, chosen.id);

      pick = {
        overallPick: currentSlot.overallPick,
        round: currentSlot.round,
        pickInRound: currentSlot.pickInRound,
        seed: currentSlot.seed,
        teamId: currentSlot.teamId,
        player: { ...chosen, stats: chosen.stats ? { ...chosen.stats } : undefined },
        passed: false,
        pickedByClientId: source === 'bot' ? 'bot' : 'auto',
        pickedByName: source === 'bot' ? 'Bot CPU' : 'Auto-Pick',
        forcedByHost: false,
        autoPicked: source === 'timeout',
        botPicked: source === 'bot',
        timestamp: nowMs,
      };
    }

    room.picks.push(pick);
    room.currentPickIndex++;

    if (room.currentPickIndex >= TOTAL_PICKS) {
      room.phase = 'COMPLETED';
      room.timer = {
        durationSec: room.timer.durationSec,
        status: 'IDLE',
        endsAt: null,
        remainingMs: 0,
      };
    } else {
      this.startTurnTimer(room);
    }

    this.schedulePersist();
    return {
      ok: true,
      data: {
        state: cloneRoom(room, nowMs),
        pick,
      },
    };
  }

  passTurn(code: string, clientId: string): AckResponse<{ state: RoomState; pick: DraftPick }> {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!this.requireHost(room, clientId)) {
      return { ok: false, error: 'Solo el Host puede pasar el turno.' };
    }

    const currentSlot = getCurrentSlot(room);
    if (!currentSlot) {
      return { ok: false, error: 'El draft no está activo.' };
    }

    const actor = room.participants.find((p) => p.clientId === clientId);
    const nowMs = this.now();
    const pick: DraftPick = {
      overallPick: currentSlot.overallPick,
      round: currentSlot.round,
      pickInRound: currentSlot.pickInRound,
      seed: currentSlot.seed,
      teamId: currentSlot.teamId,
      player: null,
      passed: true,
      pickedByClientId: clientId,
      pickedByName: actor?.name ?? 'Comisionado',
      forcedByHost: true,
      timestamp: nowMs,
    };

    room.picks.push(pick);
    room.currentPickIndex++;

    if (room.currentPickIndex >= TOTAL_PICKS) {
      room.phase = 'COMPLETED';
      room.timer = {
        durationSec: room.timer.durationSec,
        status: 'IDLE',
        endsAt: null,
        remainingMs: 0,
      };
    } else {
      this.startTurnTimer(room);
    }

    this.schedulePersist();
    return {
      ok: true,
      data: {
        state: cloneRoom(room, nowMs),
        pick,
      },
    };
  }

  undoLastPick(code: string, clientId: string): AckResponse<{ state: RoomState; undonePick: DraftPick }> {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!this.requireHost(room, clientId)) {
      return { ok: false, error: 'Solo el Host puede deshacer selecciones.' };
    }
    if (room.picks.length === 0) {
      return { ok: false, error: 'No hay selecciones para deshacer.' };
    }

    const undonePick = room.picks.pop()!;
    if (undonePick.player) {
      room.availablePlayers.unshift({
        ...undonePick.player,
        stats: undonePick.player.stats ? { ...undonePick.player.stats } : undefined,
      });
    }
    room.phase = 'DRAFTING';
    room.currentPickIndex = Math.max(0, room.currentPickIndex - 1);
    this.resetTurnTimerPaused(room);

    this.schedulePersist();
    return {
      ok: true,
      data: {
        state: cloneRoom(room, this.now()),
        undonePick,
      },
    };
  }

  pauseTimer(code: string, clientId: string): AckResponse {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!this.requireHost(room, clientId)) {
      return { ok: false, error: 'Solo el Host puede pausar el reloj.' };
    }
    if (room.phase !== 'DRAFTING') {
      return { ok: false, error: 'El draft no está activo.' };
    }
    if (room.timer.status !== 'RUNNING' || room.timer.endsAt === null) {
      return { ok: true, data: cloneRoom(room, this.now()) };
    }

    const nowMs = this.now();
    room.timer = {
      ...room.timer,
      status: 'PAUSED',
      remainingMs: Math.max(0, room.timer.endsAt - nowMs),
      endsAt: null,
    };

    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, nowMs) };
  }

  resumeTimer(code: string, clientId: string): AckResponse {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!this.requireHost(room, clientId)) {
      return { ok: false, error: 'Solo el Host puede reanudar el reloj.' };
    }
    if (room.phase !== 'DRAFTING') {
      return { ok: false, error: 'El draft no está activo.' };
    }
    if (room.timer.durationSec === null) {
      return { ok: true, data: cloneRoom(room, this.now()) };
    }
    if (room.timer.status !== 'PAUSED') {
      return { ok: true, data: cloneRoom(room, this.now()) };
    }

    const nowMs = this.now();
    const remaining = room.timer.remainingMs > 0 ? room.timer.remainingMs : room.timer.durationSec * 1000;
    room.timer = {
      ...room.timer,
      status: 'RUNNING',
      endsAt: nowMs + remaining,
      remainingMs: remaining,
    };

    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, nowMs) };
  }

  resetTimer(code: string, clientId: string): AckResponse {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!this.requireHost(room, clientId)) {
      return { ok: false, error: 'Solo el Host puede reiniciar el reloj.' };
    }
    if (room.phase !== 'DRAFTING') {
      return { ok: false, error: 'El draft no está activo.' };
    }

    this.startTurnTimer(room);
    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, this.now()) };
  }

  addPlayer(code: string, clientId: string, input: PlayerInput): AckResponse {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!this.requireHost(room, clientId)) {
      return { ok: false, error: 'Solo el Host puede agregar jugadores.' };
    }

    const nombre = input.nombre.trim();
    if (!nombre) return { ok: false, error: 'El nombre del jugador es obligatorio.' };

    const player: Player = {
      id: this.generatePlayerId(),
      nombre,
      posicion: input.posicion,
      equipo_origen: input.equipo_origen.trim() || 'Por definir',
      estatus: input.estatus,
      stats: input.stats ? { ...input.stats } : undefined,
    };

    room.availablePlayers.unshift(player);
    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, this.now()) };
  }

  updatePlayer(code: string, clientId: string, updated: Player): AckResponse {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!this.requireHost(room, clientId)) {
      return { ok: false, error: 'Solo el Host puede editar jugadores.' };
    }

    const idx = room.availablePlayers.findIndex((p) => p.id === updated.id);
    if (idx === -1) return { ok: false, error: 'Jugador no encontrado en disponibles.' };

    const prev = room.availablePlayers[idx];
    room.availablePlayers[idx] = {
      ...updated,
      nombre: updated.nombre.trim() || prev.nombre,
      equipo_origen: updated.equipo_origen.trim() || 'Por definir',
      stats: updated.stats ?? prev.stats,
      macoteoUrl: updated.macoteoUrl ?? prev.macoteoUrl,
    };

    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, this.now()) };
  }

  deletePlayer(code: string, clientId: string, playerId: string): AckResponse {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!this.requireHost(room, clientId)) {
      return { ok: false, error: 'Solo el Host puede eliminar jugadores.' };
    }

    const idx = room.availablePlayers.findIndex((p) => p.id === playerId);
    if (idx === -1) return { ok: false, error: 'Jugador no encontrado en disponibles.' };

    room.availablePlayers.splice(idx, 1);
    this.prunePlayerFromQueues(room.code, playerId);
    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, this.now()) };
  }

  importPlayers(
    code: string,
    clientId: string,
    playersInput: PlayerInput[],
    mode: 'append' | 'replace',
  ): AckResponse {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!this.requireHost(room, clientId)) {
      return { ok: false, error: 'Solo el Host puede importar jugadores.' };
    }
    if (playersInput.length === 0) {
      return { ok: false, error: 'No se encontraron jugadores válidos para importar.' };
    }

    const draftedNames = new Set(
      room.picks
        .filter((pk) => pk.player !== null)
        .map((pk) => pk.player!.nombre.toLowerCase()),
    );

    const normalized: Player[] = playersInput
      .filter((p) => p.nombre.trim().length > 0)
      .filter((p) => !draftedNames.has(p.nombre.trim().toLowerCase()))
      .map((p) => ({
        id: this.generatePlayerId(),
        nombre: p.nombre.trim(),
        posicion: p.posicion,
        equipo_origen: p.equipo_origen.trim() || 'Por definir',
        estatus: p.estatus,
        stats: p.stats ? { ...p.stats } : undefined,
      }));

    if (mode === 'replace') {
      room.availablePlayers = normalized;
      if (room.phase === 'LOBBY') {
        this.initialPoolsByRoom.set(room.code, clonePlayers(normalized));
      }
    } else {
      const existingNames = new Set(room.availablePlayers.map((p) => p.nombre.toLowerCase()));
      const uniqueNew = normalized.filter((p) => !existingNames.has(p.nombre.toLowerCase()));
      room.availablePlayers = [...uniqueNew, ...room.availablePlayers];
    }

    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, this.now()) };
  }

  resetDraft(code: string, clientId: string): AckResponse {
    const room = this.requireRoom(code);
    if (!room) return { ok: false, error: 'Sala no encontrada.' };
    if (!this.requireHost(room, clientId)) {
      return { ok: false, error: 'Solo el Host puede reiniciar el draft.' };
    }

    const draftedPlayers = room.picks
      .map((pk) => pk.player)
      .filter((p): p is Player => p !== null);

    const existingIds = new Set(room.availablePlayers.map((p) => p.id));
    const restored = [
      ...draftedPlayers.filter((p) => !existingIds.has(p.id)),
      ...room.availablePlayers,
    ];

    room.phase = 'LOBBY';
    room.picks = [];
    room.currentPickIndex = 0;
    room.availablePlayers = restored;
    room.timer = this.buildInitialTimer(room.timer.durationSec);

    this.schedulePersist();
    return { ok: true, data: cloneRoom(room, this.now()) };
  }

  tickTimers(): Array<{ code: string; teamId: TeamId; autoPick?: DraftPick }> {
    const nowMs = this.now();
    const expired: Array<{ code: string; teamId: TeamId; autoPick?: DraftPick }> = [];

    for (const room of this.rooms.values()) {
      if (
        room.phase === 'DRAFTING' &&
        room.timer.status === 'RUNNING' &&
        room.timer.endsAt !== null &&
        room.timer.endsAt <= nowMs
      ) {
        const slot = getCurrentSlot(room);
        if (!slot) continue;

        if (room.autoPickOnExpire) {
          const autoRes = this.performAutoPick(room.code, 'timeout');
          if (autoRes.ok) {
            expired.push({
              code: room.code,
              teamId: slot.teamId,
              autoPick: autoRes.data.pick,
            });
          }
        } else {
          room.timer.status = 'EXPIRED';
          room.timer.endsAt = null;
          room.timer.remainingMs = 0;
          expired.push({ code: room.code, teamId: slot.teamId });
        }
      }
    }

    if (expired.length > 0) {
      this.schedulePersist();
    }
    return expired;
  }

  cleanupStaleRooms(): number {
    const nowMs = this.now();
    let removed = 0;
    for (const [code, room] of this.rooms.entries()) {
      const anyConnected = room.participants.some((p) => p.connected);
      if (!anyConnected && nowMs - room.createdAt > ROOM_TTL_MS) {
        this.rooms.delete(code);
        this.initialPoolsByRoom.delete(code);
        this.queuesByRoom.delete(code);
        removed++;
      }
    }
    if (removed > 0) {
      this.schedulePersist();
    }
    return removed;
  }
}
