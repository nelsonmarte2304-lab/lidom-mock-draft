import { AddressInfo } from 'node:net';
import { io as ioClient, type Socket } from 'socket.io-client';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AckResponse,
  ClientToServerEvents,
  Player,
  RoomState,
  ServerToClientEvents,
} from '../shared/types';
import { createAppServer } from './index';
import { RoomManager } from './roomManager';

function makeTestPool(count = 30): Player[] {
  const pool: Player[] = [];
  for (let i = 1; i <= count; i++) {
    pool.push({
      id: `tp-${i}`,
      nombre: `Jugador ${i}`,
      posicion: i % 4 === 0 ? 'C' : i % 3 === 0 ? 'OF' : i % 2 === 0 ? 'INF' : 'P',
      equipo_origen: i % 2 === 0 ? 'Toros del Este' : 'Gigantes del Cibao',
      estatus: i <= 8 ? 'Importado' : 'Nativo',
    });
  }
  return pool;
}

describe('RoomManager unit lifecycle', () => {
  it('supports create, team config, claim, pick, undo, pass, and 24-pick completion', () => {
    let now = 1_000_000;
    const rm = new RoomManager({ initialPool: makeTestPool(32), now: () => now });

    const created = rm.createRoom('host-1', 'Carlos');
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const code = created.data.code;

    // Swap 4th seed AC -> GC
    const cfg = rm.configureTeams(code, 'host-1', ['EO', 'LE', 'TL', 'GC']);
    expect(cfg.ok).toBe(true);
    if (cfg.ok) {
      expect(cfg.data.teams[3].teamId).toBe('GC');
    }

    // Join second player and claim LE
    const joined = rm.joinRoom(code, 'user-2', 'Pedro');
    expect(joined.ok).toBe(true);
    const claimed = rm.claimTeam(code, 'user-2', 'LE');
    expect(claimed.ok).toBe(true);

    // Start draft
    const started = rm.startDraft(code, 'host-1');
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    expect(started.data.phase).toBe('DRAFTING');

    // Pick #1 by EO (host-1)
    const p1 = rm.makePick(code, 'host-1', 'tp-1');
    expect(p1.ok).toBe(true);
    if (!p1.ok) return;
    expect(p1.data.state.availablePlayers.some((p) => p.id === 'tp-1')).toBe(false);

    // Undo Pick #1 restores tp-1 and pauses timer
    const undone = rm.undoLastPick(code, 'host-1');
    expect(undone.ok).toBe(true);
    if (!undone.ok) return;
    expect(undone.data.state.currentPickIndex).toBe(0);
    expect(undone.data.state.availablePlayers.some((p) => p.id === 'tp-1')).toBe(true);
    expect(undone.data.state.timer.status).toBe('PAUSED');

    // Timer expiration check
    rm.resumeTimer(code, 'host-1');
    now += 95_000;
    const expired = rm.tickTimers();
    expect(expired).toHaveLength(1);
    expect(expired[0].teamId).toBe('EO');

    // Complete all 24 picks using passTurn / makePick
    for (let i = 0; i < 24; i++) {
      const snap = rm.getRoomSnapshot(code)!;
      const nextPlayer = snap.availablePlayers.find((p) => p.estatus === 'Nativo');
      if (nextPlayer) {
        const res = rm.makePick(code, 'host-1', nextPlayer.id);
        expect(res.ok).toBe(true);
      } else {
        const res = rm.passTurn(code, 'host-1');
        expect(res.ok).toBe(true);
      }
    }

    const finalSnap = rm.getRoomSnapshot(code)!;
    expect(finalSnap.phase).toBe('COMPLETED');
    expect(finalSnap.picks).toHaveLength(24);
  });

  it('supports auto-pick with private queue on timer expiry, host transfer, and backup restore', () => {
    let now = 2_000_000;
    const rm = new RoomManager({ initialPool: makeTestPool(32), now: () => now });

    const created = rm.createRoom('host-1', 'Carlos');
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const code = created.data.code;

    rm.joinRoom(code, 'user-2', 'Pedro');
    rm.setAutoPickOnExpire(code, 'host-1', true);
    rm.setClientQueue(code, 'host-1', ['tp-15']);
    rm.startDraft(code, 'host-1');

    // Expire clock -> auto-pick should select tp-15 from host-1's queue
    now += 95_000;
    const expired = rm.tickTimers();
    expect(expired).toHaveLength(1);
    expect(expired[0].autoPick?.player?.id).toBe('tp-15');
    expect(expired[0].autoPick?.autoPicked).toBe(true);

    // Transfer Host to user-2
    const transferred = rm.transferHost(code, 'host-1', 'user-2');
    expect(transferred.ok).toBe(true);
    if (transferred.ok) {
      expect(transferred.data.hostClientId).toBe('user-2');
    }

    // Restore from backup into a fresh RoomManager
    const backup = rm.getRoomSnapshot(code)!;
    const rm2 = new RoomManager({ initialPool: makeTestPool(32), now: () => now });
    const restored = rm2.restoreRoom('new-host', 'NuevoHost', backup);
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.data.picks).toHaveLength(1);
      expect(restored.data.timer.status).toBe('PAUSED');
      expect(restored.data.hostClientId).toBe('new-host');
    }
  });
});

describe('Socket.io Real-Time Multiplayer Integration', () => {
  const servers: Array<{ stop: () => Promise<void>; httpServer: { close: () => void } }> = [];
  const sockets: Socket[] = [];

  afterEach(async () => {
    for (const s of sockets) s.disconnect();
    sockets.length = 0;
    for (const srv of servers) {
      await srv.stop();
      srv.httpServer.close();
    }
    servers.length = 0;
  });

  it('auto-drafts for CPU bot teams in real time', async () => {
    const appSrv = createAppServer({ initialPool: makeTestPool(30), botDelayMs: 25 });
    servers.push(appSrv);

    await new Promise<void>((resolve) => {
      appSrv.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = appSrv.httpServer.address() as AddressInfo;
    const url = `http://127.0.0.1:${addr.port}`;

    const hostSocket: Socket<ServerToClientEvents, ClientToServerEvents> = ioClient(url);
    sockets.push(hostSocket);
    await new Promise<void>((r) => hostSocket.on('connect', () => r()));

    const emitPromise = <T = RoomState>(
      sock: Socket<ServerToClientEvents, ClientToServerEvents>,
      ev: keyof ClientToServerEvents,
      payload: unknown,
    ) =>
      new Promise<AckResponse<T>>((resolve) => {
        (sock.emit as (e: string, p: unknown, cb: (res: AckResponse<T>) => void) => void)(
          ev,
          payload,
          resolve,
        );
      });

    const created = await emitPromise(hostSocket, 'room:create', { clientId: 'c-host', name: 'Host' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const code = created.data.code;

    // Set LE (seed 2) as Bot CPU
    await emitPromise(hostSocket, 'room:set_bot', { code, clientId: 'c-host', teamId: 'LE', isBot: true });
    await emitPromise(hostSocket, 'room:start_draft', { code, clientId: 'c-host' });

    const botPicked = new Promise<RoomState>((resolve) => {
      hostSocket.on('room:state', (st) => {
        if (st.picks.length >= 2) resolve(st);
      });
    });

    // Host picks #1 (EO), then Bot LE should automatically pick #2!
    await emitPromise(hostSocket, 'room:make_pick', { code, clientId: 'c-host', playerId: 'tp-9' });
    const afterBot = await botPicked;
    expect(afterBot.picks[1].teamId).toBe('LE');
    expect(afterBot.picks[1].botPicked).toBe(true);
  });

  it('syncs picks, enforces 3-import limit, and broadcasts updates in real time', async () => {
    const appSrv = createAppServer({ initialPool: makeTestPool(30) });
    servers.push(appSrv);

    await new Promise<void>((resolve) => {
      appSrv.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = appSrv.httpServer.address() as AddressInfo;
    const url = `http://127.0.0.1:${addr.port}`;

    const hostSocket: Socket<ServerToClientEvents, ClientToServerEvents> = ioClient(url);
    const friendSocket: Socket<ServerToClientEvents, ClientToServerEvents> = ioClient(url);
    sockets.push(hostSocket, friendSocket);

    await Promise.all([
      new Promise<void>((r) => hostSocket.on('connect', () => r())),
      new Promise<void>((r) => friendSocket.on('connect', () => r())),
    ]);

    const emitPromise = <T = RoomState>(
      sock: Socket<ServerToClientEvents, ClientToServerEvents>,
      ev: keyof ClientToServerEvents,
      payload: unknown,
    ) =>
      new Promise<AckResponse<T>>((resolve) => {
        (sock.emit as (e: string, p: unknown, cb: (res: AckResponse<T>) => void) => void)(
          ev,
          payload,
          resolve,
        );
      });

    const created = await emitPromise(hostSocket, 'room:create', {
      clientId: 'c-host',
      name: 'Host',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const code = created.data.code;

    const friendSawState = new Promise<RoomState>((resolve) => {
      friendSocket.once('room:state', resolve);
    });

    await emitPromise(friendSocket, 'room:join', {
      code,
      clientId: 'c-friend',
      name: 'Amigo',
    });
    await emitPromise(friendSocket, 'room:claim_team', {
      code,
      clientId: 'c-friend',
      teamId: 'LE',
    });
    await emitPromise(hostSocket, 'room:start_draft', { code, clientId: 'c-host' });

    const syncedState = await friendSawState;
    expect(syncedState.code).toBe(code);

    // Give EO 3 imports across R1..R3 via host picks, then test 4th import rejection
    // R1: EO(#1), LE(#2), TL(#3), AC(#4)
    await emitPromise(hostSocket, 'room:make_pick', { code, clientId: 'c-host', playerId: 'tp-1' }); // EO imp 1
    await emitPromise(friendSocket, 'room:make_pick', { code, clientId: 'c-friend', playerId: 'tp-9' }); // LE nat
    await emitPromise(hostSocket, 'room:make_pick', { code, clientId: 'c-host', playerId: 'tp-10' }); // TL nat
    await emitPromise(hostSocket, 'room:make_pick', { code, clientId: 'c-host', playerId: 'tp-11' }); // AC nat

    // R2: LE(#5), EO(#6)
    await emitPromise(friendSocket, 'room:make_pick', { code, clientId: 'c-friend', playerId: 'tp-12' }); // LE nat
    await emitPromise(hostSocket, 'room:make_pick', { code, clientId: 'c-host', playerId: 'tp-2' }); // EO imp 2
    await emitPromise(hostSocket, 'room:make_pick', { code, clientId: 'c-host', playerId: 'tp-13' }); // AC nat
    await emitPromise(hostSocket, 'room:make_pick', { code, clientId: 'c-host', playerId: 'tp-14' }); // TL nat

    // R3: TL(#9), AC(#10), EO(#11)
    await emitPromise(hostSocket, 'room:make_pick', { code, clientId: 'c-host', playerId: 'tp-15' }); // TL nat
    await emitPromise(hostSocket, 'room:make_pick', { code, clientId: 'c-host', playerId: 'tp-16' }); // AC nat
    await emitPromise(hostSocket, 'room:make_pick', { code, clientId: 'c-host', playerId: 'tp-3' }); // EO imp 3
    await emitPromise(friendSocket, 'room:make_pick', { code, clientId: 'c-friend', playerId: 'tp-17' }); // LE nat

    // R4: AC(#13), TL(#14), LE(#15), EO(#16)
    await emitPromise(hostSocket, 'room:make_pick', { code, clientId: 'c-host', playerId: 'tp-18' }); // AC nat
    await emitPromise(hostSocket, 'room:make_pick', { code, clientId: 'c-host', playerId: 'tp-19' }); // TL nat
    await emitPromise(friendSocket, 'room:make_pick', { code, clientId: 'c-friend', playerId: 'tp-20' }); // LE nat

    // Now EO is on the clock (#16) with 3 imports already; selecting tp-4 (Importado) MUST fail
    const fourthImport = await emitPromise(hostSocket, 'room:make_pick', {
      code,
      clientId: 'c-host',
      playerId: 'tp-4',
    });
    expect(fourthImport.ok).toBe(false);
    if (!fourthImport.ok) {
      expect(fourthImport.code).toBe('IMPORT_LIMIT_REACHED');
    }
  });
});
