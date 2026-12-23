import { Bot, Clock, ExternalLink, X } from 'lucide-react';
import { getPlayerMacoteoUrl } from '../../../shared/rules';
import { DraftPick, LIDOM_TEAMS } from '../../../shared/types';
import { formatPlayerStatsLine } from '../utils/exportDraft';
import { TeamLogo, resolveOriginTeamId } from './TeamLogo';

interface PickAnnouncementOverlayProps {
  pick: DraftPick | null;
  onDismiss: () => void;
}

export function PickAnnouncementOverlay({
  pick,
  onDismiss,
}: PickAnnouncementOverlayProps) {
  if (!pick || pick.passed || !pick.player) return null;

  const team = LIDOM_TEAMS[pick.teamId];
  const originId = resolveOriginTeamId(pick.player.equipo_origen);
  const statsLine = formatPlayerStatsLine(pick.player);

  return (
    <div className="fixed inset-x-0 top-16 sm:top-20 z-50 flex justify-center px-4 pointer-events-none">
      <div className="pointer-events-auto w-full max-w-md bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-3 duration-200">
        <div className="h-1.5 w-full" style={{ backgroundColor: team.color }} />
        <div className="p-4 flex items-center gap-3.5">
          <TeamLogo teamId={pick.teamId} size="lg" className="w-12 h-12" />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Pick #{pick.overallPick} · Ronda {pick.round}
              </span>
              {pick.botPicked && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  <Bot className="w-3 h-3" />
                  Bot CPU
                </span>
              )}
              {pick.autoPicked && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                  <Clock className="w-3 h-3" />
                  Auto-Pick
                </span>
              )}
            </div>

            <a
              href={getPlayerMacoteoUrl(pick.player)}
              target="_blank"
              rel="noopener noreferrer"
              title="Ver ficha en Macoteo"
              className="group inline-flex items-center gap-1.5 text-lg font-extrabold text-slate-900 dark:text-slate-50 hover:underline max-w-full mt-0.5"
            >
              <span className="truncate">{pick.player.nombre}</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 shrink-0" />
            </a>

            <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 flex-wrap mt-0.5">
              <span className="font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                {pick.player.posicion}
              </span>
              <span
                className={`font-semibold px-1.5 py-0.5 rounded ${
                  pick.player.estatus === 'Importado'
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                }`}
              >
                {pick.player.estatus}
              </span>
              <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                {originId && <TeamLogo teamId={originId} size="xs" />}
                {pick.player.equipo_origen}
              </span>
            </div>

            {statsLine && (
              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                {statsLine}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Cerrar anuncio"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 self-start"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
