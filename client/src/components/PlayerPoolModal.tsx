import { useMemo, useState } from 'react';
import {
  Edit2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
  Check,
  AlertCircle,
} from 'lucide-react';
import { parsePlayersInput } from '../../../shared/parser';
import { normalizeSearchText } from '../../../shared/rules';
import { Player, PlayerInput, PlayerPosition, PlayerStatus } from '../../../shared/types';

interface PlayerPoolModalProps {
  open: boolean;
  onClose: () => void;
  players: Player[];
  onAddPlayer: (player: PlayerInput) => Promise<unknown>;
  onUpdatePlayer: (player: Player) => Promise<unknown>;
  onDeletePlayer: (playerId: string) => Promise<unknown>;
  onImportPlayers: (players: PlayerInput[], mode: 'append' | 'replace') => Promise<unknown>;
}

export function PlayerPoolModal({
  open,
  onClose,
  players,
  onAddPlayer,
  onUpdatePlayer,
  onDeletePlayer,
  onImportPlayers,
}: PlayerPoolModalProps) {
  const [tab, setTab] = useState<'list' | 'manual' | 'import'>('list');
  const [search, setSearch] = useState('');

  // Manual form
  const [nombre, setNombre] = useState('');
  const [posicion, setPosicion] = useState<PlayerPosition>('INF');
  const [equipoOrigen, setEquipoOrigen] = useState('Toros del Este');
  const [estatus, setEstatus] = useState<PlayerStatus>('Nativo');

  // Edit inline
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Player | null>(null);

  // Import form
  const [rawImport, setRawImport] = useState('');
  const [importMode, setImportMode] = useState<'append' | 'replace'>('replace');

  const parsedPreview = useMemo(() => {
    if (!rawImport.trim()) return { players: [], errors: [] };
    return parsePlayersInput(rawImport);
  }, [rawImport]);

  const filteredPlayers = useMemo(() => {
    const q = normalizeSearchText(search);
    if (!q) return players;
    return players.filter(
      (p) =>
        normalizeSearchText(p.nombre).includes(q) ||
        normalizeSearchText(p.equipo_origen).includes(q) ||
        p.posicion.toLowerCase().includes(q),
    );
  }, [players, search]);

  if (!open) return null;

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    await onAddPlayer({
      nombre: nombre.trim(),
      posicion,
      equipo_origen: equipoOrigen.trim() || 'Por definir',
      estatus,
    });
    setNombre('');
    setTab('list');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawImport(reader.result);
      }
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleImportSubmit = async () => {
    if (parsedPreview.players.length === 0) return;
    await onImportPlayers(parsedPreview.players, importMode);
    setRawImport('');
    setTab('list');
  };

  const startEdit = (player: Player) => {
    setEditingId(player.id);
    setEditDraft({ ...player });
  };

  const saveEdit = async () => {
    if (!editDraft) return;
    await onUpdatePlayer(editDraft);
    setEditingId(null);
    setEditDraft(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-slate-900 dark:text-slate-100">
              Pool de Jugadores Disponibles ({players.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Agrega, edita o importa listas en CSV / texto / JSON en tiempo real.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-800 flex gap-2">
          <button
            type="button"
            onClick={() => setTab('list')}
            className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === 'list'
                ? 'border-slate-900 text-slate-900 dark:border-slate-100 dark:text-slate-100'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
            }`}
          >
            Lista actual ({players.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('manual')}
            className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === 'manual'
                ? 'border-slate-900 text-slate-900 dark:border-slate-100 dark:text-slate-100'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
            }`}
          >
            Agregar manual
          </button>
          <button
            type="button"
            onClick={() => setTab('import')}
            className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === 'import'
                ? 'border-slate-900 text-slate-900 dark:border-slate-100 dark:text-slate-100'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
            }`}
          >
            Pegar texto / CSV
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'list' && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por nombre, posición o equipo..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400"
                />
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {filteredPlayers.length === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-500">
                    No hay jugadores que coincidan.
                  </p>
                ) : (
                  filteredPlayers.map((player) => {
                    const isEditing = editingId === player.id && editDraft;
                    return (
                      <div
                        key={player.id}
                        className="p-3 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2"
                      >
                        {isEditing ? (
                          <div className="flex-1 grid grid-cols-1 sm:grid-cols-4 gap-2">
                            <input
                              type="text"
                              value={editDraft.nombre}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, nombre: e.target.value })
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                            />
                            <select
                              value={editDraft.posicion}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  posicion: e.target.value as PlayerPosition,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                            >
                              <option value="P">P</option>
                              <option value="C">C</option>
                              <option value="INF">INF</option>
                              <option value="OF">OF</option>
                            </select>
                            <input
                              type="text"
                              value={editDraft.equipo_origen}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  equipo_origen: e.target.value,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                            />
                            <select
                              value={editDraft.estatus}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  estatus: e.target.value as PlayerStatus,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                            >
                              <option value="Nativo">Nativo</option>
                              <option value="Importado">Importado</option>
                            </select>
                          </div>
                        ) : (
                          <div>
                            <div className="font-medium text-sm text-slate-900 dark:text-slate-100">
                              {player.nombre}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {player.posicion} · {player.equipo_origen} ·{' '}
                              <span
                                className={
                                  player.estatus === 'Importado'
                                    ? 'text-amber-600 dark:text-amber-400 font-medium'
                                    : 'text-emerald-600 dark:text-emerald-400 font-medium'
                                }
                              >
                                {player.estatus}
                              </span>
                            </div>
                          </div>
                        )}

                        <div className="flex items-center gap-1">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                onClick={saveEdit}
                                className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                                title="Guardar"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditDraft(null);
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                                title="Cancelar"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => startEdit(player)}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                                title="Editar"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeletePlayer(player.id)}
                                className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                                title="Eliminar"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {tab === 'manual' && (
            <form onSubmit={handleManualSubmit} className="space-y-4 max-w-lg">
              <div>
                <label className="block text-sm font-medium mb-1">Nombre completo</label>
                <input
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Ronny Simón"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Posición</label>
                  <select
                    value={posicion}
                    onChange={(e) => setPosicion(e.target.value as PlayerPosition)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    <option value="P">P (Lanzador)</option>
                    <option value="C">C (Receptor)</option>
                    <option value="INF">INF (Infielder)</option>
                    <option value="OF">OF (Jardinero)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Estatus</label>
                  <select
                    value={estatus}
                    onChange={(e) => setEstatus(e.target.value as PlayerStatus)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    <option value="Nativo">Nativo</option>
                    <option value="Importado">Importado</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Equipo de origen</label>
                <input
                  type="text"
                  value={equipoOrigen}
                  onChange={(e) => setEquipoOrigen(e.target.value)}
                  placeholder="Ej. Toros del Este o Gigantes del Cibao"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-sm font-medium hover:bg-slate-800 dark:hover:bg-slate-200"
              >
                <Plus className="w-4 h-4" />
                Agregar jugador
              </button>
            </form>
          )}

          {tab === 'import' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pega una línea por jugador: <code className="font-mono">Nombre, Posición, Equipo, Estatus</code> (acepta CSV, Excel/Tabs o JSON).
                </p>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  <Upload className="w-3.5 h-3.5" />
                  Subir CSV/TXT
                  <input
                    type="file"
                    accept=".csv,.txt,.json"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <textarea
                rows={7}
                value={rawImport}
                onChange={(e) => setRawImport(e.target.value)}
                placeholder={`Ejemplo:\nRonny Simón, INF, Toros del Este, Nativo\nTroy Johnston, INF, Toros del Este, Importado\nNabil Crismatt, P, Gigantes del Cibao, Importado`}
                className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400"
              />

              {parsedPreview.errors.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4" />
                    Advertencias ({parsedPreview.errors.length})
                  </div>
                  {parsedPreview.errors.slice(0, 4).map((err, i) => (
                    <div key={i}>• {err}</div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-3 text-sm">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                    />
                    Reemplazar lista disponible
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'append'}
                      onChange={() => setImportMode('append')}
                    />
                    Agregar a la actual
                  </label>
                </div>

                <button
                  type="button"
                  disabled={parsedPreview.players.length === 0}
                  onClick={handleImportSubmit}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-sm font-medium disabled:opacity-40"
                >
                  Importar {parsedPreview.players.length} jugadores
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
