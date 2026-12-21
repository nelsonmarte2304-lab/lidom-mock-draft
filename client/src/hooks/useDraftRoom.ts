import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { getCurrentSlot } from '../../../shared/rules';
import {
  AckResponse,
  ClientToServerEvents,
  Player,
  PlayerInput,
  RoomEventNotice,
  RoomState,
  ServerToClientEvents,
  TeamId,
} from '../../../shared/types';
import {
  playFinalTick,
  playPickConfirm,
  playTimeExpired,
  playWarning15s,
} from '../utils/sound';

const CLIENT_ID_KEY = 'lidom_draft_client_id';
const USER_NAME_KEY = 'lidom_draft_user_name';
const MUTE_KEY = 'lidom_draft_muted';

function getOrCreateClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `c-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    localStorage.setItem(CLIENT_ID_KEY, generated);
    return generated;
  } catch {
    return `c-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }
}

export function getSavedUserName(): string {
  try {
    return localStorage.getItem(USER_NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveUserName(name: string): void {
  try {
    localStorage.setItem(USER_NAME_KEY, name);
  } catch {
    // ignore
  }
}

export interface ToastItem {
  id: string;
  type: RoomEventNotice['type'] | 'error';
  message: string;
}

export function useDraftRoom() {
  const clientId = useMemo(() => getOrCreateClientId(), []);
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);
  const [connected, setConnected] = useState(false);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [muted, setMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const activeCodeRef = useRef<string | null>(null);
  const lastSoundMarkerRef = useRef<string>('');
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const pushToast = useCallback((type: ToastItem['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MUTE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const applyRoomState = useCallback((next: RoomState) => {
    activeCodeRef.current = next.code;
    setClockOffsetMs(next.serverTime - Date.now());
    setRoomState(next);

    const targetPath = `/sala/${next.code}`;
    if (window.location.pathname.toUpperCase() !== targetPath.toUpperCase()) {
      window.history.pushState(null, '', targetPath);
    }
  }, []);

  useEffect(() => {
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      const codeToRejoin = activeCodeRef.current;
      if (codeToRejoin) {
        socket.emit(
          'room:join',
          { code: codeToRejoin, clientId, name: getSavedUserName() },
          (res) => {
            if (res.ok) applyRoomState(res.data);
          },
        );
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('room:state', (state) => {
      applyRoomState(state);
    });

    socket.on('room:event', (notice) => {
      pushToast(notice.type, notice.message);
      if (!mutedRef.current) {
        if (notice.type === 'pick') playPickConfirm();
        if (notice.type === 'timer') playTimeExpired();
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [applyRoomState, clientId, pushToast]);

  // Smooth countdown timer + 15s / 5s audio alerts
  useEffect(() => {
    if (!roomState || roomState.phase !== 'DRAFTING') {
      setRemainingSec(0);
      return;
    }

    const updateTick = () => {
      const { timer, currentPickIndex } = roomState;
      let sec = 0;

      if (timer.status === 'RUNNING' && timer.endsAt !== null) {
        const approxServerNow = Date.now() + clockOffsetMs;
        const ms = Math.max(0, timer.endsAt - approxServerNow);
        sec = Math.ceil(ms / 1000);

        if (!mutedRef.current) {
          if (sec === 15) {
            const marker = `${currentPickIndex}-15`;
            if (lastSoundMarkerRef.current !== marker) {
              lastSoundMarkerRef.current = marker;
              playWarning15s();
            }
          } else if (sec > 0 && sec <= 5) {
            const marker = `${currentPickIndex}-${sec}`;
            if (lastSoundMarkerRef.current !== marker) {
              lastSoundMarkerRef.current = marker;
              playFinalTick();
            }
          }
        }
      } else if (timer.status === 'PAUSED') {
        sec = Math.ceil(timer.remainingMs / 1000);
      } else {
        sec = 0;
      }

      setRemainingSec(sec);
    };

    updateTick();
    const interval = setInterval(updateTick, 120);
    return () => clearInterval(interval);
  }, [roomState, clockOffsetMs]);

  const emitAck = useCallback(
    <K extends keyof ClientToServerEvents>(
      event: K,
      payload: Parameters<ClientToServerEvents[K]>[0],
    ): Promise<AckResponse> => {
      return new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          const msg = 'Sin conexión con el servidor. Reintentando...';
          pushToast('error', msg);
          resolve({ ok: false, error: msg });
          return;
        }
        (socket.emit as (ev: K, p: unknown, cb: (r: AckResponse) => void) => void)(
          event,
          payload,
          (res: AckResponse) => {
            if (res.ok) {
              applyRoomState(res.data);
            } else {
              pushToast('error', res.error);
            }
            resolve(res);
          },
        );
      });
    },
    [applyRoomState, pushToast],
  );

  const createRoom = useCallback(
    (name: string) => {
      saveUserName(name);
      return emitAck('room:create', { clientId, name });
    },
    [clientId, emitAck],
  );

  const joinRoom = useCallback(
    (code: string, name: string) => {
      saveUserName(name);
      return emitAck('room:join', { code, clientId, name });
    },
    [clientId, emitAck],
  );

  const leaveRoom = useCallback(() => {
    activeCodeRef.current = null;
    setRoomState(null);
    if (window.location.pathname !== '/') {
      window.history.pushState(null, '', '/');
    }
  }, []);

  const code = roomState?.code ?? '';

  const actions = useMemo(
    () => ({
      configureTeams: (teamIds: TeamId[]) =>
        emitAck('room:configure_teams', { code, clientId, teamIds }),
      claimTeam: (teamId: TeamId) =>
        emitAck('room:claim_team', { code, clientId, teamId }),
      releaseTeam: (teamId: TeamId) =>
        emitAck('room:release_team', { code, clientId, teamId }),
      assignTeam: (teamId: TeamId, targetClientId: string | null) =>
        emitAck('room:assign_team', { code, clientId, teamId, targetClientId }),
      setTimer: (durationSec: number | null) =>
        emitAck('room:set_timer', { code, clientId, durationSec }),
      startDraft: () => emitAck('room:start_draft', { code, clientId }),
      makePick: (playerId: string) =>
        emitAck('room:make_pick', { code, clientId, playerId }),
      passTurn: () => emitAck('room:pass_turn', { code, clientId }),
      undoPick: () => emitAck('room:undo_pick', { code, clientId }),
      pauseTimer: () => emitAck('room:pause_timer', { code, clientId }),
      resumeTimer: () => emitAck('room:resume_timer', { code, clientId }),
      resetTimer: () => emitAck('room:reset_timer', { code, clientId }),
      addPlayer: (player: PlayerInput) =>
        emitAck('room:add_player', { code, clientId, player }),
      updatePlayer: (player: Player) =>
        emitAck('room:update_player', { code, clientId, player }),
      deletePlayer: (playerId: string) =>
        emitAck('room:delete_player', { code, clientId, playerId }),
      importPlayers: (players: PlayerInput[], mode: 'append' | 'replace') =>
        emitAck('room:import_players', { code, clientId, players, mode }),
      resetDraft: () => emitAck('room:reset_draft', { code, clientId }),
    }),
    [clientId, code, emitAck],
  );

  const isHost = roomState?.hostClientId === clientId;
  const currentSlot = roomState ? getCurrentSlot(roomState) : null;
  const currentTeamOwnerId = currentSlot
    ? roomState?.teams.find((t) => t.teamId === currentSlot.teamId)?.ownerClientId ?? null
    : null;
  const canPickNow = Boolean(
    roomState?.phase === 'DRAFTING' &&
      currentSlot &&
      (isHost || currentTeamOwnerId === clientId),
  );

  return {
    clientId,
    connected,
    roomState,
    remainingSec,
    toasts,
    muted,
    toggleMute,
    isHost,
    currentSlot,
    canPickNow,
    createRoom,
    joinRoom,
    leaveRoom,
    pushToast,
    actions,
  };
}
