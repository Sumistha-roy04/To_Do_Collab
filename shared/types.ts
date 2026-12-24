// Types shared by the backend and the frontend. Only types live here (no runtime code),
// so both apps can `import type` from this file without any build step.

export type Priority = 'low' | 'medium' | 'high';
export type MemberRole = 'owner' | 'member';
export type TaskAction = 'created' | 'updated' | 'deleted' | 'completed' | 'uncompleted';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  avatar: string | null;
  bio: string;
  createdAt: string;
}

/** Smaller user shape embedded in tasks and members. */
export type UserSummary = Pick<PublicUser, 'id' | 'name' | 'avatar'> & Partial<Pick<PublicUser, 'email'>>;

export interface Member {
  userId: string;
  role: MemberRole;
  joinedAt: string;
  user?: UserSummary | null;
}

export interface Workspace {
  id: string;
  name: string;
  description: string;
  owner: string;
  members: Member[];
  inviteCode: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Task {
  id: string;
  workspaceId: string;
  userId: string;
  title: string;
  description: string;
  completed: boolean;
  priority: Priority;
  category: string;
  dueDate: string | null;
  createdAt: string;
  updatedAt?: string;
  user?: UserSummary | null;
}

export interface ActivityEntry {
  id: string;
  workspaceId: string;
  userId: string;
  actorName: string;
  actorAvatar: string | null;
  action: TaskAction;
  taskId: string;
  taskTitle: string;
  taskPriority: string;
  taskCategory: string;
  createdAt: string;
}

export type NotificationType = 'member_joined' | 'member_removed' | 'workspace_deleted';

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  message: string;
  data: Record<string, unknown>;
  read: boolean;
  createdAt: string;
}

/** Body returned by register, login and refresh. The refresh token travels in an httpOnly cookie. */
export interface AuthResponse {
  accessToken: string;
  user: PublicUser;
}

export interface ApiError {
  error: string;
}

/** Events the server pushes to browsers over Socket.IO. */
export interface ServerToClientEvents {
  'task-created': (task: Task) => void;
  'task-updated': (task: Task) => void;
  'task-toggled': (task: Task) => void;
  'task-deleted': (payload: { id: string; workspaceId: string }) => void;
  'task-history-update': (entry: ActivityEntry) => void;
  'member-joined': (payload: { workspace: Workspace; userId: string }) => void;
  'member-removed': (payload: { workspaceId: string; userId: string }) => void;
  'workspace-updated': (workspace: Workspace) => void;
  'workspace-deleted': (payload: { workspaceId: string }) => void;
  notification: (notification: AppNotification) => void;
  'presence-update': (payload: { userId: string; online: boolean }) => void;
  'workspace-presence': (payload: { workspaceId: string; onlineUsers: string[] }) => void;
}

/** Events browsers send to the server. */
export interface ClientToServerEvents {
  'join-workspace': (workspaceId: string) => void;
  'leave-workspace': (workspaceId: string) => void;
}
