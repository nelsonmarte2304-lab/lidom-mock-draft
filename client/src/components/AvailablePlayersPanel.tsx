import { useMemo, useState } from 'react';
import { AlertTriangle, Check, Search, X } from 'lucide-react';
import { getTeamCounts, normalizeSearchText } from '../../../shared/rules';
import {
  DraftSlot,
  LIDOM_TEAMS,
  Player,
  PlayerPosition,
  PlayerStatus,
  RoomState,
} from '../../../shared/types';
import { TeamLogo, resolveOriginTeamId } from './TeamLogo';

interface AvailablePlayersPanelProps {
  roomState: RoomState;
  currentSlot: DraftSlot | null;
  canPickNow: boolean;
  onSelectPlayer: (playerId: string) => Promise<unknown>;
}

const POSITIONS: Array<'ALL' | PlayerPosition> = ['ALL', 'P', 'C', 'INF', 'OF'];
const STATUSES: Array<'ALL' | PlayerStatus> = ['ALL', 'Nativo', 'Importado'];

export function AvailablePlayersPanel({
  roomState,
  currentSlot,
  canPickNow,
  onSelectPlayer,
}: AvailablePlayersPanelProps) {
  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState<'ALL' | PlayerPosition>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PlayerStatus>('ALL');
  const [originFilter, setOriginFilter] = useState<string>('ALL');
  const [confirmPlayer, setConfirmPlayer] = useState<Player | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const originTeams = useMemo(() => {
    const set = new Set<string>();
    for (const p of roomState.availablePlayers) {
      if (p.equipo_origen) set.add(p.equipo_origen);
    }
    return Array.from(set).sort();
  }, [roomState.availablePlayers]);

  const activeTeamCounts = useMemo(() => {
    if (!currentSlot) return null;
    return getTeamCounts(roomState.picks, currentSlot.teamId);
  }, [currentSlot, roomState.picks]);

  const importLimitReached = Boolean(activeTeamCounts?.importLimitReached);
  const activeTeamName = currentSlot ? LIDOM_TEAMS[currentSlot.teamId].name : '';

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search);
    return roomState.availablePlayers.filter((p) => {
      if (posFilter !== 'ALL' && p.posicion !== posFilter) return false;
      if (statusFilter !== 'ALL' && p.estatus !== statusFilter) return false;
      if (originFilter !== 'ALL' && p.equipo_origen !== originFilter) return false;
      if (q && !normalizeSearchText(p.nombre).includes(q)) return false;
      return true;
    });
  }, [roomState.availablePlayers, search, posFilter, statusFilter, originFilter]);

  const handleConfirm = async () => {
    if (!confirmPlayer) return;
    setSubmitting(true);
    await onSelectPlayer(confirmPlayer.id);
    setSubmitting(false);
    setConfirmPlayer(null);
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm flex flex-col overflow-hidden h-full">
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
            Jugadores Disponibles ({filtered.length})
          </h2>
          {!canPickNow && currentSlot && (
            <span className="text-[11px] text-slate-400">
              Turno de {LIDOM_TEAMS[currentSlot.teamId].shortName}
            </span>
          )}
        </div>

        {importLimitReached && currentSlot && (
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>{activeTeamName}</strong> alcanzó el límite de <strong>3 importados</strong>. Solo puede seleccionar jugadores <strong>Nativos</strong>.
            </span>
          </div>
        )}

        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar jugador por nombre..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400"
          />
        </div>

        {/* Position & Status filters */}
        <div className="flex flex-wrap items-center gap-1.5">
          {POSITIONS.map((pos) => (
            <button
              key={pos}
              type="button"
              onClick={() => setPosFilter(pos)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                posFilter === pos
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {pos === 'ALL' ? 'Todos' : pos}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            {STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                  statusFilter === st
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {st === 'ALL' ? 'NAT / IMP' : st}
              </button>
            ))}
          </div>

          <select
            aria-label="Filtrar por equipo de origen"
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value)}
            className="ml-auto px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-300"
          >
            <option value="ALL">Todos los equipos</option>
            {originTeams.map((eq) => (
              <option key={eq} value={eq}>
                {eq}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Player rows */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No hay jugadores disponibles con estos filtros.
          </div>
        ) : (
          filtered.map((player) => {
            const blockedByImportLimit =
              importLimitReached && player.estatus === 'Importado';
            const disabled = !canPickNow || blockedByImportLimit;
            const originId = resolveOriginTeamId(player.equipo_origen);

            return (
              <div
                key={player.id}
                className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                  blockedByImportLimit
                    ? 'opacity-50 bg-slate-50/50 dark:bg-slate-950/30'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                      {player.nombre}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                      {player.posicion}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[11px] font-semibold shrink-0 ${
                        player.estatus === 'Importado'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                      }`}
                    >
                      {player.estatus === 'Importado' ? 'IMP' : 'NAT'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {originId && <TeamLogo teamId={originId} size="xs" />}
                    <span className="truncate">{player.equipo_origen}</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setConfirmPlayer(player)}
                  className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    blockedByImportLimit
                      ? 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500 cursor-not-allowed'
                      : canPickNow
                        ? 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200'
                        : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {blockedByImportLimit ? 'Máx. 3 IMP' : 'Seleccionar'}
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Quick Confirm Dialog */}
      {confirmPlayer && currentSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Confirmar Selección · Pick #{currentSlot.overallPick}
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50 mt-1">
                {confirmPlayer.nombre}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                {confirmPlayer.posicion} · {confirmPlayer.equipo_origen} ·{' '}
                <strong>{confirmPlayer.estatus}</strong>
              </p>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <TeamLogo teamId={currentSlot.teamId} size="md" />
                <span>
                  Para: <strong className="text-slate-900 dark:text-slate-100">{LIDOM_TEAMS[currentSlot.teamId].name}</strong>
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmPlayer(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
                Cancelar
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirm}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
              >
                <Check className="w-4 h-4" />
                {submitting ? 'Enviando...' : 'Confirmar Pick'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
