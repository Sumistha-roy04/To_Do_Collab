import type { ServerToClientEvents } from '../../shared/types';

type EventName = keyof ServerToClientEvents;
export type Payload<E extends EventName> = Parameters<ServerToClientEvents[E]>[0];

/** What the HTTP routes need from the realtime layer. Lets tests swap Socket.IO for a recorder. */
export interface Realtime {
  toWorkspace<E extends EventName>(workspaceId: string, event: E, payload: Payload<E>): void;
  toUser<E extends EventName>(userId: string, event: E, payload: Payload<E>): void;
  removeUserFromWorkspace(userId: string, workspaceId: string): void;
}

export const noopRealtime: Realtime = {
  toWorkspace() {},
  toUser() {},
  removeUserFromWorkspace() {},
};
