import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient, type RedisClientType } from 'redis';
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/types';
import { config } from './config';
import { logger } from './logger';
import { verifyAccessToken } from './auth';
import { WorkspaceModel } from './models';
import { memoryPresence, redisPresence, type PresenceStore } from './presence';
import type { Realtime } from './realtime';

interface SocketData { userId: string }

export interface RealtimeServer extends Realtime {
  io: Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
  close(): Promise<void>;
}

/**
 * Wires Socket.IO onto the HTTP server. When REDIS_URL is set, the Redis adapter relays
 * events between server instances, so the API can scale out behind a load balancer.
 */
export async function attachRealtime(server: HttpServer, opts: { redisUrl?: string } = {}): Promise<RealtimeServer> {
  const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(server, {
    cors: { origin: config.clientOrigins.length ? config.clientOrigins : true, credentials: true },
  });

  const redisUrl = opts.redisUrl ?? config.redisUrl;
  const redisClients: RedisClientType[] = [];
  let presence: PresenceStore = memoryPresence();

  if (redisUrl) {
    const pub = createClient({ url: redisUrl }) as RedisClientType;
    const sub = pub.duplicate();
    pub.on('error', (err) => logger.error({ err }, 'Redis error'));
    sub.on('error', (err) => logger.error({ err }, 'Redis error'));
    await Promise.all([pub.connect(), sub.connect()]);
    io.adapter(createAdapter(pub, sub));
    presence = redisPresence(pub);
    redisClients.push(pub, sub);
    logger.info('Socket.IO using Redis adapter');
  }

  const broadcastPresence = async (userId: string, online: boolean) => {
    const workspaces = await WorkspaceModel.find({ 'members.userId': userId }, { id: 1 });
    workspaces.forEach((ws) => io.to(`workspace:${ws.id}`).emit('presence-update', { userId, online }));
  };

  // The browser sends its access token in the handshake: io(url, { auth: { token } }).
  io.use((socket, next) => {
    try {
      socket.data.userId = verifyAccessToken(String(socket.handshake.auth?.token || ''));
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', async (socket) => {
    const { userId } = socket.data;
    socket.join(`user:${userId}`);
    try {
      if (await presence.connect(userId)) await broadcastPresence(userId, true);
    } catch (err) {
      logger.warn({ err }, 'presence connect failed');
    }

    socket.on('join-workspace', async (workspaceId) => {
      try {
        if (typeof workspaceId !== 'string') return;
        const ws = await WorkspaceModel.findOne({ id: workspaceId });
        if (!ws || !ws.members.some((m) => m.userId === userId)) return;
        socket.join(`workspace:${workspaceId}`);
        const online = await presence.onlineAmong(ws.members.map((m) => m.userId));
        socket.emit('workspace-presence', { workspaceId, onlineUsers: online });
      } catch (err) {
        logger.warn({ err }, 'join-workspace failed');
      }
    });

    socket.on('leave-workspace', (workspaceId) => {
      socket.leave(`workspace:${workspaceId}`);
    });

    socket.on('disconnect', async () => {
      try {
        if (await presence.disconnect(userId)) await broadcastPresence(userId, false);
      } catch (err) {
        logger.warn({ err }, 'presence disconnect failed');
      }
    });
  });

  return {
    io,
    toWorkspace: (workspaceId, event, payload) => {
      (io.to(`workspace:${workspaceId}`).emit as (e: string, p: unknown) => boolean)(event, payload);
    },
    toUser: (userId, event, payload) => {
      (io.to(`user:${userId}`).emit as (e: string, p: unknown) => boolean)(event, payload);
    },
    removeUserFromWorkspace: (userId, workspaceId) => {
      io.in(`user:${userId}`).socketsLeave(`workspace:${workspaceId}`);
    },
    async close() {
      await new Promise<void>((resolve) => { io.close(() => resolve()); });
      await Promise.all(redisClients.map((c) => c.quit().catch(() => undefined)));
    },
  };
}
