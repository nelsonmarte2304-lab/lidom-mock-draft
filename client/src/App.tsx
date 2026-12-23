import { useMemo } from 'react';
import { DraftRoomView } from './components/DraftRoomView';
import { DraftSummaryView } from './components/DraftSummaryView';
import { HomeView } from './components/HomeView';
import { LobbyView } from './components/LobbyView';
import { PickAnnouncementOverlay } from './components/PickAnnouncementOverlay';
import { TvBoardView } from './components/TvBoardView';
import { useDraftRoom } from './hooks/useDraftRoom';

function extractCodeFromPath(): string {
  const match = window.location.pathname.match(/\/sala\/([A-Za-z0-9]{4,8})/i);
  return match ? match[1].toUpperCase() : '';
}

export default function App() {
  const initialCode = useMemo(() => extractCodeFromPath(), []);
  const {
    clientId,
    connected,
    roomState,
    remainingSec,
    toasts,
    queue,
    toggleQueue,
    moveQueue,
    muted,
    toggleMute,
    announcementsEnabled,
    toggleAnnouncements,
    activeAnnouncement,
    dismissAnnouncement,
    tvMode,
    toggleTvMode,
    isHost,
    currentSlot,
    canPickNow,
    createRoom,
    joinRoom,
    restoreRoom,
    leaveRoom,
    pushToast,
    actions,
  } = useDraftRoom();

  const notify = (msg: string) => pushToast('system', msg);

  const copyTvLink = async () => {
    if (!roomState) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/sala/${roomState.code}?tv=1`);
      notify('Enlace Modo TV copiado');
    } catch {
      notify('No se pudo copiar el enlace TV');
    }
  };

  const inTvView =
    tvMode &&
    roomState &&
    (roomState.phase === 'DRAFTING' || roomState.phase === 'COMPLETED');

  return (
    <>
      {!roomState && (
        <HomeView
          initialCode={initialCode}
          connected={connected}
          onCreateRoom={createRoom}
          onJoinRoom={joinRoom}
          onRestoreRoom={restoreRoom}
          onNotify={notify}
        />
      )}

      {roomState && roomState.phase === 'LOBBY' && (
        <LobbyView
          roomState={roomState}
          clientId={clientId}
          isHost={isHost}
          onLeaveRoom={leaveRoom}
          onNotify={notify}
          actions={actions}
        />
      )}

      {inTvView && roomState && (
        <TvBoardView
          roomState={roomState}
          currentSlot={currentSlot}
          remainingSec={remainingSec}
          onExitTvMode={toggleTvMode}
          onCopyTvLink={copyTvLink}
        />
      )}

      {!inTvView && roomState && roomState.phase === 'DRAFTING' && (
        <DraftRoomView
          roomState={roomState}
          clientId={clientId}
          currentSlot={currentSlot}
          remainingSec={remainingSec}
          canPickNow={canPickNow}
          isHost={isHost}
          muted={muted}
          announcementsEnabled={announcementsEnabled}
          queue={queue}
          onToggleQueue={toggleQueue}
          onMoveQueue={moveQueue}
          onToggleMute={toggleMute}
          onToggleAnnouncements={toggleAnnouncements}
          onToggleTvMode={toggleTvMode}
          onNotify={notify}
          actions={actions}
        />
      )}

      {!inTvView && roomState && roomState.phase === 'COMPLETED' && (
        <DraftSummaryView
          roomState={roomState}
          isHost={isHost}
          onNotify={notify}
          onToggleTvMode={toggleTvMode}
          onUndoLastPick={actions.undoPick}
          onResetDraft={actions.resetDraft}
        />
      )}

      {/* Live Pick Broadcast Overlay */}
      {roomState?.phase === 'DRAFTING' && (
        <PickAnnouncementOverlay
          pick={activeAnnouncement}
          onDismiss={dismissAnnouncement}
        />
      )}

      {/* Toast stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-4 py-2.5 rounded-xl border shadow-lg text-xs font-medium backdrop-blur pointer-events-auto ${
                t.type === 'error'
                  ? 'bg-red-50/95 border-red-200 text-red-800 dark:bg-red-950/95 dark:border-red-800 dark:text-red-200'
                  : t.type === 'timer'
                    ? 'bg-amber-50/95 border-amber-200 text-amber-900 dark:bg-amber-950/95 dark:border-amber-800 dark:text-amber-200'
                    : 'bg-white/95 border-slate-200 text-slate-800 dark:bg-slate-900/95 dark:border-slate-700 dark:text-slate-100'
              }`}
            >
              {t.message}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
