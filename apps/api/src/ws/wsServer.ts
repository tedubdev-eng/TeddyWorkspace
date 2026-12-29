import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { verifyAccessToken } from '../utils/security.js';

interface ClientMeta {
  ws: WebSocket;
  userId: string;
  email: string;
  roomId?: string;
}

export function attachWebSocketServer(server: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' });
  const clients = new Set<ClientMeta>();

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url ?? '/ws', 'http://localhost');
    const token = url.searchParams.get('token');

    if (!token) {
      ws.close(4001, 'Autenticación requerida');
      return;
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      ws.close(4003, 'Token inválido');
      return;
    }

    const meta: ClientMeta = {
      ws,
      userId: payload.sub,
      email: payload.email,
    };
    clients.add(meta);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as { type?: string; diagramId?: string };
        if (msg.type === 'JOIN_DIAGRAM' && typeof msg.diagramId === 'string') {
          meta.roomId = msg.diagramId;
          broadcastPresence(clients, meta.roomId);
        }
      } catch {
        // Ignorar payloads malformados
      }
    });

    ws.on('close', () => {
      const prevRoom = meta.roomId;
      clients.delete(meta);
      if (prevRoom) broadcastPresence(clients, prevRoom);
    });
  });

  return wss;
}

function broadcastPresence(clients: Set<ClientMeta>, roomId: string): void {
  const participants = Array.from(clients)
    .filter((c) => c.roomId === roomId)
    .map((c) => ({ userId: c.userId, email: c.email }));

  const frame = JSON.stringify({
    type: 'PRESENCE',
    diagramId: roomId,
    participants,
  });

  for (const c of clients) {
    if (c.roomId === roomId && c.ws.readyState === c.ws.OPEN) {
      c.ws.send(frame);
    }
  }
}
