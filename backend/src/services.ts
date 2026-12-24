import type { ActivityEntry, AppNotification, NotificationType, PublicUser, TaskAction, Task, Workspace, UserSummary } from '../../shared/types';
import { ActivityModel, NotificationModel, User, WorkspaceModel, type TaskDoc, type UserDoc, type WorkspaceDoc } from './models';
import { HttpError } from './http';

type Plain<T> = T | { toObject(): T };
const plain = <T>(d: Plain<T>): T => (typeof (d as { toObject?: unknown }).toObject === 'function'
  ? (d as { toObject(): T }).toObject()
  : (d as T));

export const publicUser = (u: UserDoc | PublicUser): PublicUser => ({
  id: u.id,
  name: u.name,
  email: u.email,
  avatar: u.avatar || null,
  bio: u.bio || '',
  createdAt: u.createdAt,
});

/** Loads every referenced user with ONE query (avoids an N+1 query per row). */
export async function loadUsers(ids: string[]): Promise<Map<string, PublicUser>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  const users = await User.find({ id: { $in: unique } });
  return new Map(users.map((u) => [u.id, publicUser(u)]));
}

export async function enrichWorkspaces(list: Plain<WorkspaceDoc>[]): Promise<Workspace[]> {
  const objs = list.map(plain);
  const users = await loadUsers(objs.flatMap((w) => w.members.map((m) => m.userId)));
  return objs.map((w) => ({
    ...w,
    members: w.members.map((m) => ({ ...m, user: (users.get(m.userId) as UserSummary) || null })),
  }));
}
export const enrichWorkspace = async (ws: Plain<WorkspaceDoc>) => (await enrichWorkspaces([ws]))[0];

export async function enrichTasks(list: Plain<TaskDoc>[]): Promise<Task[]> {
  const objs = list.map(plain);
  const users = await loadUsers(objs.map((t) => t.userId));
  return objs.map((t) => ({ ...t, user: users.get(t.userId) || null }));
}
export const enrichTask = async (task: Plain<TaskDoc>) => (await enrichTasks([task]))[0];

export async function createNotification(
  userId: string, type: NotificationType, message: string, data: Record<string, unknown> = {},
): Promise<AppNotification> {
  return (await NotificationModel.create({ userId, type, message, data })).toObject();
}

export async function logActivity(workspaceId: string, userId: string, action: TaskAction, task: TaskDoc): Promise<ActivityEntry> {
  const actor = await User.findOne({ id: userId });
  const entry = await ActivityModel.create({
    workspaceId,
    userId,
    actorName: actor ? actor.name : 'Unknown',
    actorAvatar: actor ? actor.avatar || null : null,
    action,
    taskId: task.id,
    taskTitle: task.title,
    taskPriority: task.priority || 'medium',
    taskCategory: task.category || 'other',
  });
  return entry.toObject();
}

export const isMember = (ws: WorkspaceDoc, userId: string) => ws.members.some((m) => m.userId === userId);

/** Finds a workspace the caller belongs to, or throws 404/403. */
export async function getMemberWorkspace(workspaceId: string, userId: string) {
  const ws = await WorkspaceModel.findOne({ id: workspaceId });
  if (!ws) throw new HttpError(404, 'Workspace not found');
  if (!isMember(ws, userId)) throw new HttpError(403, 'Not a member');
  return ws;
}

export async function getOwnedWorkspace(workspaceId: string, userId: string) {
  const ws = await WorkspaceModel.findOne({ id: workspaceId });
  if (!ws) throw new HttpError(404, 'Workspace not found');
  if (ws.owner !== userId) throw new HttpError(403, 'Only the owner can do this');
  return ws;
}

/** Invite codes look like "TEAM-4K9Z". Retries on the (unlikely) collision. */
export async function generateInviteCode(name: string) {
  const prefix = String(name).replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 4) || 'GRP';
  for (let i = 0; i < 5; i += 1) {
    const suffix = Math.random().toString(36).toUpperCase().slice(2, 6).padEnd(4, '0');
    const code = `${prefix}-${suffix}`;
    if (!(await WorkspaceModel.exists({ inviteCode: code }))) return code;
  }
  throw new HttpError(500, 'Could not generate an invite code, try again');
}
