import { Bot, Link2, Minimize2, Moon, Sun, Trophy } from 'lucide-react';
import {
  MAX_IMPORTS_PER_TEAM,
  MIN_NATIVES_PER_TEAM,
  TOTAL_PICKS,
  TOTAL_ROUNDS,
  buildDraftSchedule,
  getTeamCounts,
  getUpcomingSlots,
} from '../../../shared/rules';
import { DraftSlot, LIDOM_TEAMS, RoomState } from '../../../shared/types';
import { useTheme } from '../context/ThemeContext';
import { TeamLogo } from './TeamLogo';

interface TvBoardViewProps {
  roomState: RoomState;
  currentSlot: DraftSlot | null;
  remainingSec: number;
  onExitTvMode: () => void;
  onCopyTvLink: () => void;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function TvBoardView({
  roomState,
  currentSlot,
  remainingSec,
  onExitTvMode,
  onCopyTvLink,
}: TvBoardViewProps) {
  const { theme, toggleTheme } = useTheme();
  const schedule = buildDraftSchedule(roomState.teams);
  const upcoming = getUpcomingSlots(roomState, 3);
  const currentTeam = currentSlot ? LIDOM_TEAMS[currentSlot.teamId] : null;
  const { timer } = roomState;

  const isUnlimited = timer.status === 'UNLIMITED';
  const isExpired = timer.status === 'EXPIRED';
  const isPaused = timer.status === 'PAUSED';
  const isUrgentRed = !isUnlimited && !isPaused && (isExpired || remainingSec <= 5);
  const isWarningAmber = !isUnlimited && !isPaused && !isUrgentRed && remainingSec <= 15;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 p-4 sm:p-6">
      {/* Broadcast Top Bar */}
      <header className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-5 py-3.5 shadow-sm flex flex-wrap items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-4 min-w-0">
          <img
            src="/logos/LIDOM.jpg"
            alt="LIDOM"
            className="h-11 w-auto rounded-lg object-contain bg-white px-2 py-0.5 border border-slate-200 dark:border-slate-700"
          />

          {roomState.phase === 'COMPLETED' ? (
            <div className="flex items-center gap-2.5">
              <Trophy className="w-7 h-7 text-amber-500" />
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Sala {roomState.code}
                </div>
                <div className="text-xl font-extrabold text-slate-900 dark:text-slate-50">
                  Mock Draft Completado · 24 Selecciones
                </div>
              </div>
            </div>
          ) : currentSlot && currentTeam ? (
            <div className="flex items-center gap-3 min-w-0">
              <TeamLogo teamId={currentSlot.teamId} size="lg" className="w-12 h-12" />
              <div className="min-w-0">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  En el reloj · Pick #{currentSlot.overallPick}/{TOTAL_PICKS}
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-50 truncate">
                  {currentTeam.name}{' '}
                  <span className="font-normal text-slate-500 dark:text-slate-400 text-lg">
                    · Ronda {currentSlot.round}, Pick {currentSlot.pickInRound}
                  </span>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-4 ml-auto">
          {upcoming.length > 0 && (
            <div className="hidden lg:flex items-center gap-2">
              <span className="text-xs font-medium text-slate-400">Siguientes:</span>
              {upcoming.map((s) => (
                <span
                  key={s.overallPick}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs font-bold"
                >
                  <TeamLogo teamId={s.teamId} size="xs" />
                  #{s.overallPick} {s.teamId}
                </span>
              ))}
            </div>
          )}

          {roomState.phase === 'DRAFTING' && (
            <div
              className={`px-5 py-2 rounded-2xl border font-mono text-3xl sm:text-4xl font-extrabold tabular-nums tracking-tight ${
                isUrgentRed
                  ? 'border-red-300 bg-red-50 text-red-600 dark:border-red-800 dark:bg-red-950/60 dark:text-red-400 animate-pulse'
                  : isWarningAmber
                    ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    : isPaused
                      ? 'border-slate-300 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                      : 'border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50'
              }`}
            >
              {isUnlimited ? '∞' : isExpired ? '0:00' : formatClock(remainingSec)}
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onCopyTvLink}
              title="Copiar enlace Modo TV"
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              <Link2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              title="Cambiar tema"
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onExitTvMode}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-slate-200"
            >
              <Minimize2 className="w-4 h-4" />
              Salir TV
            </button>
          </div>
        </div>
      </header>

      {/* Spacious 6x4 Board */}
      <main className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm overflow-auto">
        <div className="min-w-[820px] h-full flex flex-col justify-between gap-3">
          {/* Team Headers */}
          <div className="grid grid-cols-5 gap-3">
            <div className="flex items-center pl-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              Ronda
            </div>
            {roomState.teams.map((slot) => {
              const team = LIDOM_TEAMS[slot.teamId];
              const counts = getTeamCounts(roomState.picks, slot.teamId);
              return (
                <div
                  key={slot.teamId}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex items-center gap-3"
                >
                  <TeamLogo teamId={slot.teamId} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-slate-50 truncate">
                        {slot.seed}° {team.name}
                      </span>
                      {slot.isBot && <Bot className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                    </div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                      NAT: {counts.natives}/{MIN_NATIVES_PER_TEAM}+ · IMP: {counts.imports}/{MAX_IMPORTS_PER_TEAM}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 6 Round Rows */}
          {Array.from({ length: TOTAL_ROUNDS }, (_, rIdx) => {
            const round = rIdx + 1;
            return (
              <div key={round} className="grid grid-cols-5 gap-3 flex-1">
                <div className="flex items-center pl-2 font-bold text-sm text-slate-500 dark:text-slate-400">
                  RONDA {round}
                </div>
                {roomState.teams.map((teamSlot) => {
                  const slot = schedule.find(
                    (s) => s.round === round && s.teamId === teamSlot.teamId,
                  );
                  const pick = roomState.picks.find(
                    (p) => p.round === round && p.teamId === teamSlot.teamId,
                  );
                  const isCurrent = currentSlot?.overallPick === slot?.overallPick;
                  const team = LIDOM_TEAMS[teamSlot.teamId];

                  return (
                    <div
                      key={`${round}-${teamSlot.teamId}`}
                      className={`p-3 rounded-xl border flex flex-col justify-between min-h-[90px] ${
                        isCurrent
                          ? 'bg-slate-50 dark:bg-slate-800/80 ring-2'
                          : pick
                            ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                            : 'border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30'
                      }`}
                      style={
                        isCurrent
                          ? {
                              borderColor: team.color,
                              boxShadow: `0 0 0 3px ${team.softBg}`,
                            }
                          : undefined
                      }
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-slate-400">
                          #{slot?.overallPick} ({slot?.pickInRound}°)
                        </span>
                        {pick && !pick.passed && pick.player && (
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              pick.player.estatus === 'Importado'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            }`}
                          >
                            {pick.player.estatus === 'Importado' ? 'IMP' : 'NAT'}
                          </span>
                        )}
                      </div>

                      {pick ? (
                        pick.passed || !pick.player ? (
                          <div className="text-xs italic text-slate-400">Turno pasado</div>
                        ) : (
                          <div>
                            <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 leading-tight truncate">
                              {pick.player.nombre}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {pick.player.posicion} · {pick.player.equipo_origen}
                            </div>
                          </div>
                        )
                      ) : (
                        <div className="text-xs font-medium text-slate-300 dark:text-slate-600">
                          {isCurrent ? 'Eligiendo ahora...' : '—'}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
