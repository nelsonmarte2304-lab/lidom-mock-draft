import { TOTAL_ROUNDS, buildDraftSchedule, getCurrentSlot, getPlayerMacoteoUrl } from '../../../shared/rules';
import { LIDOM_TEAMS, RoomState } from '../../../shared/types';
import { TeamLogo } from './TeamLogo';

interface DraftBoardPanelProps {
  roomState: RoomState;
}

export function DraftBoardPanel({ roomState }: DraftBoardPanelProps) {
  const schedule = buildDraftSchedule(roomState.teams);
  const currentSlot = getCurrentSlot(roomState);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm flex flex-col overflow-hidden h-full">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <h2 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
          Tablero del Draft (6 Rondas × 4 Equipos)
        </h2>
        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
          {roomState.picks.length}/24 picks
        </span>
      </div>

      <div className="flex-1 overflow-auto p-3">
        <div className="min-w-[540px]">
          {/* Column headers */}
          <div className="grid grid-cols-5 gap-2 mb-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center pl-1">
              Ronda
            </div>
            {roomState.teams.map((slot) => {
              const team = LIDOM_TEAMS[slot.teamId];
              return (
                <div
                  key={slot.teamId}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex items-center gap-2"
                >
                  <TeamLogo teamId={slot.teamId} size="md" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      {slot.seed}° {team.id}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {team.shortName}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 6 Round rows */}
          <div className="space-y-2">
            {Array.from({ length: TOTAL_ROUNDS }, (_, rIdx) => {
              const round = rIdx + 1;
              return (
                <div key={round} className="grid grid-cols-5 gap-2 items-stretch">
                  <div className="flex items-center pl-1 font-semibold text-xs text-slate-500 dark:text-slate-400">
                    Ronda {round}
                  </div>

                  {roomState.teams.map((teamSlot) => {
                    const slot = schedule.find(
                      (s) => s.round === round && s.teamId === teamSlot.teamId,
                    );
                    const pick = roomState.picks.find(
                      (p) => p.round === round && p.teamId === teamSlot.teamId,
                    );
                    const isCurrent =
                      currentSlot?.overallPick === slot?.overallPick;
                    const team = LIDOM_TEAMS[teamSlot.teamId];

                    return (
                      <div
                        key={`${round}-${teamSlot.teamId}`}
                        className={`p-2 rounded-xl border min-h-[70px] flex flex-col justify-between transition-all ${
                          isCurrent
                            ? 'bg-slate-50 dark:bg-slate-800/70 ring-2'
                            : pick
                              ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                              : 'border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30'
                        }`}
                        style={
                          isCurrent
                            ? {
                                borderColor: team.color,
                                boxShadow: `0 0 0 2px ${team.softBg}`,
                              }
                            : undefined
                        }
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[10px] font-semibold text-slate-400">
                            #{slot?.overallPick} · {slot?.pickInRound}°
                          </span>
                          {pick && !pick.passed && pick.player && (
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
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
                            <div className="text-[11px] italic text-slate-400 mt-1">
                              Turno pasado
                            </div>
                          ) : (
                            <div className="mt-1">
                              <a
                                href={getPlayerMacoteoUrl(pick.player)}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Ver ficha en Macoteo"
                                className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-tight line-clamp-2 hover:underline"
                              >
                                {pick.player.nombre}
                              </a>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {pick.player.posicion} · {pick.player.equipo_origen}
                              </div>
                            </div>
                          )
                        ) : (
                          <div className="text-[11px] text-slate-300 dark:text-slate-600 mt-1">
                            {isCurrent ? 'Eligiendo...' : '—'}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
