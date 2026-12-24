import mongoose, { Schema, type Model } from 'mongoose';
import crypto from 'node:crypto';
import type {
  ActivityEntry, AppNotification, Member, Priority, PublicUser, Task, Workspace,
} from '../../shared/types';

const now = () => new Date().toISOString();
const newId = () => crypto.randomUUID();

export const PRIORITIES: readonly Priority[] = ['low', 'medium', 'high'];

export interface UserDoc extends PublicUser { password: string; updatedAt?: string }
export type WorkspaceDoc = Omit<Workspace, 'members'> & { members: Member[] };
export type TaskDoc = Omit<Task, 'user'>;
export interface RefreshTokenDoc {
  tokenHash: string;
  userId: string;
  family: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedBy: string | null;
  createdAt: Date;
}

// toObject/toJSON without Mongo internals (_id, __v) and never the password hash.
const clean = {
  versionKey: false,
  transform: (_doc: unknown, ret: Record<string, unknown>) => {
    delete ret._id;
    delete ret.password;
    return ret;
  },
};
const opts = { toObject: clean, toJSON: clean };

const userSchema = new Schema<UserDoc>({
  id: { type: String, default: newId, unique: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  password: { type: String, required: true },
  avatar: { type: String, default: null },
  bio: { type: String, default: '' },
  createdAt: { type: String, default: now },
  updatedAt: String,
}, opts);

const memberSchema = new Schema<Member>({
  userId: String,
  role: { type: String, enum: ['owner', 'member'], default: 'member' },
  joinedAt: { type: String, default: now },
}, { _id: false });

const workspaceSchema = new Schema<WorkspaceDoc>({
  id: { type: String, default: newId, unique: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  owner: { type: String, required: true },
  members: [memberSchema],
  inviteCode: { type: String, unique: true },
  createdAt: { type: String, default: now },
  updatedAt: String,
}, opts);
workspaceSchema.index({ 'members.userId': 1 });

const taskSchema = new Schema<TaskDoc>({
  id: { type: String, default: newId, unique: true },
  workspaceId: { type: String, required: true, index: true },
  userId: { type: String, required: true },
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  completed: { type: Boolean, default: false },
  priority: { type: String, enum: PRIORITIES, default: 'medium' },
  category: { type: String, default: 'other' },
  dueDate: { type: String, default: null },
  createdAt: { type: String, default: now },
  updatedAt: String,
}, opts);

const notificationSchema = new Schema<AppNotification>({
  id: { type: String, default: newId, unique: true },
  userId: { type: String, required: true, index: true },
  type: String,
  message: String,
  data: { type: Schema.Types.Mixed, default: {} },
  read: { type: Boolean, default: false },
  createdAt: { type: String, default: now },
}, opts);

const activitySchema = new Schema<ActivityEntry>({
  id: { type: String, default: newId, unique: true },
  workspaceId: { type: String, required: true, index: true },
  userId: String,
  actorName: String,
  actorAvatar: { type: String, default: null },
  action: String,
  taskId: String,
  taskTitle: String,
  taskPriority: String,
  taskCategory: String,
  createdAt: { type: String, default: now },
}, opts);

const refreshTokenSchema = new Schema<RefreshTokenDoc>({
  tokenHash: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  family: { type: String, required: true, index: true },
  // MongoDB deletes expired sessions on its own via this TTL index.
  expiresAt: { type: Date, required: true, expires: 0 },
  revokedAt: { type: Date, default: null },
  replacedBy: { type: String, default: null },
  createdAt: { type: Date, default: () => new Date() },
});

const model = <T>(name: string, schema: Schema<T>): Model<T> =>
  (mongoose.models[name] as Model<T>) || mongoose.model<T>(name, schema);

export const User = model('User', userSchema);
export const WorkspaceModel = model('Workspace', workspaceSchema);
export const TaskModel = model('Task', taskSchema);
export const NotificationModel = model('Notification', notificationSchema);
export const ActivityModel = model('Activity', activitySchema);
export const RefreshToken = model('RefreshToken', refreshTokenSchema);
