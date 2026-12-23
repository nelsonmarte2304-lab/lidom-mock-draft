import { useMemo, useState } from 'react';
import { Moon, Sun, Users, ShieldCheck, Clock, ArrowRight, RotateCcw, Upload } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { getLocalRoomBackup, getSavedUserName } from '../hooks/useDraftRoom';
import { ALL_TEAM_IDS, RoomState } from '../../../shared/types';
import { TeamLogo } from './TeamLogo';

interface HomeViewProps {
  initialCode?: string;
  connected: boolean;
  onCreateRoom: (name: string) => Promise<unknown>;
  onJoinRoom: (code: string, name: string) => Promise<unknown>;
  onRestoreRoom: (name: string, backup: RoomState) => Promise<unknown>;
  onNotify: (msg: string) => void;
}

export function HomeView({
  initialCode = '',
  connected,
  onCreateRoom,
  onJoinRoom,
  onRestoreRoom,
  onNotify,
}: HomeViewProps) {
  const { theme, toggleTheme } = useTheme();
  const [name, setName] = useState(() => getSavedUserName());
  const [joinCode, setJoinCode] = useState(initialCode.toUpperCase());
  const [busy, setBusy] = useState<'create' | 'join' | 'restore' | null>(null);
  const localBackup = useMemo(() => getLocalRoomBackup(), []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy('create');
    await onCreateRoom(name.trim());
    setBusy(null);
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !joinCode.trim()) return;
    setBusy('join');
    await onJoinRoom(joinCode.trim().toUpperCase(), name.trim());
    setBusy(null);
  };

  const handleRestoreLocal = async () => {
    if (!localBackup) return;
    setBusy('restore');
    await onRestoreRoom(name.trim() || 'Comisionado', localBackup);
    setBusy(null);
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as RoomState;
        setBusy('restore');
        await onRestoreRoom(name.trim() || 'Comisionado', parsed);
        setBusy(null);
      } catch {
        onNotify('Archivo de respaldo JSON inválido');
      }
    };
    reader.readAsText(file, 'UTF-8');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <header className="w-full border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/logos/LIDOM.jpg"
              alt="LIDOM"
              className="h-9 w-auto rounded-lg object-contain bg-white px-1.5 py-0.5 border border-slate-200 dark:border-slate-700 shadow-sm"
            />
            <div>
              <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                Mock Draft LIDOM
              </span>
              <span className="ml-2 text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
                Reingreso 2026-2027
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border ${
                connected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-400'
                  : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-400'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  connected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
                }`}
              />
              {connected ? 'En línea' : 'Conectando...'}
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Cambiar tema"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8 sm:py-12 flex flex-col justify-center">
        <div className="max-w-2xl mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium mb-4">
            Temporada 2026-2027 · Reglas Oficiales de Reingreso
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mb-3">
            Draft de Reingreso LIDOM en Tiempo Real
          </h1>
          <p className="text-slate-600 dark:text-slate-400 text-base leading-relaxed">
            Crea una sala privada, comparte el código con tus amigos y realiza el mock draft
            oficial de 6 rondas con reloj sincronizado y control automático de Nativos e Importados.
          </p>
          <div className="mt-4 flex items-center gap-2.5 flex-wrap">
            {ALL_TEAM_IDS.map((teamId) => (
              <TeamLogo key={teamId} teamId={teamId} size="md" />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Forms */}
          <div className="md:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
            <div>
              <label
                htmlFor="user-name"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Tu nombre o apodo
              </label>
              <input
                id="user-name"
                type="text"
                maxLength={32}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Carlos (Comisionado)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              {/* Create */}
              <form onSubmit={handleCreate} className="flex flex-col justify-between p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <div>
                  <h2 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                    Nueva Sala
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                    Serás el Comisionado (Host) y podrás configurar equipos, reloj y jugadores.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={!name.trim() || !connected || busy !== null}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium text-sm hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {busy === 'create' ? 'Creando...' : 'Crear Sala'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {/* Join */}
              <form onSubmit={handleJoin} className="flex flex-col justify-between p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <div>
                  <h2 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                    Unirse con Código
                  </h2>
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="Ej. LD4K9"
                    className="w-full mt-2 mb-3 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-sm uppercase tracking-widest placeholder:normal-case placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!name.trim() || joinCode.trim().length < 4 || !connected || busy !== null}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium text-sm hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {busy === 'join' ? 'Entrando...' : 'Entrar a Sala'}
                </button>
              </form>
            </div>

            {/* Backup Restore */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                ¿Se pausó un draft anterior?
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {localBackup && (
                  <button
                    type="button"
                    disabled={!connected || busy !== null}
                    onClick={handleRestoreLocal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restaurar Sala {localBackup.code} ({localBackup.picks.length}/24)
                  </button>
                )}
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  <Upload className="w-3.5 h-3.5" />
                  Subir respaldo JSON
                  <input
                    type="file"
                    accept=".json"
                    onChange={handleRestoreFile}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Rules card */}
          <div className="md:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Reglamento Oficial Implementado
            </h3>
            <ul className="space-y-3.5 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex items-start gap-3">
                <Users className="w-4 h-4 mt-0.5 text-slate-500 shrink-0" />
                <div>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    6 Rondas · 24 Selecciones
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Orden oficial por ronda: R1 (1-2-3-4), R2 (2-1-4-3), R3 (3-4-1-2), R4 (4-3-2-1), R5 (1-2-3-4), R6 (2-1-4-3).
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 mt-0.5 text-slate-500 shrink-0" />
                <div>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    Máximo 3 Importados / Mínimo 3 Nativos
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Bloqueo automático cuando una franquicia alcanza 3 jugadores importados.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <Clock className="w-4 h-4 mt-0.5 text-slate-500 shrink-0" />
                <div>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    Reloj Sincronizado y Controles de Host
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Pausa, reinicio, deshacer pick (Undo), pasar turno y exportación lista para WhatsApp.
                  </p>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
}
