import type { Server as HttpServer } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { adminAuth } from '../lib/firebase-admin.ts';
import type { RealtimeServerEvent } from '../types/game.ts';

interface AuthenticatedClient {
  ws: WebSocket;
  ownerUid: string;
  teamId: string | null;
  isAlive: boolean;
}

class RealtimeHub {
  private wss: WebSocketServer | null = null;
  private clientsByTeam = new Map<string, Set<AuthenticatedClient>>();
  private allClients = new Set<AuthenticatedClient>();
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private teamResolver: ((ownerUid: string) => string | null) | null = null;

  public attach(
    server: HttpServer,
    resolveTeamIdByOwnerUid: (ownerUid: string) => string | null
  ) {
    this.teamResolver = resolveTeamIdByOwnerUid;
    this.wss = new WebSocketServer({
      noServer: true,
      maxPayload: 16 * 1024,
    });

    server.on('upgrade', (req, socket, head) => {
      const urlPath = (req.url || '').split('?')[0];
      if (urlPath !== '/ws') {
        return;
      }
      this.wss?.handleUpgrade(req, socket, head, (ws) => {
        this.wss?.emit('connection', ws, req);
      });
    });

    this.wss.on('connection', (ws) => {
      let client: AuthenticatedClient | null = null;

      // Require auth handshake within 10s
      const authTimeout = setTimeout(() => {
        if (!client) {
          this.safeSend(ws, { type: 'auth:error', error: 'Tempo limite de autenticação excedido.' });
          ws.close(4001, 'Auth timeout');
        }
      }, 10000);

      ws.on('pong', () => {
        if (client) client.isAlive = true;
      });

      ws.on('message', async (raw) => {
        try {
          const parsed = JSON.parse(String(raw));
          if (!parsed || typeof parsed !== 'object') return;

          if (parsed.type === 'ping') {
            if (client) client.isAlive = true;
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
            }
            return;
          }

          if (parsed.type === 'auth' && typeof parsed.token === 'string' && parsed.token.trim()) {
            try {
              const decoded = await adminAuth.verifyIdToken(parsed.token.trim());
              clearTimeout(authTimeout);

              if (client) {
                this.removeClient(client);
              }

              const teamId = this.teamResolver ? this.teamResolver(decoded.uid) : null;
              client = {
                ws,
                ownerUid: decoded.uid,
                teamId,
                isAlive: true,
              };
              this.addClient(client);

              this.safeSend(ws, {
                type: 'auth:ok',
                teamId,
                onlineTeamIds: this.getOnlineTeamIds(),
              });
              this.broadcastPresence();
            } catch {
              this.safeSend(ws, { type: 'auth:error', error: 'Sessão inválida ou expirada.' });
              ws.close(4003, 'Invalid token');
            }
          }
        } catch {
          // Ignore malformed JSON frames
        }
      });

      ws.on('close', () => {
        clearTimeout(authTimeout);
        if (client) {
          this.removeClient(client);
          this.broadcastPresence();
        }
      });

      ws.on('error', () => {
        clearTimeout(authTimeout);
        if (client) {
          this.removeClient(client);
        }
      });
    });

    this.heartbeatTimer = setInterval(() => {
      for (const client of Array.from(this.allClients)) {
        if (!client.isAlive) {
          this.removeClient(client);
          client.ws.terminate();
          continue;
        }
        client.isAlive = false;
        try {
          client.ws.ping();
        } catch {
          this.removeClient(client);
        }
      }
    }, 30000);
    this.heartbeatTimer.unref?.();
  }

  public bindTeamForOwner(ownerUid: string, teamId: string) {
    let updated = false;
    for (const client of this.allClients) {
      if (client.ownerUid === ownerUid && client.teamId !== teamId) {
        if (client.teamId) {
          this.clientsByTeam.get(client.teamId)?.delete(client);
        }
        client.teamId = teamId;
        if (!this.clientsByTeam.has(teamId)) {
          this.clientsByTeam.set(teamId, new Set());
        }
        this.clientsByTeam.get(teamId)!.add(client);
        updated = true;
      }
    }
    if (updated) {
      this.broadcastPresence();
    }
  }

  public getOnlineTeamIds(): string[] {
    const ids: string[] = [];
    for (const [teamId, sockets] of this.clientsByTeam.entries()) {
      if (sockets.size > 0) ids.push(teamId);
    }
    return ids;
  }

  public sendToTeam(teamId: string, event: RealtimeServerEvent) {
    const sockets = this.clientsByTeam.get(teamId);
    if (!sockets || sockets.size === 0) return;
    for (const client of sockets) {
      this.safeSend(client.ws, event);
    }
  }

  public broadcastPresence() {
    const payload: RealtimeServerEvent = {
      type: 'presence:update',
      onlineTeamIds: this.getOnlineTeamIds(),
    };
    for (const client of this.allClients) {
      this.safeSend(client.ws, payload);
    }
  }

  public close() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.wss) {
      for (const client of this.allClients) {
        client.ws.close(1001, 'Server shutting down');
      }
      this.wss.close();
      this.wss = null;
    }
    this.allClients.clear();
    this.clientsByTeam.clear();
  }

  private addClient(client: AuthenticatedClient) {
    this.allClients.add(client);
    if (client.teamId) {
      if (!this.clientsByTeam.has(client.teamId)) {
        this.clientsByTeam.set(client.teamId, new Set());
      }
      this.clientsByTeam.get(client.teamId)!.add(client);
    }
  }

  private removeClient(client: AuthenticatedClient) {
    this.allClients.delete(client);
    if (client.teamId) {
      const set = this.clientsByTeam.get(client.teamId);
      if (set) {
        set.delete(client);
        if (set.size === 0) {
          this.clientsByTeam.delete(client.teamId);
        }
      }
    }
  }

  public isTeamOnline(teamId: string): boolean {
    const set = this.clientsByTeam.get(teamId);
    return Boolean(set && set.size > 0);
  }

  private safeSend(ws: WebSocket, event: RealtimeServerEvent) {
    if (ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify(event));
    } catch {
      // Ignore closed socket race
    }
  }
}

export const realtimeHub = new RealtimeHub();
