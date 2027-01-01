import { MAX_PLAYERS, MIN_PLAYERS } from '@game/shared';
import { useSyncExternalStore } from 'react';
import { socket } from './socket.ts';

function subscribe(onChange: () => void) {
  socket.on('connect', onChange);
  socket.on('disconnect', onChange);
  return () => {
    socket.off('connect', onChange);
    socket.off('disconnect', onChange);
  };
}

export function App() {
  const connected = useSyncExternalStore(subscribe, () => socket.connected);

  return (
    <main className="grid min-h-dvh place-content-center text-center">
      <h1>Party game</h1>
      <p>
        {MIN_PLAYERS} to {MAX_PLAYERS} players
      </p>
      <p role="status">{connected ? 'Connected' : 'Connecting...'}</p>
    </main>
  );
}
