import { useState } from 'react';
import { LayoutGrid, List, Users } from 'lucide-react';
import { DraftSlot, Player, PlayerInput, RoomState, TeamId } from '../../../shared/types';
import { AvailablePlayersPanel } from './AvailablePlayersPanel';
import { DraftBoardPanel } from './DraftBoardPanel';
import { PlayerPoolModal } from './PlayerPoolModal';
import { TeamSummaryPanel } from './TeamSummaryPanel';
import { TopDraftBar } from './TopDraftBar';

interface DraftRoomViewProps {
  roomState: RoomState;
  clientId: string;
  currentSlot: DraftSlot | null;
  remainingSec: number;
  canPickNow: boolean;
  isHost: boolean;
  muted: boolean;
  announcementsEnabled: boolean;
  queue: string[];
  onToggleQueue: (playerId: string) => void;
  onMoveQueue: (playerId: string, delta: -1 | 1) => void;
  onToggleMute: () => void;
  onToggleAnnouncements: () => void;
  onToggleTvMode: () => void;
  onNotify: (msg: string) => void;
  actions: {
    makePick: (playerId: string) => Promise<unknown>;
    passTurn: () => Promise<unknown>;
    undoPick: () => Promise<unknown>;
    pauseTimer: () => Promise<unknown>;
    resumeTimer: () => Promise<unknown>;
    resetTimer: () => Promise<unknown>;
    setAutoPick: (enabled: boolean) => Promise<unknown>;
    setTeamBot: (teamId: TeamId, isBot: boolean) => Promise<unknown>;
    transferHost: (targetClientId: string) => Promise<unknown>;
    addPlayer: (p: PlayerInput) => Promise<unknown>;
    updatePlayer: (p: Player) => Promise<unknown>;
    deletePlayer: (id: string) => Promise<unknown>;
    importPlayers: (players: PlayerInput[], mode: 'append' | 'replace') => Promise<unknown>;
  };
}

export function DraftRoomView({
  roomState,
  clientId,
  currentSlot,
  remainingSec,
  canPickNow,
  isHost,
  muted,
  announcementsEnabled,
  queue,
  onToggleQueue,
  onMoveQueue,
  onToggleMute,
  onToggleAnnouncements,
  onToggleTvMode,
  onNotify,
  actions,
}: DraftRoomViewProps) {
  const [mobileTab, setMobileTab] = useState<'players' | 'board' | 'teams'>('players');
  const [poolOpen, setPoolOpen] = useState(false);

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/sala/${roomState.code}`);
      onNotify('Enlace de invitación copiado');
    } catch {
      onNotify('No se pudo copiar el enlace');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <TopDraftBar
        roomState={roomState}
        clientId={clientId}
        currentSlot={currentSlot}
        remainingSec={remainingSec}
        canPickNow={canPickNow}
        isHost={isHost}
        muted={muted}
        announcementsEnabled={announcementsEnabled}
        onToggleMute={onToggleMute}
        onToggleAnnouncements={onToggleAnnouncements}
        onToggleTvMode={onToggleTvMode}
        onCopyInvite={copyInvite}
        onOpenPool={() => setPoolOpen(true)}
        onNotify={onNotify}
        actions={actions}
      />

      {/* Mobile Tabs */}
      <div className="lg:hidden sticky top-[106px] z-20 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 py-2 grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => setMobileTab('players')}
          className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
            mobileTab === 'players'
              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
              : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800'
          }`}
        >
          <List className="w-3.5 h-3.5" />
          Disponibles
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('board')}
          className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
            mobileTab === 'board'
              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
              : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800'
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          Tablero
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('teams')}
          className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
            mobileTab === 'teams'
              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
              : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Equipos
        </button>
      </div>

      {/* Main 3-column Desktop / Tabbed Mobile */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto p-3 sm:p-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:h-[calc(100vh-145px)]">
          <div
            className={`lg:col-span-4 lg:h-full min-h-[480px] ${
              mobileTab === 'players' ? 'block' : 'hidden lg:block'
            }`}
          >
            <AvailablePlayersPanel
              roomState={roomState}
              currentSlot={currentSlot}
              canPickNow={canPickNow}
              queue={queue}
              onToggleQueue={onToggleQueue}
              onMoveQueue={onMoveQueue}
              onSelectPlayer={actions.makePick}
            />
          </div>

          <div
            className={`lg:col-span-5 lg:h-full min-h-[480px] ${
              mobileTab === 'board' ? 'block' : 'hidden lg:block'
            }`}
          >
            <DraftBoardPanel roomState={roomState} />
          </div>

          <div
            className={`lg:col-span-3 lg:h-full min-h-[480px] ${
              mobileTab === 'teams' ? 'block' : 'hidden lg:block'
            }`}
          >
            <TeamSummaryPanel roomState={roomState} />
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
