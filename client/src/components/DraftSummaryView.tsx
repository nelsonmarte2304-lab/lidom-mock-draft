import { useState } from 'react';
import {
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
