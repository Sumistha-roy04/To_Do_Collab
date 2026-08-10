const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const multer = require('multer');
const mongoose = require('mongoose');

const app = express();
app.use(cors({
  origin: function (origin, callback) {
    // allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    return callback(null, true);
  },
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve uploaded files
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
app.use('/uploads', express.static(UPLOADS_DIR));

const JWT_SECRET = process.env.JWT_SECRET || 'todo_collab_secret';
const MONGO_URI = process.env.MONGO_URI || '';

// ─── MongoDB Connection ─────────────────────────────────────────────────────────
mongoose.connect(MONGO_URI)
  .then(() => console.log('[DB] MongoDB connected'))
  .catch(err => console.error('[DB] Connection error:', err));

// ─── Schemas ────────────────────────────────────────────────────────────────────
const userSchema = new mongoose.Schema({
  id: { type: String, default: () => uuidv4(), unique: true },
  name: String, email: { type: String, unique: true },
  password: String, avatar: { type: String, default: null },
  bio: { type: String, default: '' },
  createdAt: { type: String, default: () => new Date().toISOString() },
  updatedAt: String
});

const memberSchema = new mongoose.Schema({
  userId: String, role: String,
  joinedAt: { type: String, default: () => new Date().toISOString() }
}, { _id: false });

const workspaceSchema = new mongoose.Schema({
  id: { type: String, default: () => uuidv4(), unique: true },
  name: String, description: { type: String, default: '' },
  owner: String, members: [memberSchema],
  inviteCode: String,
  createdAt: { type: String, default: () => new Date().toISOString() },
  updatedAt: String
});

const taskSchema = new mongoose.Schema({
  id: { type: String, default: () => uuidv4(), unique: true },
  workspaceId: String, userId: String,
  title: String, description: { type: String, default: '' },
  completed: { type: Boolean, default: false },
  priority: { type: String, default: 'medium' },
  category: { type: String, default: 'other' },
  dueDate: { type: String, default: null },
  createdAt: { type: String, default: () => new Date().toISOString() },
  updatedAt: String
});

const notificationSchema = new mongoose.Schema({
  id: { type: String, default: () => uuidv4(), unique: true },
  userId: String, type: String, message: String,
  data: { type: mongoose.Schema.Types.Mixed, default: {} },
  read: { type: Boolean, default: false },
  createdAt: { type: String, default: () => new Date().toISOString() }
});

const activitySchema = new mongoose.Schema({
  id: { type: String, default: () => uuidv4(), unique: true },
  workspaceId: String, userId: String,
  actorName: String, actorAvatar: { type: String, default: null },
  action: String, taskId: String, taskTitle: String,
  taskPriority: String, taskCategory: String,
  createdAt: { type: String, default: () => new Date().toISOString() }
});

const User = mongoose.model('User', userSchema);
const Workspace = mongoose.model('Workspace', workspaceSchema);
const Task = mongoose.model('Task', taskSchema);
const Notification = mongoose.model('Notification', notificationSchema);
const Activity = mongoose.model('Activity', activitySchema);

// ─── Multer ────────────────────────────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `avatar_${req.userId}_${Date.now()}${ext}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

// ─── Auth middleware ───────────────────────────────────────────────────────────
const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer '))
    return res.status(401).json({ error: 'No token provided' });
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.userId;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
};

// ─── Helpers ───────────────────────────────────────────────────────────────────
const publicUser = (u) => ({
  id: u.id, name: u.name, email: u.email,
  avatar: u.avatar || null, bio: u.bio || '',
  createdAt: u.createdAt
});

const generateInviteCode = (name) => {
  const prefix = name.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 4) || 'GRP';
  const suffix = Math.random().toString(36).toUpperCase().slice(2, 6);
  return `${prefix}-${suffix}`;
};

const createNotification = async (userId, type, message, data = {}) => {
  const notif = new Notification({ userId, type, message, data });
  await notif.save();
  return notif.toObject();
};

const logActivity = async (workspaceId, userId, action, taskSnapshot) => {
  const actor = await User.findOne({ id: userId });
  const entry = new Activity({
    workspaceId, userId,
    actorName: actor ? actor.name : 'Unknown',
    actorAvatar: actor ? actor.avatar || null : null,
    action,
    taskId: taskSnapshot.id,
    taskTitle: taskSnapshot.title,
    taskPriority: taskSnapshot.priority || 'medium',
    taskCategory: taskSnapshot.category || 'other',
  });
  await entry.save();
  return entry.toObject();
};

const enrichWorkspace = async (ws) => {
  const wsObj = ws.toObject ? ws.toObject() : ws;
  const members = await Promise.all(wsObj.members.map(async (m) => {
    const user = await User.findOne({ id: m.userId });
    return { ...m, user: user ? publicUser(user) : null };
  }));
  return { ...wsObj, members };
};

const enrichTask = async (task) => {
  const taskObj = task.toObject ? task.toObject() : task;
  const user = await User.findOne({ id: taskObj.userId });
  return { ...taskObj, user: user ? publicUser(user) : null };
};

// ─── AUTH ROUTES ───────────────────────────────────────────────────────────────
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'All fields are required' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    if (await User.findOne({ email })) return res.status(400).json({ error: 'Email already in use' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = new User({ name, email, password: hashedPassword });
    await user.save();

    const token = jwt.sign({ userId: user.id }, JWT_SECRET);
    res.json({ token, user: publicUser(user) });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ error: 'Invalid credentials' });
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ error: 'Invalid credentials' });
    const token = jwt.sign({ userId: user.id }, JWT_SECRET);
    res.json({ token, user: publicUser(user) });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/auth/me', authMiddleware, async (req, res) => {
  const user = await User.findOne({ id: req.userId });
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(publicUser(user));
});

app.put('/api/auth/profile', authMiddleware, async (req, res) => {
  const user = await User.findOne({ id: req.userId });
  if (!user) return res.status(404).json({ error: 'User not found' });
  const { name, bio, avatar } = req.body;
  if (name) user.name = name;
  if (bio !== undefined) user.bio = bio;
  if (avatar !== undefined) user.avatar = avatar;
  user.updatedAt = new Date().toISOString();
  await user.save();
  res.json(publicUser(user));
});

// ─── WORKSPACE ROUTES ──────────────────────────────────────────────────────────
app.post('/api/workspaces', authMiddleware, async (req, res) => {
  const { name, description } = req.body;
  if (!name) return res.status(400).json({ error: 'Workspace name is required' });

  const workspace = new Workspace({
    name, description: description || '', owner: req.userId,
    members: [{ userId: req.userId, role: 'owner' }],
    inviteCode: generateInviteCode(name),
  });
  await workspace.save();
  res.json(await enrichWorkspace(workspace));
});

app.get('/api/workspaces', authMiddleware, async (req, res) => {
  const myWorkspaces = await Workspace.find({ 'members.userId': req.userId });
  res.json(await Promise.all(myWorkspaces.map(enrichWorkspace)));
});

app.get('/api/workspaces/:id', authMiddleware, async (req, res) => {
  const ws = await Workspace.findOne({ id: req.params.id });
  if (!ws) return res.status(404).json({ error: 'Workspace not found' });
  if (!ws.members.some(m => m.userId === req.userId)) return res.status(403).json({ error: 'Not a member' });
  res.json(await enrichWorkspace(ws));
});

app.post('/api/workspaces/join', authMiddleware, async (req, res) => {
  const { inviteCode } = req.body;
  if (!inviteCode) return res.status(400).json({ error: 'Invite code required' });

  const ws = await Workspace.findOne({ inviteCode: inviteCode.trim().toUpperCase() });
  if (!ws) return res.status(404).json({ error: 'Invalid invite code' });
  if (ws.members.some(m => m.userId === req.userId)) return res.status(400).json({ error: 'Already a member' });

  ws.members.push({ userId: req.userId, role: 'member' });
  ws.updatedAt = new Date().toISOString();
  await ws.save();

  const joiner = await User.findOne({ id: req.userId });
  const ownerNotif = await createNotification(ws.owner, 'member_joined',
    `${joiner?.name || 'Someone'} joined your workspace "${ws.name}"`,
    { workspaceId: ws.id, userId: req.userId }
  );

  const enriched = await enrichWorkspace(ws);
  io.to(`workspace:${ws.id}`).emit('member-joined', { workspace: enriched, userId: req.userId });
  io.to(`user:${ws.owner}`).emit('notification', ownerNotif);
  res.json(enriched);
});

app.put('/api/workspaces/:id', authMiddleware, async (req, res) => {
  const ws = await Workspace.findOne({ id: req.params.id });
  if (!ws) return res.status(404).json({ error: 'Workspace not found' });
  if (ws.owner !== req.userId) return res.status(403).json({ error: 'Only owner can edit workspace' });

  const { name, description } = req.body;
  if (name) ws.name = name;
  if (description !== undefined) ws.description = description;
  ws.updatedAt = new Date().toISOString();
  await ws.save();

  const enriched = await enrichWorkspace(ws);
  io.to(`workspace:${ws.id}`).emit('workspace-updated', enriched);
  res.json(enriched);
});

app.post('/api/workspaces/:id/regenerate-code', authMiddleware, async (req, res) => {
  const ws = await Workspace.findOne({ id: req.params.id });
  if (!ws) return res.status(404).json({ error: 'Not found' });
  if (ws.owner !== req.userId) return res.status(403).json({ error: 'Owner only' });
  ws.inviteCode = generateInviteCode(ws.name);
  ws.updatedAt = new Date().toISOString();
  await ws.save();
  res.json({ inviteCode: ws.inviteCode });
});

app.delete('/api/workspaces/:id/members/:userId', authMiddleware, async (req, res) => {
  const ws = await Workspace.findOne({ id: req.params.id });
  if (!ws) return res.status(404).json({ error: 'Not found' });
  if (ws.owner !== req.userId) return res.status(403).json({ error: 'Owner only' });
  if (req.params.userId === req.userId) return res.status(400).json({ error: 'Cannot remove yourself' });

  ws.members = ws.members.filter(m => m.userId !== req.params.userId);
  ws.updatedAt = new Date().toISOString();
  await ws.save();

  const removedNotif = await createNotification(req.params.userId, 'member_removed',
    `You were removed from workspace "${ws.name}"`, { workspaceId: ws.id }
  );
  io.to(`user:${req.params.userId}`).emit('notification', removedNotif);
  io.to(`workspace:${ws.id}`).emit('member-removed', { workspaceId: ws.id, userId: req.params.userId });
  res.json({ success: true });
});

app.delete('/api/workspaces/:id', authMiddleware, async (req, res) => {
  const ws = await Workspace.findOne({ id: req.params.id });
  if (!ws) return res.status(404).json({ error: 'Not found' });
  if (ws.owner !== req.userId) return res.status(403).json({ error: 'Owner only' });

  await Task.deleteMany({ workspaceId: ws.id });

  for (const m of ws.members) {
    if (m.userId !== req.userId) {
      await createNotification(m.userId, 'workspace_deleted',
        `Workspace "${ws.name}" was deleted by the owner`, { workspaceId: ws.id }
      );
    }
  }

  io.to(`workspace:${ws.id}`).emit('workspace-deleted', { workspaceId: ws.id });
  await Workspace.deleteOne({ id: ws.id });
  res.json({ success: true });
});

// ─── TASK ROUTES ───────────────────────────────────────────────────────────────
app.post('/api/tasks', authMiddleware, async (req, res) => {
  const { workspaceId, title, description, priority, category, dueDate } = req.body;
  if (!workspaceId || !title) return res.status(400).json({ error: 'workspaceId and title are required' });

  const ws = await Workspace.findOne({ id: workspaceId });
  if (!ws) return res.status(404).json({ error: 'Workspace not found' });
  if (!ws.members.some(m => m.userId === req.userId)) return res.status(403).json({ error: 'Not a member' });

  const task = new Task({
    workspaceId, userId: req.userId,
    title, description: description || '',
    priority: priority || 'medium', category: category || 'other',
    dueDate: dueDate || null,
  });
  await task.save();

  const enriched = await enrichTask(task);
  const actEntry = await logActivity(workspaceId, req.userId, 'created', task.toObject());
  io.to(`workspace:${workspaceId}`).emit('task-created', enriched);
  io.to(`workspace:${workspaceId}`).emit('task-history-update', actEntry);
  res.json(enriched);
});

app.get('/api/tasks/workspace/:workspaceId', authMiddleware, async (req, res) => {
  const ws = await Workspace.findOne({ id: req.params.workspaceId });
  if (!ws) return res.status(404).json({ error: 'Workspace not found' });
  if (!ws.members.some(m => m.userId === req.userId)) return res.status(403).json({ error: 'Not a member' });

  const tasks = await Task.find({ workspaceId: req.params.workspaceId });
  res.json(await Promise.all(tasks.map(enrichTask)));
});

app.put('/api/tasks/:id', authMiddleware, async (req, res) => {
  const task = await Task.findOne({ id: req.params.id });
  if (!task) return res.status(404).json({ error: 'Task not found' });
  if (task.userId !== req.userId) return res.status(403).json({ error: 'You can only edit your own tasks' });

  const { title, description, priority, category, dueDate } = req.body;
  if (title !== undefined) task.title = title;
  if (description !== undefined) task.description = description;
  if (priority !== undefined) task.priority = priority;
  if (category !== undefined) task.category = category;
  if (dueDate !== undefined) task.dueDate = dueDate;
  task.updatedAt = new Date().toISOString();
  await task.save();

  const enriched = await enrichTask(task);
  const actEntry = await logActivity(task.workspaceId, req.userId, 'updated', task.toObject());
  io.to(`workspace:${task.workspaceId}`).emit('task-updated', enriched);
  io.to(`workspace:${task.workspaceId}`).emit('task-history-update', actEntry);
  res.json(enriched);
});

app.delete('/api/tasks/:id', authMiddleware, async (req, res) => {
  const task = await Task.findOne({ id: req.params.id });
  if (!task) return res.status(404).json({ error: 'Task not found' });
  if (task.userId !== req.userId) return res.status(403).json({ error: 'You can only delete your own tasks' });

  const actEntry = await logActivity(task.workspaceId, req.userId, 'deleted', task.toObject());
  await Task.deleteOne({ id: req.params.id });

  io.to(`workspace:${task.workspaceId}`).emit('task-deleted', { id: task.id, workspaceId: task.workspaceId });
  io.to(`workspace:${task.workspaceId}`).emit('task-history-update', actEntry);
  res.json({ success: true });
});

app.patch('/api/tasks/:id/toggle', authMiddleware, async (req, res) => {
  const task = await Task.findOne({ id: req.params.id });
  if (!task) return res.status(404).json({ error: 'Task not found' });
  if (task.userId !== req.userId) return res.status(403).json({ error: 'You can only toggle your own tasks' });

  task.completed = !task.completed;
  task.updatedAt = new Date().toISOString();
  await task.save();

  const action = task.completed ? 'completed' : 'uncompleted';
  const enriched = await enrichTask(task);
  const actEntry = await logActivity(task.workspaceId, req.userId, action, task.toObject());
  io.to(`workspace:${task.workspaceId}`).emit('task-toggled', enriched);
  io.to(`workspace:${task.workspaceId}`).emit('task-history-update', actEntry);
  res.json(enriched);
});

// ─── ACTIVITY LOG ROUTES ───────────────────────────────────────────────────────
app.get('/api/activity/:workspaceId', authMiddleware, async (req, res) => {
  const ws = await Workspace.findOne({ id: req.params.workspaceId });
  if (!ws) return res.status(404).json({ error: 'Workspace not found' });
  if (!ws.members.some(m => m.userId === req.userId)) return res.status(403).json({ error: 'Not a member' });

  const entries = await Activity.find({ workspaceId: req.params.workspaceId })
    .sort({ createdAt: -1 }).limit(100);
  res.json(entries.map(e => e.toObject()));
});

// ─── NOTIFICATION ROUTES ───────────────────────────────────────────────────────
app.get('/api/notifications', authMiddleware, async (req, res) => {
  const notifs = await Notification.find({ userId: req.userId })
    .sort({ createdAt: -1 }).limit(50);
  res.json(notifs.map(n => n.toObject()));
});

app.patch('/api/notifications/:id/read', authMiddleware, async (req, res) => {
  await Notification.updateOne({ id: req.params.id, userId: req.userId }, { read: true });
  res.json({ success: true });
});

app.patch('/api/notifications/read-all', authMiddleware, async (req, res) => {
  await Notification.updateMany({ userId: req.userId }, { read: true });
  res.json({ success: true });
});

// ─── SOCKET.IO ─────────────────────────────────────────────────────────────────
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'] }
});

const onlineUsers = {};

io.on('connection', (socket) => {
  console.log('Socket connected:', socket.id);

  socket.on('authenticate', async (token) => {
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      socket.userId = decoded.userId;
      socket.join(`user:${decoded.userId}`);

      if (!onlineUsers[decoded.userId]) onlineUsers[decoded.userId] = new Set();
      onlineUsers[decoded.userId].add(socket.id);

      const myWorkspaces = await Workspace.find({ 'members.userId': decoded.userId });
      myWorkspaces.forEach(ws => {
        socket.to(`workspace:${ws.id}`).emit('presence-update', { userId: decoded.userId, online: true });
      });

      socket.emit('authenticated', { userId: decoded.userId });
    } catch {
      socket.emit('auth-error', 'Invalid token');
    }
  });

  socket.on('join-workspace', async (workspaceId) => {
    const ws = await Workspace.findOne({ id: workspaceId });
    if (!ws) return;
    if (socket.userId && ws.members.some(m => m.userId === socket.userId)) {
      socket.join(`workspace:${workspaceId}`);
      if (!socket.workspaceRooms) socket.workspaceRooms = new Set();
      socket.workspaceRooms.add(workspaceId);

      const onlineInWorkspace = ws.members
        .filter(m => onlineUsers[m.userId] && onlineUsers[m.userId].size > 0)
        .map(m => m.userId);
      socket.emit('workspace-presence', { workspaceId, onlineUsers: onlineInWorkspace });
    }
  });

  socket.on('leave-workspace', (workspaceId) => {
    socket.leave(`workspace:${workspaceId}`);
    if (socket.workspaceRooms) socket.workspaceRooms.delete(workspaceId);
  });

  socket.on('disconnect', async () => {
    console.log('Socket disconnected:', socket.id);
    if (socket.userId) {
      if (onlineUsers[socket.userId]) {
        onlineUsers[socket.userId].delete(socket.id);
        if (onlineUsers[socket.userId].size === 0) {
          delete onlineUsers[socket.userId];
          const myWorkspaces = await Workspace.find({ 'members.userId': socket.userId });
          myWorkspaces.forEach(ws => {
            io.to(`workspace:${ws.id}`).emit('presence-update', { userId: socket.userId, online: false });
          });
        }
      }
    }
  });
});

const PORT = process.env.PORT || 5001;
server.listen(PORT, () => console.log(`[Server] Todo Collab running on port ${PORT}`));
