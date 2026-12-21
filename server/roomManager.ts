import fs from 'node:fs';
import path from 'node:path';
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
  return players.map((p) => ({ ...p }));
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
    availablePlayers: room.availablePlayers.map((p) => ({ ...p })),
    picks: room.picks.map((pk) => ({
      ...pk,
      player: pk.player ? { ...pk.player } : null,
    })),
    timer: {
      ...room.timer,
      remainingMs,
    },
    serverTime: nowMs,
  };
}

export interface RoomManagerOptions {
  initialPool?: Player[];
  now?: () => number;
}

export class RoomManager {
  private rooms = new Map<string, RoomState>();
  private initialPoolsByRoom = new Map<string, Player[]>();
  private defaultPool: Player[];
  private now: () => number;
  private playerSeq = 1;

  constructor(options: RoomManagerOptions = {}) {
    this.defaultPool = options.initialPool
      ? clonePlayers(options.initialPool)
      : loadDefaultPlayers();
    this.now = options.now ?? (() => Date.now());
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
    const id = `pl-${this.now().toString(36)}-${this.playerSeq++}`;
    return id;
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

  createRoom(clientId: string, rawName: string): AckResponse {
    const name = rawName.trim().slice(0, 32) || 'Comisionado';
    const code = this.generateCode();
    const nowMs = this.now();
    const pool = clonePlayers(this.defaultPool);

    const teams: TeamSlot[] = DEFAULT_2026_2027_TEAMS.map((teamId, idx) => ({
      seed: (idx + 1) as 1 | 2 | 3 | 4,
      teamId,
      ownerClientId: idx === 0 ? clientId : null,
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
      serverTime: nowMs,
      createdAt: nowMs,
    };

    this.rooms.set(code, room);
    this.initialPoolsByRoom.set(code, clonePlayers(pool));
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

    const previousOwners = new Map<TeamId, string | null>();
    for (const slot of room.teams) {
      previousOwners.set(slot.teamId, slot.ownerClientId);
    }

    room.teams = teamIds.map((teamId, idx) => ({
      seed: (idx + 1) as 1 | 2 | 3 | 4,
      teamId,
      ownerClientId: previousOwners.get(teamId) ?? null,
    }));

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

    if (targetSlot.ownerClientId && targetSlot.ownerClientId !== clientId && !this.requireHost(room, clientId)) {
      const owner = room.participants.find((p) => p.clientId === targetSlot.ownerClientId);
      return {
        ok: false,
        error: `${LIDOM_TEAMS[teamId].name} ya fue reclamado por ${owner?.name ?? 'otro jugador'}.`,
      };
    }

    // Non-host users control 1 team at a time; Host can control multiple teams.
    if (!this.requireHost(room, clientId)) {
      for (const slot of room.teams) {
        if (slot.ownerClientId === clientId) {
          slot.ownerClientId = null;
        }
      }
    }

    targetSlot.ownerClientId = clientId;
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

    return { ok: true, data: cloneRoom(room, this.now()) };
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
    const pick: DraftPick = {
      overallPick: currentSlot.overallPick,
      round: currentSlot.round,
      pickInRound: currentSlot.pickInRound,
      seed: currentSlot.seed,
      teamId: currentSlot.teamId,
      player: { ...player },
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
      room.availablePlayers.unshift({ ...undonePick.player });
    }
    room.phase = 'DRAFTING';
    room.currentPickIndex = Math.max(0, room.currentPickIndex - 1);
    this.resetTurnTimerPaused(room);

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
    };

    room.availablePlayers.unshift(player);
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

    room.availablePlayers[idx] = {
      ...updated,
      nombre: updated.nombre.trim() || room.availablePlayers[idx].nombre,
      equipo_origen: updated.equipo_origen.trim() || 'Por definir',
    };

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

    return { ok: true, data: cloneRoom(room, this.now()) };
  }

  tickTimers(): Array<{ code: string; teamId: TeamId }> {
    const nowMs = this.now();
    const expired: Array<{ code: string; teamId: TeamId }> = [];

    for (const room of this.rooms.values()) {
      if (
        room.phase === 'DRAFTING' &&
        room.timer.status === 'RUNNING' &&
        room.timer.endsAt !== null &&
        room.timer.endsAt <= nowMs
      ) {
        room.timer.status = 'EXPIRED';
        room.timer.endsAt = null;
        room.timer.remainingMs = 0;
        const slot = getCurrentSlot(room);
        if (slot) {
          expired.push({ code: room.code, teamId: slot.teamId });
        }
      }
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
        removed++;
      }
    }
    return removed;
  }
}
