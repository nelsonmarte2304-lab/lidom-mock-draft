import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { Server } from 'socket.io';
import { getCurrentSlot } from '../shared/rules';
import {
  ClientToServerEvents,
  DraftPick,
  LIDOM_TEAMS,
  Player,
  RoomEventNotice,
  ServerToClientEvents,
} from '../shared/types';
import { RoomManager } from './roomManager';

export interface AppServerOptions {
  initialPool?: Player[];
  botDelayMs?: number;
  persistencePath?: string;
}

function makeNotice(
  type: RoomEventNotice['type'],
  message: string,
  pick?: DraftPick,
): RoomEventNotice {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    message,
    pick,
    timestamp: Date.now(),
  };
}

export function createAppServer(options: AppServerOptions = {}) {
  const app = express();
  const httpServer = http.createServer(app);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: { origin: '*' },
  });

  const botDelayMs = options.botDelayMs ?? 1600;
  const roomManager = new RoomManager({
    initialPool: options.initialPool,
    persistencePath: options.persistencePath,
  });
  const socketToClientId = new Map<string, string>();
  const botTimers = new Map<string, ReturnType<typeof setTimeout>>();

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      rooms: roomManager.getRoomCount(),
      time: Date.now(),
    });
  });

  const emitRoomState = (code: string) => {
    const snapshot = roomManager.getRoomSnapshot(code);
    if (snapshot) {
      io.to(snapshot.code).emit('room:state', snapshot);
    }
  };

  const clearBotTimer = (code: string) => {
    const existing = botTimers.get(code);
    if (existing) {
      clearTimeout(existing);
      botTimers.delete(code);
    }
  };

  const scheduleBotIfNeeded = (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    clearBotTimer(code);

    const snapshot = roomManager.getRoomSnapshot(code);
    if (!snapshot || snapshot.phase !== 'DRAFTING' || snapshot.timer.status === 'PAUSED') {
      return;
    }

    const slot = getCurrentSlot(snapshot);
    if (!slot) return;

    const teamSlot = snapshot.teams.find((t) => t.teamId === slot.teamId);
    if (!teamSlot?.isBot) return;

    const timer = setTimeout(() => {
      botTimers.delete(code);
      const res = roomManager.performAutoPick(code, 'bot');
      if (!res.ok) return;

      const { state, pick } = res.data;
      emitRoomState(state.code);

      const teamName = LIDOM_TEAMS[pick.teamId].shortName;
      if (pick.passed || !pick.player) {
        io.to(state.code).emit(
          'room:event',
          makeNotice('pass', `Pick #${pick.overallPick}: ${teamName} (Bot) pasa su turno`, pick),
        );
      } else {
        io.to(state.code).emit(
          'room:event',
          makeNotice(
            'pick',
            `Pick #${pick.overallPick}: ${teamName} (Bot) selecciona a ${pick.player.nombre}`,
            pick,
          ),
        );
      }

      scheduleBotIfNeeded(state.code);
    }, botDelayMs);

    botTimers.set(code, timer);
  };

  io.on('connection', (socket) => {
    socket.on('room:create', (payload, cb) => {
      socketToClientId.set(socket.id, payload.clientId);
      const res = roomManager.createRoom(payload.clientId, payload.name);
      if (res.ok) {
        socket.join(res.data.code);
        socket.emit('room:queue', roomManager.getClientQueue(res.data.code, payload.clientId));
      }
      cb(res);
    });

    socket.on('room:join', (payload, cb) => {
      socketToClientId.set(socket.id, payload.clientId);
      const res = roomManager.joinRoom(payload.code, payload.clientId, payload.name);
      if (res.ok) {
        socket.join(res.data.code);
        emitRoomState(res.data.code);
        socket.emit('room:queue', roomManager.getClientQueue(res.data.code, payload.clientId));
      }
      cb(res);
    });

    socket.on('room:configure_teams', (payload, cb) => {
      const res = roomManager.configureTeams(payload.code, payload.clientId, payload.teamIds);
      if (res.ok) emitRoomState(res.data.code);
      cb(res);
    });

    socket.on('room:claim_team', (payload, cb) => {
      const res = roomManager.claimTeam(payload.code, payload.clientId, payload.teamId);
      if (res.ok) emitRoomState(res.data.code);
      cb(res);
    });

    socket.on('room:release_team', (payload, cb) => {
      const res = roomManager.releaseTeam(payload.code, payload.clientId, payload.teamId);
      if (res.ok) emitRoomState(res.data.code);
      cb(res);
    });

    socket.on('room:assign_team', (payload, cb) => {
      const res = roomManager.assignTeam(
        payload.code,
        payload.clientId,
        payload.teamId,
        payload.targetClientId,
      );
      if (res.ok) {
        emitRoomState(res.data.code);
        scheduleBotIfNeeded(res.data.code);
      }
      cb(res);
    });

    socket.on('room:set_bot', (payload, cb) => {
      const res = roomManager.setTeamBot(
        payload.code,
        payload.clientId,
        payload.teamId,
        payload.isBot,
      );
      if (res.ok) {
        emitRoomState(res.data.code);
        scheduleBotIfNeeded(res.data.code);
      }
      cb(res);
    });

    socket.on('room:set_timer', (payload, cb) => {
      const res = roomManager.setTimerDuration(payload.code, payload.clientId, payload.durationSec);
      if (res.ok) emitRoomState(res.data.code);
      cb(res);
    });

    socket.on('room:set_auto_pick', (payload, cb) => {
      const res = roomManager.setAutoPickOnExpire(payload.code, payload.clientId, payload.enabled);
      if (res.ok) emitRoomState(res.data.code);
      cb(res);
    });

    socket.on('room:set_queue', (payload, cb) => {
      const res = roomManager.setClientQueue(payload.code, payload.clientId, payload.playerIds);
      if (res.ok) {
        socket.emit('room:queue', res.data);
      }
      cb(res);
    });

    socket.on('room:transfer_host', (payload, cb) => {
      const res = roomManager.transferHost(payload.code, payload.clientId, payload.targetClientId);
      if (res.ok) {
        emitRoomState(res.data.code);
        const newHost = res.data.participants.find((p) => p.isHost);
        io.to(res.data.code).emit(
          'room:event',
          makeNotice('system', `${newHost?.name ?? 'Un participante'} es ahora el Comisionado (Host).`),
        );
      }
      cb(res);
    });

    socket.on('room:restore_room', (payload, cb) => {
      socketToClientId.set(socket.id, payload.clientId);
      const res = roomManager.restoreRoom(payload.clientId, payload.name, payload.backup);
      if (res.ok) {
        socket.join(res.data.code);
        emitRoomState(res.data.code);
        socket.emit('room:queue', roomManager.getClientQueue(res.data.code, payload.clientId));
      }
      cb(res);
    });

    socket.on('room:start_draft', (payload, cb) => {
      const res = roomManager.startDraft(payload.code, payload.clientId);
      if (res.ok) {
        emitRoomState(res.data.code);
        io.to(res.data.code).emit(
          'room:event',
          makeNotice('system', '¡Draft de Reingreso LIDOM iniciado!'),
        );
        scheduleBotIfNeeded(res.data.code);
      }
      cb(res);
    });

    socket.on('room:make_pick', (payload, cb) => {
      const res = roomManager.makePick(payload.code, payload.clientId, payload.playerId);
      if (!res.ok) {
        cb(res);
        return;
      }
      const { state, pick } = res.data;
      emitRoomState(state.code);
      const teamName = LIDOM_TEAMS[pick.teamId].shortName;
      const playerName = pick.player?.nombre ?? 'Jugador';
      io.to(state.code).emit(
        'room:event',
        makeNotice('pick', `Pick #${pick.overallPick}: ${teamName} selecciona a ${playerName}`, pick),
      );
      scheduleBotIfNeeded(state.code);
      cb({ ok: true, data: state });
    });

    socket.on('room:pass_turn', (payload, cb) => {
      const res = roomManager.passTurn(payload.code, payload.clientId);
      if (!res.ok) {
        cb(res);
        return;
      }
      const { state, pick } = res.data;
      emitRoomState(state.code);
      io.to(state.code).emit(
        'room:event',
        makeNotice('pass', `Pick #${pick.overallPick}: ${LIDOM_TEAMS[pick.teamId].shortName} pasa su turno`, pick),
      );
      scheduleBotIfNeeded(state.code);
      cb({ ok: true, data: state });
    });

    socket.on('room:undo_pick', (payload, cb) => {
      const res = roomManager.undoLastPick(payload.code, payload.clientId);
      if (!res.ok) {
        cb(res);
        return;
      }
      const { state, undonePick } = res.data;
      clearBotTimer(state.code);
      emitRoomState(state.code);
      io.to(state.code).emit(
        'room:event',
        makeNotice('undo', `Se deshizo el Pick #${undonePick.overallPick} (${LIDOM_TEAMS[undonePick.teamId].shortName})`),
      );
      cb({ ok: true, data: state });
    });

    socket.on('room:pause_timer', (payload, cb) => {
      const res = roomManager.pauseTimer(payload.code, payload.clientId);
      if (res.ok) {
        clearBotTimer(res.data.code);
        emitRoomState(res.data.code);
      }
      cb(res);
    });

    socket.on('room:resume_timer', (payload, cb) => {
      const res = roomManager.resumeTimer(payload.code, payload.clientId);
      if (res.ok) {
        emitRoomState(res.data.code);
        scheduleBotIfNeeded(res.data.code);
      }
      cb(res);
    });

    socket.on('room:reset_timer', (payload, cb) => {
      const res = roomManager.resetTimer(payload.code, payload.clientId);
      if (res.ok) emitRoomState(res.data.code);
      cb(res);
    });

    socket.on('room:add_player', (payload, cb) => {
      const res = roomManager.addPlayer(payload.code, payload.clientId, payload.player);
      if (res.ok) emitRoomState(res.data.code);
      cb(res);
    });

    socket.on('room:update_player', (payload, cb) => {
      const res = roomManager.updatePlayer(payload.code, payload.clientId, payload.player);
      if (res.ok) emitRoomState(res.data.code);
      cb(res);
    });

    socket.on('room:delete_player', (payload, cb) => {
      const res = roomManager.deletePlayer(payload.code, payload.clientId, payload.playerId);
      if (res.ok) emitRoomState(res.data.code);
      cb(res);
    });

    socket.on('room:import_players', (payload, cb) => {
      const res = roomManager.importPlayers(
        payload.code,
        payload.clientId,
        payload.players,
        payload.mode,
      );
      if (res.ok) {
        emitRoomState(res.data.code);
        io.to(res.data.code).emit(
          'room:event',
          makeNotice('system', `Lista de jugadores actualizada (${res.data.availablePlayers.length} disponibles).`),
        );
      }
      cb(res);
    });

    socket.on('room:reset_draft', (payload, cb) => {
      const res = roomManager.resetDraft(payload.code, payload.clientId);
      if (res.ok) {
        clearBotTimer(res.data.code);
        emitRoomState(res.data.code);
        io.to(res.data.code).emit(
          'room:event',
          makeNotice('system', 'El Comisionado reinició el draft al lobby.'),
        );
      }
      cb(res);
    });

    socket.on('disconnect', () => {
      const clientId = socketToClientId.get(socket.id);
      socketToClientId.delete(socket.id);
      if (!clientId) return;
      const affected = roomManager.markDisconnected(clientId);
      for (const code of affected) {
        emitRoomState(code);
      }
    });
  });

  const timerInterval = setInterval(() => {
    const expired = roomManager.tickTimers();
    for (const item of expired) {
      emitRoomState(item.code);
      if (item.autoPick) {
        const teamName = LIDOM_TEAMS[item.teamId].shortName;
        const pName = item.autoPick.player?.nombre ?? 'Turno pasado';
        io.to(item.code).emit(
          'room:event',
          makeNotice(
            item.autoPick.passed ? 'pass' : 'pick',
            `Auto-Pick #${item.autoPick.overallPick} (${teamName}): ${pName}`,
            item.autoPick,
          ),
        );
        scheduleBotIfNeeded(item.code);
      } else {
        io.to(item.code).emit(
          'room:event',
          makeNotice('timer', `¡Tiempo agotado para ${LIDOM_TEAMS[item.teamId].name}!`),
        );
      }
    }
  }, 500);

  const cleanupInterval = setInterval(() => {
    roomManager.cleanupStaleRooms();
  }, 30 * 60 * 1000);

  const clientDistCandidates = [
    path.resolve(process.cwd(), 'dist', 'client'),
    path.resolve(__dirname, '..', '..', 'client'),
  ];
  const clientDist = clientDistCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')));
  if (clientDist) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  const stop = async () => {
    clearInterval(timerInterval);
    clearInterval(cleanupInterval);
    for (const t of botTimers.values()) clearTimeout(t);
    botTimers.clear();
    roomManager.flushPersistence();
    await new Promise<void>((resolve) => {
      io.close(() => resolve());
    });
  };

  return { app, httpServer, io, roomManager, stop };
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 3001);
  const { httpServer } = createAppServer({
    persistencePath: path.resolve(process.cwd(), 'server', 'data', 'rooms-backup.json'),
  });
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`LIDOM Mock Draft server listening on http://localhost:${port}`);
  });
}
