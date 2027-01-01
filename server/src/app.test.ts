import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io } from 'socket.io-client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { createGameServer } from './app.ts';

let server: Server;
let url: string;

beforeEach(async () => {
  server = createGameServer().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  url = `http://localhost:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

test('health check answers without a client build', async () => {
  const res = await fetch(`${url}/health`);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
});

test('unknown address returns 404 and the server keeps running', async () => {
  expect((await fetch(`${url}/nope`)).status).toBe(404);
  expect((await fetch(`${url}/health`)).status).toBe(200);
});

test('accepts a WebSocket-only connection', async () => {
  const client = io(url, { transports: ['websocket'], reconnection: false });
  await new Promise<void>((resolve, reject) => {
    client.on('connect', resolve);
    client.on('connect_error', reject);
  });
  expect(client.connected).toBe(true);
  client.close();
});
