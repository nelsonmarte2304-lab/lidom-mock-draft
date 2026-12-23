import { Bot } from 'lucide-react';
import { MAX_IMPORTS_PER_TEAM, MIN_NATIVES_PER_TEAM, TOTAL_ROUNDS, getPlayerMacoteoUrl, getTeamCounts } from '../../../shared/rules';
import { getTeamNeedSummary } from '../../../shared/teamNeeds';
import { LIDOM_TEAMS, RoomState } from '../../../shared/types';
import { TeamLogo } from './TeamLogo';

interface TeamSummaryPanelProps {
  roomState: RoomState;
}

export function TeamSummaryPanel({ roomState }: TeamSummaryPanelProps) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm flex flex-col overflow-hidden h-full">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
        <h2 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
          Resumen por Equipo
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {roomState.teams.map((slot) => {
          const team = LIDOM_TEAMS[slot.teamId];
          const owner = roomState.participants.find(
            (p) => p.clientId === slot.ownerClientId,
          );
          const counts = getTeamCounts(roomState.picks, slot.teamId);
          const teamPicks = roomState.picks.filter((p) => p.teamId === slot.teamId);

          return (
            <div
              key={slot.teamId}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <TeamLogo teamId={slot.teamId} size="md" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {slot.seed}° {team.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      {slot.isBot ? (
                        <>
                          <Bot className="w-3 h-3" />
                          Bot CPU
                        </>
                      ) : owner ? (
                        owner.name
                      ) : (
                        'Comisionado (Host)'
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* NAT / IMP Counter */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                <span className="px-2 py-0.5 rounded-md bg-emerald-100/80 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Nativos: {counts.natives}/{MIN_NATIVES_PER_TEAM}+
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md ${
                    counts.importLimitReached
                      ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300 font-semibold'
                      : 'bg-amber-100/80 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  }`}
                >
                  Importados: {counts.imports}/{MAX_IMPORTS_PER_TEAM}
                </span>
              </div>

              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Necesita: <span className="font-medium text-slate-700 dark:text-slate-300">{getTeamNeedSummary(slot.teamId).label}</span>
              </div>

              {/* 6 Picks */}
              <div className="space-y-1">
                {Array.from({ length: TOTAL_ROUNDS }, (_, idx) => {
                  const round = idx + 1;
                  const pick = teamPicks.find((p) => p.round === round);

                  return (
                    <div
                      key={round}
                      className="flex items-center justify-between text-xs py-1 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800"
                    >
                      <span className="font-mono text-[11px] text-slate-400 w-7 shrink-0">
                        R{round}
                      </span>
                      {pick ? (
                        pick.passed || !pick.player ? (
                          <span className="text-slate-400 italic flex-1">Turno pasado</span>
                        ) : (
                          <>
                            <a
                              href={getPlayerMacoteoUrl(pick.player)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Ver ficha en Macoteo"
                              className="font-medium text-slate-800 dark:text-slate-200 hover:underline truncate flex-1"
                            >
                              {pick.player.nombre}
                            </a>
                            <span className="font-mono text-[10px] text-slate-500 ml-2 shrink-0">
                              {pick.player.posicion} ·{' '}
                              {pick.player.estatus === 'Importado' ? 'IMP' : 'NAT'}
                            </span>
                          </>
                        )
                      ) : (
                        <span className="text-slate-300 dark:text-slate-700 flex-1">—</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
