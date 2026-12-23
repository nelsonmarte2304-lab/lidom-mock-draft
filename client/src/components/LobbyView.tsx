import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bot,
  Check,
  Clock,
  Copy,
  Crown,
  Download,
  Link2,
  ListFilter,
  Moon,
  Play,
  Sun,
  Users,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { LIDOM_ROUND_ORDER } from '../../../shared/rules';
import { getTeamNeedSummary } from '../../../shared/teamNeeds';
import { ALL_TEAM_IDS, LIDOM_TEAMS, Player, PlayerInput, RoomState, TeamId } from '../../../shared/types';
import { useTheme } from '../context/ThemeContext';
import { downloadRoomBackupJson } from '../utils/exportDraft';
import { PlayerPoolModal } from './PlayerPoolModal';
import { TeamLogo } from './TeamLogo';

interface LobbyViewProps {
  roomState: RoomState;
  clientId: string;
  isHost: boolean;
  onLeaveRoom: () => void;
  onNotify: (msg: string) => void;
  actions: {
    configureTeams: (teamIds: TeamId[]) => Promise<unknown>;
    claimTeam: (teamId: TeamId) => Promise<unknown>;
    releaseTeam: (teamId: TeamId) => Promise<unknown>;
    assignTeam: (teamId: TeamId, targetClientId: string | null) => Promise<unknown>;
    setTeamBot: (teamId: TeamId, isBot: boolean) => Promise<unknown>;
    setTimer: (durationSec: number | null) => Promise<unknown>;
    setAutoPick: (enabled: boolean) => Promise<unknown>;
    transferHost: (targetClientId: string) => Promise<unknown>;
    startDraft: () => Promise<unknown>;
    addPlayer: (p: PlayerInput) => Promise<unknown>;
    updatePlayer: (p: Player) => Promise<unknown>;
    deletePlayer: (id: string) => Promise<unknown>;
    importPlayers: (players: PlayerInput[], mode: 'append' | 'replace') => Promise<unknown>;
  };
}

const TIMER_OPTIONS: Array<{ label: string; value: number | null }> = [
  { label: '60s', value: 60 },
  { label: '90s', value: 90 },
  { label: '120s', value: 120 },
  { label: 'Sin límite', value: null },
];

export function LobbyView({
  roomState,
  clientId,
  isHost,
  onLeaveRoom,
  onNotify,
  actions,
}: LobbyViewProps) {
  const { theme, toggleTheme } = useTheme();
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [showOrder, setShowOrder] = useState(false);
  const [poolOpen, setPoolOpen] = useState(false);

  const shareUrl = `${window.location.origin}/sala/${roomState.code}`;

  const copyText = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      onNotify(type === 'code' ? 'Código copiado' : 'Enlace de invitación copiado');
      setTimeout(() => setCopiedType(null), 1800);
    } catch {
      onNotify('No se pudo copiar al portapapeles');
    }
  };

  const handleTeamChange = (seedIndex: number, newTeamId: TeamId) => {
    const current = roomState.teams.map((t) => t.teamId);
    const existingIdx = current.indexOf(newTeamId);
    if (existingIdx !== -1 && existingIdx !== seedIndex) {
      // Swap positions cleanly so no duplicates occur
      const temp = current[seedIndex];
      current[seedIndex] = newTeamId;
      current[existingIdx] = temp;
    } else {
      current[seedIndex] = newTeamId;
    }
    actions.configureTeams(current);
  };

  const handleMoveSeed = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= 4) return;
    const next = roomState.teams.map((t) => t.teamId);
    [next[index], next[target]] = [next[target], next[index]];
    actions.configureTeams(next);
  };

  const nativesCount = roomState.availablePlayers.filter((p) => p.estatus === 'Nativo').length;
  const importsCount = roomState.availablePlayers.filter((p) => p.estatus === 'Importado').length;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-12">
      <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onLeaveRoom}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              ← Salir
            </button>
            <span className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
            <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
              Lobby · Sala {roomState.code}
            </span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            aria-label="Cambiar tema"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-6 space-y-6">
        {/* Room code banner */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div>
            <div className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Código de Sala
            </div>
            <div className="flex items-center gap-3 mt-1">
              <span className="font-mono text-3xl font-bold tracking-widest text-slate-900 dark:text-slate-50">
                {roomState.code}
              </span>
              <span className="text-xs px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                {isHost ? 'Eres Comisionado (Host)' : 'Participante'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => copyText(roomState.code, 'code')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              {copiedType === 'code' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              Copiar código
            </button>
            <button
              type="button"
              onClick={() => copyText(shareUrl, 'link')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-sm font-medium hover:bg-slate-800 dark:hover:bg-slate-200"
            >
              {copiedType === 'link' ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
              Copiar enlace
            </button>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: 4 Teams & Order */}
          <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-slate-900 dark:text-slate-100">
                  Equipos Clasificados (1° al 4° Lugar)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Reclama un equipo para manejar sus picks. El Host puede controlar varios equipos o ajustar el 4° cupo.
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {roomState.teams.map((slot, idx) => {
                const team = LIDOM_TEAMS[slot.teamId];
                const owner = roomState.participants.find(
                  (p) => p.clientId === slot.ownerClientId,
                );
                const isMine = slot.ownerClientId === clientId;

                return (
                  <div
                    key={slot.seed}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-mono text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0">
                        {slot.seed}°
                      </span>
                      <TeamLogo teamId={slot.teamId} size="lg" />

                      {isHost ? (
                        <div className="flex items-center gap-2 flex-wrap">
                          <select
                            aria-label={`Equipo posición ${slot.seed}`}
                            value={slot.teamId}
                            onChange={(e) => handleTeamChange(idx, e.target.value as TeamId)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-900 dark:text-slate-100"
                          >
                            {ALL_TEAM_IDS.map((id) => (
                              <option key={id} value={id}>
                                {LIDOM_TEAMS[id].name} ({id})
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveSeed(idx, -1)}
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30"
                              title="Subir posición"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === 3}
                              onClick={() => handleMoveSeed(idx, 1)}
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30"
                              title="Bajar posición"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="truncate">
                          <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                            {team.name}{' '}
                            <span className="font-mono text-xs text-slate-500">
                              ({team.id})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Necesita: {getTeamNeedSummary(slot.teamId).label}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0 justify-end">
                      {isHost ? (
                        <select
                          aria-label={`Asignar ${team.name}`}
                          value={slot.isBot ? '__BOT__' : (slot.ownerClientId ?? '')}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '__BOT__') {
                              actions.setTeamBot(slot.teamId, true);
                            } else {
                              actions.assignTeam(slot.teamId, val ? val : null);
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          <option value="">Sin asignar (Host)</option>
                          <option value="__BOT__">🤖 Bot (CPU)</option>
                          {roomState.participants.map((p) => (
                            <option key={p.clientId} value={p.clientId}>
                              {p.name}
                              {p.clientId === clientId ? ' (Tú)' : ''}
                            </option>
                          ))}
                        </select>
                      ) : slot.isBot ? (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300">
                          <Bot className="w-3.5 h-3.5" />
                          Bot CPU
                        </span>
                      ) : isMine ? (
                        <button
                          type="button"
                          onClick={() => actions.releaseTeam(slot.teamId)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          Tuyo · Liberar
                        </button>
                      ) : owner ? (
                        <span className="px-3 py-1.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300">
                          {owner.name}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => actions.claimTeam(slot.teamId)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-medium hover:bg-slate-800 dark:hover:bg-slate-200"
                        >
                          Reclamar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Collapsible round order preview */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowOrder((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                {showOrder ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                Ver orden oficial de las 6 rondas
              </button>
              {showOrder && (
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {LIDOM_ROUND_ORDER.map((order, rIdx) => (
                    <div
                      key={rIdx}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                    >
                      <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Ronda {rIdx + 1}
                      </div>
                      <div className="flex items-center gap-1 flex-wrap font-mono text-slate-500 dark:text-slate-400">
                        {order.map((seed, sIdx) => {
                          const t = roomState.teams.find((x) => x.seed === seed);
                          return (
                            <span key={seed} className="inline-flex items-center gap-1">
                              {t ? (
                                <>
                                  <TeamLogo teamId={t.teamId} size="xs" />
                                  <span>{t.teamId}</span>
                                </>
                              ) : (
                                <span>{seed}°</span>
                              )}
                              {sIdx < order.length - 1 && <span className="text-slate-400">→</span>}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Right: Settings, Pool & Participants */}
          <div className="lg:col-span-5 space-y-6">
            {/* Timer & Players */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-5">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
                  <Clock className="w-4 h-4 text-slate-500" />
                  Reloj por Selección
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {TIMER_OPTIONS.map((opt) => {
                    const active = roomState.timer.durationSec === opt.value;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        disabled={!isHost}
                        onClick={() => actions.setTimer(opt.value)}
                        className={`py-2 px-2 rounded-xl text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
                            : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        } disabled:cursor-default`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <label className="mt-3 flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Auto-Pick al vencer el reloj
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Usa la cola privada del equipo o el mejor disponible
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!isHost}
                    checked={roomState.autoPickOnExpire}
                    onChange={(e) => actions.setAutoPick(e.target.checked)}
                    className="h-4 w-4 rounded accent-slate-900 dark:accent-slate-100"
                  />
                </label>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Jugadores Disponibles
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {roomState.availablePlayers.length} en total · {nativesCount} NAT / {importsCount} IMP
                  </div>
                </div>
                {isHost && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        downloadRoomBackupJson(roomState);
                        onNotify('Respaldo JSON descargado');
                      }}
                      title="Descargar respaldo JSON de la sala"
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPoolOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <ListFilter className="w-3.5 h-3.5" />
                      Editar / Cargar
                    </button>
                  </div>
                )}
              </div>

              {isHost ? (
                <button
                  type="button"
                  onClick={() => actions.startDraft()}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-sm transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Iniciar Mock Draft
                </button>
              ) : (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
                  Esperando a que el Comisionado inicie el draft...
                </div>
              )}
            </section>

            {/* Participants */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Users className="w-4 h-4 text-slate-500" />
                Conectados ({roomState.participants.length})
              </div>
              <div className="space-y-2">
                {roomState.participants.map((p) => {
                  const ownedTeams = roomState.teams
                    .filter((t) => t.ownerClientId === p.clientId)
                    .map((t) => t.teamId);

                  return (
                    <div
                      key={p.clientId}
                      className="flex items-center justify-between text-sm py-1.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            p.connected ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                          }`}
                        />
                        <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {p.name}
                          {p.clientId === clientId && (
                            <span className="ml-1 text-xs text-slate-400">(Tú)</span>
                          )}
                        </span>
                        {p.isHost && (
                          <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                            Host
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {isHost && p.clientId !== clientId && p.connected && (
                          <button
                            type="button"
                            onClick={() => actions.transferHost(p.clientId)}
                            title="Ceder control de Comisionado (Host)"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[10px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 mr-1"
                          >
                            <Crown className="w-3 h-3" />
                            Dar Host
                          </button>
                        )}
                        {ownedTeams.length > 0 ? (
                          ownedTeams.map((tid) => (
                            <span
                              key={tid}
                              className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded"
                              style={{
                                backgroundColor: LIDOM_TEAMS[tid].softBg,
                                color: LIDOM_TEAMS[tid].color,
                              }}
                            >
                              <TeamLogo teamId={tid} size="xs" />
                              {tid}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-slate-400">Espectador</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </main>

      <PlayerPoolModal
        open={poolOpen}
        onClose={() => setPoolOpen(false)}
        players={roomState.availablePlayers}
        onAddPlayer={actions.addPlayer}
        onUpdatePlayer={actions.updatePlayer}
        onDeletePlayer={actions.deletePlayer}
        onImportPlayers={actions.importPlayers}
      />
    </div>
  );
}
