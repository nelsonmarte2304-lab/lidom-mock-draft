import { useState } from 'react';
import {
  Bot,
  Crown,
  Download,
  Link2,
  Monitor,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  SkipForward,
  Sparkles,
  Sun,
  Undo2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { TOTAL_PICKS, getUpcomingSlots } from '../../../shared/rules';
import { DraftSlot, LIDOM_TEAMS, RoomState, TeamId } from '../../../shared/types';
import { useTheme } from '../context/ThemeContext';
import { downloadRoomBackupJson } from '../utils/exportDraft';
import { TeamLogo } from './TeamLogo';

interface TopDraftBarProps {
  roomState: RoomState;
  clientId: string;
  currentSlot: DraftSlot | null;
  remainingSec: number;
  canPickNow: boolean;
  isHost: boolean;
  muted: boolean;
  announcementsEnabled: boolean;
  onToggleMute: () => void;
  onToggleAnnouncements: () => void;
  onToggleTvMode: () => void;
  onCopyInvite: () => void;
  onOpenPool: () => void;
  onNotify: (msg: string) => void;
  actions: {
    pauseTimer: () => Promise<unknown>;
    resumeTimer: () => Promise<unknown>;
    resetTimer: () => Promise<unknown>;
    undoPick: () => Promise<unknown>;
    passTurn: () => Promise<unknown>;
    setAutoPick: (enabled: boolean) => Promise<unknown>;
    setTeamBot: (teamId: TeamId, isBot: boolean) => Promise<unknown>;
    transferHost: (targetClientId: string) => Promise<unknown>;
  };
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function TopDraftBar({
  roomState,
  clientId,
  currentSlot,
  remainingSec,
  canPickNow,
  isHost,
  muted,
  announcementsEnabled,
  onToggleMute,
  onToggleAnnouncements,
  onToggleTvMode,
  onCopyInvite,
  onOpenPool,
  onNotify,
  actions,
}: TopDraftBarProps) {
  const { theme, toggleTheme } = useTheme();
  const [hostModalOpen, setHostModalOpen] = useState(false);

  const upcoming = getUpcomingSlots(roomState, 3);
  const currentTeam = currentSlot ? LIDOM_TEAMS[currentSlot.teamId] : null;
  const currentTeamSlot = currentSlot
    ? roomState.teams.find((t) => t.teamId === currentSlot.teamId)
    : null;
  const { timer } = roomState;

  const isUnlimited = timer.status === 'UNLIMITED';
  const isExpired = timer.status === 'EXPIRED';
  const isPaused = timer.status === 'PAUSED';
  const isUrgentRed = !isUnlimited && !isPaused && (isExpired || remainingSec <= 5);
  const isWarningAmber = !isUnlimited && !isPaused && !isUrgentRed && remainingSec <= 15;

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-2.5 space-y-2">
          {/* Main row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Active Turn */}
            <div className="flex items-center gap-3 min-w-0">
              {currentSlot && currentTeam ? (
                <div className="flex items-center gap-2.5 min-w-0">
                  <TeamLogo teamId={currentSlot.teamId} size="lg" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        En el reloj
                      </span>
                      {currentTeamSlot?.isBot && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          <Bot className="w-3 h-3" />
                          Bot CPU
                        </span>
                      )}
                      {canPickNow && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          ¡Tu turno!
                        </span>
                      )}
                    </div>
                    <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 truncate">
                      {currentTeam.name}{' '}
                      <span className="font-normal text-slate-500 dark:text-slate-400">
                        · Ronda {currentSlot.round}, Pick {currentSlot.pickInRound}
                      </span>{' '}
                      <span className="font-mono text-xs text-slate-400">
                        (#{currentSlot.overallPick}/{TOTAL_PICKS})
                      </span>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Clock + Next 3 + Utility */}
            <div className="flex items-center gap-2.5 sm:gap-3.5 ml-auto">
              {upcoming.length > 0 && (
                <div className="hidden xl:flex items-center gap-1.5 text-xs">
                  <span className="text-slate-400 mr-1">Siguientes:</span>
                  {upcoming.map((slot) => {
                    const t = LIDOM_TEAMS[slot.teamId];
                    return (
                      <span
                        key={slot.overallPick}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                      >
                        <TeamLogo teamId={slot.teamId} size="xs" />
                        #{slot.overallPick} {t.id}
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Big Clock */}
              <div
                className={`px-3 py-1.5 rounded-xl border font-mono text-xl sm:text-2xl font-bold tabular-nums tracking-tight transition-colors ${
                  isUrgentRed
                    ? 'border-red-300 bg-red-50 text-red-600 dark:border-red-800 dark:bg-red-950/60 dark:text-red-400 animate-pulse'
                    : isWarningAmber
                      ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      : isPaused
                        ? 'border-slate-300 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                        : 'border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50'
                }`}
              >
                {isUnlimited
                  ? '∞'
                  : isExpired
                    ? '0:00'
                    : formatClock(remainingSec)}
                {isPaused && (
                  <span className="ml-1.5 text-[10px] font-sans uppercase tracking-wider align-middle">
                    Pausa
                  </span>
                )}
              </div>

              {/* Utility buttons */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onToggleTvMode}
                  title="Modo TV / Pantalla completa"
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  <Monitor className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onToggleAnnouncements}
                  title={announcementsEnabled ? 'Ocultar anuncios de pick' : 'Mostrar anuncios de pick'}
                  className={`p-2 rounded-lg border transition-colors ${
                    announcementsEnabled
                      ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-slate-400'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onCopyInvite}
                  title={`Copiar enlace (Sala ${roomState.code})`}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  <Link2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onToggleMute}
                  title={muted ? 'Activar sonido' : 'Silenciar'}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={toggleTheme}
                  title="Cambiar tema"
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Host Controls + Mobile Upcoming */}
          {(isHost || upcoming.length > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800">
              {upcoming.length > 0 && (
                <div className="flex xl:hidden items-center gap-1.5 text-[11px] overflow-x-auto">
                  <span className="text-slate-400">Próx:</span>
                  {upcoming.map((slot) => {
                    const t = LIDOM_TEAMS[slot.teamId];
                    return (
                      <span
                        key={slot.overallPick}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono font-semibold text-slate-700 dark:text-slate-300 shrink-0"
                      >
                        <TeamLogo teamId={slot.teamId} size="xs" />
                        #{slot.overallPick} {t.id}
                      </span>
                    );
                  })}
                </div>
              )}

              {isHost && (
                <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                  {!isUnlimited && (
                    <>
                      {isPaused ? (
                        <button
                          type="button"
                          onClick={() => actions.resumeTimer()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Reanudar
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isExpired}
                          onClick={() => actions.pauseTimer()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                        >
                          <Pause className="w-3.5 h-3.5" />
                          Pausar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => actions.resetTimer()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reiniciar reloj
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    disabled={roomState.picks.length === 0}
                    onClick={() => actions.undoPick()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    Undo
                  </button>

                  <button
                    type="button"
                    onClick={() => actions.passTurn()}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                      isExpired
                        ? 'bg-red-600 text-white hover:bg-red-700'
                        : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    Pasar turno
                  </button>

                  <button
                    type="button"
                    onClick={onOpenPool}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    <Users className="w-3.5 h-3.5" />
                    Jugadores
                  </button>

                  <button
                    type="button"
                    onClick={() => setHostModalOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    Sala
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Host Room Controls Modal */}
      {hostModalOpen && isHost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                Opciones del Comisionado (Sala {roomState.code})
              </h3>
              <button
                type="button"
                onClick={() => setHostModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Auto-Pick toggle */}
              <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 cursor-pointer">
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Auto-Pick al vencer el reloj
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Selecciona automáticamente si el reloj llega a 0:00
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={roomState.autoPickOnExpire}
                  onChange={(e) => actions.setAutoPick(e.target.checked)}
                  className="h-4 w-4 accent-slate-900 dark:accent-slate-100"
                />
              </label>

              {/* Bots CPU per team */}
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Control por Bot CPU
                </div>
                {roomState.teams.map((slot) => (
                  <div
                    key={slot.teamId}
                    className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-2">
                      <TeamLogo teamId={slot.teamId} size="sm" />
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                        {LIDOM_TEAMS[slot.teamId].name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => actions.setTeamBot(slot.teamId, !slot.isBot)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                        slot.isBot
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Bot className="w-3.5 h-3.5" />
                      {slot.isBot ? 'Bot Activo' : 'Activar Bot'}
                    </button>
                  </div>
                ))}
              </div>

              {/* Transfer Host */}
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Transferir Control de Host
                </div>
                {roomState.participants.filter((p) => p.clientId !== clientId).length === 0 ? (
                  <p className="text-xs text-slate-400">No hay otros participantes conectados.</p>
                ) : (
                  <div className="space-y-1.5">
                    {roomState.participants
                      .filter((p) => p.clientId !== clientId)
                      .map((p) => (
                        <div
                          key={p.clientId}
                          className="flex items-center justify-between p-2 rounded-xl border border-slate-200 dark:border-slate-800"
                        >
                          <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                            {p.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              actions.transferHost(p.clientId);
                              setHostModalOpen(false);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Crown className="w-3.5 h-3.5" />
                            Ceder Host
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Backup */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    downloadRoomBackupJson(roomState);
                    onNotify('Respaldo JSON descargado');
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-4 h-4" />
                  Descargar Respaldo JSON de Sala
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
