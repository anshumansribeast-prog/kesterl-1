import type http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import type { AuthUser } from '../src/types/assistant.ts';
import { verifySessionTokenPersistent } from './auth.ts';
import { logger } from './logger.ts';

export type WsEventType =
  | 'connection:ready'
  | 'pong'
  | 'chat:start'
  | 'chat:delta'
  | 'chat:complete'
  | 'chat:error'
  | 'agent:status'
  | 'task:progress'
  | 'system:notification';

export interface WsServerEvent {
  type: WsEventType;
  timestamp: string;
  conversationId?: string;
  requestId?: string;
  payload: Record<string, unknown>;
}

interface AuthenticatedSocket {
  ws: WebSocket;
  user: AuthUser;
  subscriptions: Set<string>;
  isAlive: boolean;
}

const clients = new Set<AuthenticatedSocket>();
let wss: WebSocketServer | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

function sendJson(ws: WebSocket, event: WsServerEvent): void {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(event));
    } catch {
      // Ignore closed socket send races
    }
  }
}

export function attachWebSocketServer(server: http.Server): WebSocketServer {
  if (wss) return wss;

  wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 * 1024 });

  wss.on('connection', (ws, req) => {
    const authHeader = req.headers.authorization;
    const tokenFromHeader = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const cookieHeader = req.headers.cookie || '';
    const cookieMatch = cookieHeader.match(/(?:^|;\s*)vesper_session=([^;]+)/);
    const tokenFromCookie = cookieMatch?.[1] ? decodeURIComponent(cookieMatch[1]) : '';
    const initialToken = tokenFromHeader || tokenFromCookie;

    let session: AuthenticatedSocket | null = null;

    const registerSession = (user: AuthUser) => {
      if (session) return;
      session = {
        ws,
        user,
        subscriptions: new Set<string>(),
        isAlive: true,
      };
      clients.add(session);
      sendJson(ws, {
        type: 'connection:ready',
        timestamp: new Date().toISOString(),
        payload: {
          userId: user.id,
          role: user.role,
          connectedClients: clients.size,
        },
      });
    };

    if (initialToken) {
      void verifySessionTokenPersistent(initialToken)
        .then((verified) => {
          if (verified) {
            registerSession(verified.user);
          } else {
            ws.close(4001, 'Invalid or expired session token');
          }
        })
        .catch(() => {
          ws.close(4001, 'Invalid or expired session token');
        });
    }

    ws.on('pong', () => {
      if (session) session.isAlive = true;
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString('utf8')) as {
          type?: string;
          token?: string;
          conversationId?: string;
        };

        if (msg.type === 'auth' && typeof msg.token === 'string') {
          void verifySessionTokenPersistent(msg.token.trim())
            .then((verified) => {
              if (!verified) {
                ws.close(4001, 'Authentication failed');
                return;
              }
              registerSession(verified.user);
            })
            .catch(() => {
              ws.close(4001, 'Authentication failed');
            });
          return;
        }

        if (!session) {
          ws.close(4001, 'Authentication required');
          return;
        }

        if (msg.type === 'ping') {
          sendJson(ws, {
            type: 'pong',
            timestamp: new Date().toISOString(),
            payload: { ok: true },
          });
        } else if (msg.type === 'subscribe' && typeof msg.conversationId === 'string') {
          session.subscriptions.add(msg.conversationId.slice(0, 120));
        } else if (msg.type === 'unsubscribe' && typeof msg.conversationId === 'string') {
          session.subscriptions.delete(msg.conversationId);
        }
      } catch {
        // Ignore malformed client frames safely
      }
    });

    ws.on('close', () => {
      if (session) {
        clients.delete(session);
        session = null;
      }
    });

    ws.on('error', () => {
      if (session) {
        clients.delete(session);
        session = null;
      }
    });
  });

  heartbeatTimer = setInterval(() => {
    for (const client of Array.from(clients)) {
      if (!client.isAlive) {
        client.ws.terminate();
        clients.delete(client);
        continue;
      }
      client.isAlive = false;
      try {
        client.ws.ping();
      } catch {
        clients.delete(client);
      }
    }
  }, 30_000);
  if (typeof heartbeatTimer.unref === 'function') {
    heartbeatTimer.unref();
  }

  logger.info('websocket', 'WebSocket server attached at /ws');
  return wss;
}

export function broadcastToUser(
  ownerId: string,
  type: WsEventType,
  payload: Record<string, unknown>,
  extra?: { conversationId?: string; requestId?: string },
): void {
  const event: WsServerEvent = {
    type,
    timestamp: new Date().toISOString(),
    conversationId: extra?.conversationId,
    requestId: extra?.requestId,
    payload,
  };
  for (const client of clients) {
    if (client.user.id !== ownerId) continue;
    if (
      extra?.conversationId &&
      client.subscriptions.size > 0 &&
      !client.subscriptions.has(extra.conversationId)
    ) {
      continue;
    }
    sendJson(client.ws, event);
  }
}

export function broadcastSystemNotification(
  message: string,
  level: 'info' | 'warn' | 'error' = 'info',
  adminOnly = false,
): void {
  const event: WsServerEvent = {
    type: 'system:notification',
    timestamp: new Date().toISOString(),
    payload: { message, level },
  };
  for (const client of clients) {
    if (adminOnly && client.user.role !== 'admin') continue;
    sendJson(client.ws, event);
  }
}

export function getWebSocketStats(): {
  attached: boolean;
  activeConnections: number;
  uniqueUsers: number;
} {
  const users = new Set<string>();
  for (const c of clients) {
    users.add(c.user.id);
  }
  return {
    attached: Boolean(wss),
    activeConnections: clients.size,
    uniqueUsers: users.size,
  };
}
