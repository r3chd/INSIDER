import { createServer, type Server } from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server as SocketServer } from 'socket.io';

const clientBuild = fileURLToPath(new URL('../../client/dist', import.meta.url));

export function createGameServer(): Server {
  const app = express();
  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.use(express.static(clientBuild));

  const server = createServer(app);
  new SocketServer(server);
  return server;
}
