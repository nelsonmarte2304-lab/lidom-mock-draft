import { useMemo, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Download,
  Monitor,
  Moon,
  RotateCcw,
  Share2,
  Smartphone,
  Sun,
  Trophy,
  Undo2,
} from 'lucide-react';
import { gradeDraft } from '../../../shared/grading';
import { LIDOM_TEAMS, RoomState, TeamId } from '../../../shared/types';
import { useTheme } from '../context/ThemeContext';
import {
  downloadDraftImage,
  downloadDraftStory,
  formatDraftForWhatsApp,
  shareDraftImage,
  shareDraftStory,
} from '../utils/exportDraft';
import { DraftBoardPanel } from './DraftBoardPanel';
import { TeamLogo } from './TeamLogo';
import { TeamSummaryPanel } from './TeamSummaryPanel';

interface DraftSummaryViewProps {
  roomState: RoomState;
  isHost: boolean;
  onNotify: (msg: string) => void;
  onToggleTvMode: () => void;
  onUndoLastPick: () => Promise<unknown>;
  onResetDraft: () => Promise<unknown>;
}

export function DraftSummaryView({
  roomState,
  isHost,
  onNotify,
  onToggleTvMode,
  onUndoLastPick,
  onResetDraft,
}: DraftSummaryViewProps) {
  const { theme, toggleTheme } = useTheme();
  const [textFormat, setTextFormat] = useState<'rounds' | 'teams'>('rounds');
  const [storyTeam, setStoryTeam] = useState<'ALL' | TeamId>('ALL');
  const [copied, setCopied] = useState(false);
  const [busyImg, setBusyImg] = useState(false);

  const whatsappText = formatDraftForWhatsApp(roomState, textFormat);
  const rankings = useMemo(() => gradeDraft(roomState), [roomState]);

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(whatsappText);
      setCopied(true);
      onNotify('Resumen copiado para pegar en WhatsApp');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('No se pudo copiar el texto');
    }
  };

  const handleDownloadImage = async () => {
    setBusyImg(true);
    try {
      await downloadDraftImage(roomState);
      onNotify('Tablero PNG descargado');
    } catch {
      onNotify('Error al generar la imagen');
    } finally {
      setBusyImg(false);
    }
  };

  const handleShareImage = async () => {
    setBusyImg(true);
    try {
      const mode = await shareDraftImage(roomState);
      onNotify(
        mode === 'shared'
          ? 'Tablero listo para compartir'
          : 'Tablero PNG descargado para WhatsApp',
      );
    } catch {
      onNotify('No se pudo compartir la imagen');
    } finally {
      setBusyImg(false);
    }
  };

  const handleDownloadStory = async () => {
    setBusyImg(true);
    try {
      await downloadDraftStory(roomState, storyTeam);
      onNotify('Historia vertical PNG descargada');
    } catch {
      onNotify('Error al generar la historia');
    } finally {
      setBusyImg(false);
    }
  };

  const handleShareStory = async () => {
    setBusyImg(true);
    try {
      const mode = await shareDraftStory(roomState, storyTeam);
      onNotify(
        mode === 'shared'
          ? 'Historia lista para compartir'
          : 'Historia vertical PNG descargada',
      );
    } catch {
      onNotify('No se pudo compartir la historia');
    } finally {
      setBusyImg(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-12">
      <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-amber-500" />
            <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
              Mock Draft Completado · Sala {roomState.code}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTvMode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Monitor className="w-3.5 h-3.5" />
              Modo TV
            </button>
            {isHost && (
              <>
                <button
                  type="button"
                  onClick={onUndoLastPick}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Deshacer #24
                </button>
                <button
                  type="button"
                  onClick={onResetDraft}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Nuevo Draft
                </button>
              </>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              aria-label="Cambiar tema"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
        {/* Export Banner */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
                ¡Las 24 Selecciones Completadas!
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Comparte los resultados oficiales del Mock Draft LIDOM 2026-2027 por WhatsApp en texto, tablero o historia vertical.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-950">
                <button
                  type="button"
                  onClick={() => setTextFormat('rounds')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium ${
                    textFormat === 'rounds'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  Por Ronda
                </button>
                <button
                  type="button"
                  onClick={() => setTextFormat('teams')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium ${
                    textFormat === 'teams'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  Por Equipo
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyText}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copiado' : 'Copiar para WhatsApp'}
              </button>

              <button
                type="button"
                disabled={busyImg}
                onClick={handleDownloadImage}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                <Download className="w-4 h-4" />
                Tablero PNG
              </button>

              <button
                type="button"
                disabled={busyImg}
                onClick={handleShareImage}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-sm font-medium hover:bg-slate-800 dark:hover:bg-slate-200"
              >
                <Share2 className="w-4 h-4" />
                Compartir
              </button>
            </div>
          </div>

          {/* Vertical Story 1080x1920 */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <Smartphone className="w-4 h-4 text-slate-500" />
              <span className="font-semibold">Historia Vertical (1080×1920)</span>
              <span className="text-slate-400 hidden sm:inline">para Estados de WhatsApp / Instagram</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Equipo para historia vertical"
                value={storyTeam}
                onChange={(e) => setStoryTeam(e.target.value as 'ALL' | TeamId)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
              >
                <option value="ALL">Resumen 4 Equipos</option>
                {roomState.teams.map((slot) => (
                  <option key={slot.teamId} value={slot.teamId}>
                    Solo {LIDOM_TEAMS[slot.teamId].name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={busyImg}
                onClick={handleDownloadStory}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar Historia
              </button>

              <button
                type="button"
                disabled={busyImg}
                onClick={handleShareStory}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-medium hover:bg-slate-800 dark:hover:bg-slate-200"
              >
                <Share2 className="w-3.5 h-3.5" />
                Compartir Historia
              </button>
            </div>
          </div>
        </section>

        {/* Ranking & Grades Section */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-500" />
              <div>
                <h2 className="font-bold text-base text-slate-900 dark:text-slate-50">
                  Ranking del Mock Draft (1° al 4° Lugar)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Calculado según producción real 2026-27 (50%), balance de roster (25%) y valor por ronda (25%).
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {rankings.map((entry) => {
              const team = LIDOM_TEAMS[entry.teamId];
              const slot = roomState.teams.find((t) => t.teamId === entry.teamId);
              const owner = roomState.participants.find(
                (p) => p.clientId === slot?.ownerClientId,
              );
              const isFirst = entry.rank === 1;
              const gradePositive = entry.grade.startsWith('A');
              const gradeMid = entry.grade.startsWith('B');

              return (
                <div
                  key={entry.teamId}
                  className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                    isFirst
                      ? 'border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TeamLogo teamId={entry.teamId} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-xs font-extrabold px-1.5 py-0.5 rounded ${
                              isFirst
                                ? 'bg-amber-200 text-amber-900 dark:bg-amber-900 dark:text-amber-100'
                                : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {entry.rank}°
                          </span>
                          <span className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                            {team.shortName}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {slot?.isBot ? 'Bot CPU' : owner?.name ?? 'Comisionado'}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`inline-block font-mono text-base font-extrabold px-2 py-0.5 rounded-lg ${
                          gradePositive
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : gradeMid
                              ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        }`}
                      >
                        {entry.grade}
                      </span>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {entry.score}/100
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {entry.verdict}
                  </p>

                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    <span>WAR: {entry.totalWar >= 0 ? '+' : ''}{entry.totalWar.toFixed(1)}</span>
                    <span>Prod {entry.productionScore}</span>
                    <span>Bal {entry.balanceScore}</span>
                    <span>Val {entry.valueScore}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8">
            <DraftBoardPanel roomState={roomState} />
          </div>
          <div className="lg:col-span-4">
            <TeamSummaryPanel roomState={roomState} />
          </div>
        </div>
      </main>
    </div>
  );
}
