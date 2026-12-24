import type { RedisClientType } from 'redis';

/**
 * Tracks how many open connections each user has. With one server an in-memory map is
 * enough; with several servers behind a load balancer the count lives in Redis so every
 * instance agrees on who is online.
 */
export interface PresenceStore {
  /** Returns true when this is the user's first open connection. */
  connect(userId: string): Promise<boolean>;
  /** Returns true when the user has no open connections left. */
  disconnect(userId: string): Promise<boolean>;
  onlineAmong(userIds: string[]): Promise<string[]>;
}

export function memoryPresence(): PresenceStore {
  const counts = new Map<string, number>();
  return {
    async connect(userId) {
      const n = (counts.get(userId) || 0) + 1;
      counts.set(userId, n);
      return n === 1;
    },
    async disconnect(userId) {
      const n = (counts.get(userId) || 1) - 1;
      if (n <= 0) counts.delete(userId); else counts.set(userId, n);
      return n <= 0;
    },
    async onlineAmong(userIds) {
      return userIds.filter((id) => (counts.get(id) || 0) > 0);
    },
  };
}

const KEY = 'taskboard:presence';

export function redisPresence(client: RedisClientType): PresenceStore {
  return {
    async connect(userId) {
      return (await client.hIncrBy(KEY, userId, 1)) === 1;
    },
    async disconnect(userId) {
      const n = await client.hIncrBy(KEY, userId, -1);
      if (n <= 0) await client.hDel(KEY, userId);
      return n <= 0;
    },
    async onlineAmong(userIds) {
      if (!userIds.length) return [];
      const values = await client.hmGet(KEY, userIds);
      return userIds.filter((_id, i) => Number(values[i] || 0) > 0);
    },
  };
}
