const { User, Notification, Activity, Workspace } = require('./models');
const { HttpError } = require('./http');

const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  avatar: u.avatar || null,
  bio: u.bio || '',
  createdAt: u.createdAt,
});

// Loads all users referenced by `ids` with ONE query and returns a Map(id -> public user).
const loadUsers = async (ids) => {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  const users = await User.find({ id: { $in: unique } });
  return new Map(users.map((u) => [u.id, publicUser(u)]));
};

const enrichWorkspaces = async (workspaces) => {
  const objs = workspaces.map((w) => (w.toObject ? w.toObject() : w));
  const users = await loadUsers(objs.flatMap((w) => w.members.map((m) => m.userId)));
  return objs.map((w) => ({
    ...w,
    members: w.members.map((m) => ({ ...m, user: users.get(m.userId) || null })),
  }));
};
const enrichWorkspace = async (ws) => (await enrichWorkspaces([ws]))[0];

const enrichTasks = async (tasks) => {
  const objs = tasks.map((t) => (t.toObject ? t.toObject() : t));
  const users = await loadUsers(objs.map((t) => t.userId));
  return objs.map((t) => ({ ...t, user: users.get(t.userId) || null }));
};
const enrichTask = async (task) => (await enrichTasks([task]))[0];

const createNotification = async (userId, type, message, data = {}) =>
  (await Notification.create({ userId, type, message, data })).toObject();

const logActivity = async (workspaceId, userId, action, task) => {
  const actor = await User.findOne({ id: userId });
  const entry = await Activity.create({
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
};

const isMember = (ws, userId) => ws.members.some((m) => m.userId === userId);

// Finds a workspace the caller belongs to, or throws 404/403.
const getMemberWorkspace = async (workspaceId, userId) => {
  const ws = await Workspace.findOne({ id: workspaceId });
  if (!ws) throw new HttpError(404, 'Workspace not found');
  if (!isMember(ws, userId)) throw new HttpError(403, 'Not a member');
  return ws;
};

const getOwnedWorkspace = async (workspaceId, userId) => {
  const ws = await Workspace.findOne({ id: workspaceId });
  if (!ws) throw new HttpError(404, 'Workspace not found');
  if (ws.owner !== userId) throw new HttpError(403, 'Only the owner can do this');
  return ws;
};

// Invite codes look like "TEAM-4K9Z". Retries on the (unlikely) collision.
const generateInviteCode = async (name) => {
  const prefix = String(name).replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 4) || 'GRP';
  for (let i = 0; i < 5; i += 1) {
    const suffix = Math.random().toString(36).toUpperCase().slice(2, 6).padEnd(4, '0');
    const code = `${prefix}-${suffix}`;
    // eslint-disable-next-line no-await-in-loop
    if (!(await Workspace.exists({ inviteCode: code }))) return code;
  }
  throw new HttpError(500, 'Could not generate an invite code, try again');
};

module.exports = {
  publicUser, loadUsers,
  enrichWorkspace, enrichWorkspaces, enrichTask, enrichTasks,
  createNotification, logActivity,
  isMember, getMemberWorkspace, getOwnedWorkspace, generateInviteCode,
};
