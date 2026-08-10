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

const app = express();
app.use(cors({
  origin: true,
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve uploaded files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const JWT_SECRET = process.env.JWT_SECRET || 'todo_collab_secret';

// ─── Data directories ──────────────────────────────────────────────────────────
const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
[DATA_DIR, UPLOADS_DIR].forEach(dir => { if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true }); });

// ─── File paths ────────────────────────────────────────────────────────────────
const FILES = {
  users: path.join(DATA_DIR, 'users.json'),
  workspaces: path.join(DATA_DIR, 'workspaces.json'),
  tasks: path.join(DATA_DIR, 'tasks.json'),
  notifications: path.join(DATA_DIR, 'notifications.json'),
  activity: path.join(DATA_DIR, 'activity_log.json'),
};

// ─── Generic JSON persistence ──────────────────────────────────────────────────
const loadData = (file, defaultVal = []) => {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) { console.error('[DB] Load error:', file, e.message); }
  return defaultVal;
};
const saveData = (file, data) => {
  try { fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8'); }
  catch (e) { console.error('[DB] Save error:', file, e.message); }
};

// ─── In-memory stores ──────────────────────────────────────────────────────────
let users = loadData(FILES.users);
let workspaces = loadData(FILES.workspaces);
let tasks = loadData(FILES.tasks);
let notifications = loadData(FILES.notifications);
let activityLog = loadData(FILES.activity);

// ─── Multer for profile pictures ───────────────────────────────────────────────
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
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }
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

const createNotification = (userId, type, message, data = {}) => {
  const notif = {
    id: uuidv4(), userId, type, message, data,
    read: false, createdAt: new Date().toISOString()
  };
  notifications.push(notif);
  saveData(FILES.notifications, notifications);
  return notif;
};

// ─── Activity Log Helper ────────────────────────────────────────────────────────
// action: 'created' | 'updated' | 'completed' | 'uncompleted' | 'deleted'
const logActivity = (workspaceId, userId, action, taskSnapshot) => {
  const actor = users.find(u => u.id === userId);
  const entry = {
    id: uuidv4(),
    workspaceId,
    userId,
    actorName: actor ? actor.name : 'Unknown',
    actorAvatar: actor ? actor.avatar || null : null,
    action,
    taskId: taskSnapshot.id,
    taskTitle: taskSnapshot.title,
    taskPriority: taskSnapshot.priority || 'medium',
    taskCategory: taskSnapshot.category || 'other',
    createdAt: new Date().toISOString()
  };
  activityLog.push(entry);
  // Keep only last 1000 entries globally to avoid unbounded growth
  if (activityLog.length > 1000) activityLog = activityLog.slice(-1000);
  saveData(FILES.activity, activityLog);
  return entry;
};

// ─── AUTH ROUTES ───────────────────────────────────────────────────────────────
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'All fields are required' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    if (users.find(u => u.email === email)) return res.status(400).json({ error: 'Email already in use' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = {
      id: uuidv4(), name, email, password: hashedPassword,
      avatar: null, bio: '', createdAt: new Date().toISOString()
    };
    users.push(user);
    saveData(FILES.users, users);

    const token = jwt.sign({ userId: user.id }, JWT_SECRET);
    res.json({ token, user: publicUser(user) });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = users.find(u => u.email === email);
    if (!user) return res.status(400).json({ error: 'Invalid credentials' });
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ error: 'Invalid credentials' });
    const token = jwt.sign({ userId: user.id }, JWT_SECRET);
    res.json({ token, user: publicUser(user) });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const user = users.find(u => u.id === req.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(publicUser(user));
});

app.put('/api/auth/profile', authMiddleware, (req, res) => {
  const idx = users.findIndex(u => u.id === req.userId);
  if (idx === -1) return res.status(404).json({ error: 'User not found' });
  const { name, bio, avatar } = req.body;
  if (name) users[idx].name = name;
  if (bio !== undefined) users[idx].bio = bio;
  if (avatar !== undefined) users[idx].avatar = avatar;
  users[idx].updatedAt = new Date().toISOString();
  saveData(FILES.users, users);
  res.json(publicUser(users[idx]));
});

// ─── WORKSPACE ROUTES ──────────────────────────────────────────────────────────
app.post('/api/workspaces', authMiddleware, (req, res) => {
  const { name, description } = req.body;
  if (!name) return res.status(400).json({ error: 'Workspace name is required' });

  const workspace = {
    id: uuidv4(), name, description: description || '',
    owner: req.userId,
    members: [{ userId: req.userId, role: 'owner', joinedAt: new Date().toISOString() }],
    inviteCode: generateInviteCode(name),
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  };
  workspaces.push(workspace);
  saveData(FILES.workspaces, workspaces);

  // Return with member details
  const enriched = enrichWorkspace(workspace);
  res.json(enriched);
});

app.get('/api/workspaces', authMiddleware, (req, res) => {
  const myWorkspaces = workspaces.filter(w => w.members.some(m => m.userId === req.userId));
  res.json(myWorkspaces.map(enrichWorkspace));
});

app.get('/api/workspaces/:id', authMiddleware, (req, res) => {
  const ws = workspaces.find(w => w.id === req.params.id);
  if (!ws) return res.status(404).json({ error: 'Workspace not found' });
  if (!ws.members.some(m => m.userId === req.userId)) return res.status(403).json({ error: 'Not a member' });
  res.json(enrichWorkspace(ws));
});

app.post('/api/workspaces/join', authMiddleware, (req, res) => {
  const { inviteCode } = req.body;
  if (!inviteCode) return res.status(400).json({ error: 'Invite code required' });

  const wsIdx = workspaces.findIndex(w => w.inviteCode === inviteCode.trim().toUpperCase());
  if (wsIdx === -1) return res.status(404).json({ error: 'Invalid invite code' });

  const ws = workspaces[wsIdx];
  if (ws.members.some(m => m.userId === req.userId)) {
    return res.status(400).json({ error: 'Already a member' });
  }

  ws.members.push({ userId: req.userId, role: 'member', joinedAt: new Date().toISOString() });
  ws.updatedAt = new Date().toISOString();
  workspaces[wsIdx] = ws;
  saveData(FILES.workspaces, workspaces);

  // Notify owner
  const joiner = users.find(u => u.id === req.userId);
  const ownerNotif = createNotification(ws.owner, 'member_joined',
    `${joiner?.name || 'Someone'} joined your workspace "${ws.name}"`,
    { workspaceId: ws.id, userId: req.userId }
  );

  const enriched = enrichWorkspace(ws);
  // Emit socket event
  io.to(`workspace:${ws.id}`).emit('member-joined', { workspace: enriched, userId: req.userId });
  io.to(`user:${ws.owner}`).emit('notification', ownerNotif);

  res.json(enriched);
});

app.put('/api/workspaces/:id', authMiddleware, (req, res) => {
  const wsIdx = workspaces.findIndex(w => w.id === req.params.id);
  if (wsIdx === -1) return res.status(404).json({ error: 'Workspace not found' });
  const ws = workspaces[wsIdx];
  if (ws.owner !== req.userId) return res.status(403).json({ error: 'Only owner can edit workspace' });

  const { name, description } = req.body;
  if (name) ws.name = name;
  if (description !== undefined) ws.description = description;
  ws.updatedAt = new Date().toISOString();
  workspaces[wsIdx] = ws;
  saveData(FILES.workspaces, workspaces);

  const enriched = enrichWorkspace(ws);
  io.to(`workspace:${ws.id}`).emit('workspace-updated', enriched);
  res.json(enriched);
});

app.post('/api/workspaces/:id/regenerate-code', authMiddleware, (req, res) => {
  const wsIdx = workspaces.findIndex(w => w.id === req.params.id);
  if (wsIdx === -1) return res.status(404).json({ error: 'Not found' });
  if (workspaces[wsIdx].owner !== req.userId) return res.status(403).json({ error: 'Owner only' });
  workspaces[wsIdx].inviteCode = generateInviteCode(workspaces[wsIdx].name);
  workspaces[wsIdx].updatedAt = new Date().toISOString();
  saveData(FILES.workspaces, workspaces);
  res.json({ inviteCode: workspaces[wsIdx].inviteCode });
});

app.delete('/api/workspaces/:id/members/:userId', authMiddleware, (req, res) => {
  const wsIdx = workspaces.findIndex(w => w.id === req.params.id);
  if (wsIdx === -1) return res.status(404).json({ error: 'Not found' });
  const ws = workspaces[wsIdx];
  if (ws.owner !== req.userId) return res.status(403).json({ error: 'Owner only' });
  if (req.params.userId === req.userId) return res.status(400).json({ error: 'Cannot remove yourself' });

  ws.members = ws.members.filter(m => m.userId !== req.params.userId);
  ws.updatedAt = new Date().toISOString();
  workspaces[wsIdx] = ws;
  saveData(FILES.workspaces, workspaces);

  // Notify removed user
  const removedNotif = createNotification(req.params.userId, 'member_removed',
    `You were removed from workspace "${ws.name}"`,
    { workspaceId: ws.id }
  );
  io.to(`user:${req.params.userId}`).emit('notification', removedNotif);
  io.to(`workspace:${ws.id}`).emit('member-removed', { workspaceId: ws.id, userId: req.params.userId });

  res.json({ success: true });
});

app.delete('/api/workspaces/:id', authMiddleware, (req, res) => {
  const wsIdx = workspaces.findIndex(w => w.id === req.params.id);
  if (wsIdx === -1) return res.status(404).json({ error: 'Not found' });
  const ws = workspaces[wsIdx];
  if (ws.owner !== req.userId) return res.status(403).json({ error: 'Owner only' });

  // Delete all tasks in workspace
  tasks = tasks.filter(t => t.workspaceId !== ws.id);
  saveData(FILES.tasks, tasks);

  // Notify all members
  ws.members.forEach(m => {
    if (m.userId !== req.userId) {
      createNotification(m.userId, 'workspace_deleted',
        `Workspace "${ws.name}" was deleted by the owner`,
        { workspaceId: ws.id }
      );
    }
  });

  io.to(`workspace:${ws.id}`).emit('workspace-deleted', { workspaceId: ws.id });
  workspaces.splice(wsIdx, 1);
  saveData(FILES.workspaces, workspaces);
  res.json({ success: true });
});

// ─── TASK ROUTES ───────────────────────────────────────────────────────────────
app.post('/api/tasks', authMiddleware, (req, res) => {
  const { workspaceId, title, description, priority, category, dueDate } = req.body;
  if (!workspaceId || !title) return res.status(400).json({ error: 'workspaceId and title are required' });

  const ws = workspaces.find(w => w.id === workspaceId);
  if (!ws) return res.status(404).json({ error: 'Workspace not found' });
  if (!ws.members.some(m => m.userId === req.userId)) return res.status(403).json({ error: 'Not a member' });

  const task = {
    id: uuidv4(), workspaceId, userId: req.userId,
    title, description: description || '',
    completed: false,
    priority: priority || 'medium',
    category: category || 'other',
    dueDate: dueDate || null,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  };
  tasks.push(task);
  saveData(FILES.tasks, tasks);

  const enrichedTask = enrichTask(task);
  const actEntry = logActivity(workspaceId, req.userId, 'created', task);
  io.to(`workspace:${workspaceId}`).emit('task-created', enrichedTask);
  io.to(`workspace:${workspaceId}`).emit('task-history-update', actEntry);
  res.json(enrichedTask);
});

app.get('/api/tasks/workspace/:workspaceId', authMiddleware, (req, res) => {
  const ws = workspaces.find(w => w.id === req.params.workspaceId);
  if (!ws) return res.status(404).json({ error: 'Workspace not found' });
  if (!ws.members.some(m => m.userId === req.userId)) return res.status(403).json({ error: 'Not a member' });

  const wsTasks = tasks.filter(t => t.workspaceId === req.params.workspaceId);
  res.json(wsTasks.map(enrichTask));
});

app.put('/api/tasks/:id', authMiddleware, (req, res) => {
  const taskIdx = tasks.findIndex(t => t.id === req.params.id);
  if (taskIdx === -1) return res.status(404).json({ error: 'Task not found' });
  if (tasks[taskIdx].userId !== req.userId) return res.status(403).json({ error: 'You can only edit your own tasks' });

  const { title, description, priority, category, dueDate } = req.body;
  if (title !== undefined) tasks[taskIdx].title = title;
  if (description !== undefined) tasks[taskIdx].description = description;
  if (priority !== undefined) tasks[taskIdx].priority = priority;
  if (category !== undefined) tasks[taskIdx].category = category;
  if (dueDate !== undefined) tasks[taskIdx].dueDate = dueDate;
  tasks[taskIdx].updatedAt = new Date().toISOString();
  saveData(FILES.tasks, tasks);

  const enrichedTask = enrichTask(tasks[taskIdx]);
  const actEntry = logActivity(tasks[taskIdx].workspaceId, req.userId, 'updated', tasks[taskIdx]);
  io.to(`workspace:${tasks[taskIdx].workspaceId}`).emit('task-updated', enrichedTask);
  io.to(`workspace:${tasks[taskIdx].workspaceId}`).emit('task-history-update', actEntry);
  res.json(enrichedTask);
});

app.delete('/api/tasks/:id', authMiddleware, (req, res) => {
  const taskIdx = tasks.findIndex(t => t.id === req.params.id);
  if (taskIdx === -1) return res.status(404).json({ error: 'Task not found' });
  if (tasks[taskIdx].userId !== req.userId) return res.status(403).json({ error: 'You can only delete your own tasks' });

  const task = tasks[taskIdx];
  const actEntry = logActivity(task.workspaceId, req.userId, 'deleted', task);
  tasks.splice(taskIdx, 1);
  saveData(FILES.tasks, tasks);

  io.to(`workspace:${task.workspaceId}`).emit('task-deleted', { id: task.id, workspaceId: task.workspaceId });
  io.to(`workspace:${task.workspaceId}`).emit('task-history-update', actEntry);
  res.json({ success: true });
});

app.patch('/api/tasks/:id/toggle', authMiddleware, (req, res) => {
  const taskIdx = tasks.findIndex(t => t.id === req.params.id);
  if (taskIdx === -1) return res.status(404).json({ error: 'Task not found' });
  if (tasks[taskIdx].userId !== req.userId) return res.status(403).json({ error: 'You can only toggle your own tasks' });

  tasks[taskIdx].completed = !tasks[taskIdx].completed;
  tasks[taskIdx].updatedAt = new Date().toISOString();
  saveData(FILES.tasks, tasks);

  const action = tasks[taskIdx].completed ? 'completed' : 'uncompleted';
  const enrichedTask = enrichTask(tasks[taskIdx]);
  const actEntry = logActivity(tasks[taskIdx].workspaceId, req.userId, action, tasks[taskIdx]);
  io.to(`workspace:${tasks[taskIdx].workspaceId}`).emit('task-toggled', enrichedTask);
  io.to(`workspace:${tasks[taskIdx].workspaceId}`).emit('task-history-update', actEntry);
  res.json(enrichedTask);
});

// ─── ACTIVITY LOG ROUTES ───────────────────────────────────────────────────────
app.get('/api/activity/:workspaceId', authMiddleware, (req, res) => {
  const ws = workspaces.find(w => w.id === req.params.workspaceId);
  if (!ws) return res.status(404).json({ error: 'Workspace not found' });
  if (!ws.members.some(m => m.userId === req.userId)) return res.status(403).json({ error: 'Not a member' });

  const wsActivity = activityLog
    .filter(e => e.workspaceId === req.params.workspaceId)
    .slice(-100)
    .reverse();
  res.json(wsActivity);
});

// ─── NOTIFICATION ROUTES ───────────────────────────────────────────────────────
app.get('/api/notifications', authMiddleware, (req, res) => {
  const myNotifs = notifications.filter(n => n.userId === req.userId).slice(-50).reverse();
  res.json(myNotifs);
});

app.patch('/api/notifications/:id/read', authMiddleware, (req, res) => {
  const idx = notifications.findIndex(n => n.id === req.params.id && n.userId === req.userId);
  if (idx !== -1) {
    notifications[idx].read = true;
    saveData(FILES.notifications, notifications);
  }
  res.json({ success: true });
});

app.patch('/api/notifications/read-all', authMiddleware, (req, res) => {
  notifications.forEach(n => { if (n.userId === req.userId) n.read = true; });
  saveData(FILES.notifications, notifications);
  res.json({ success: true });
});

// ─── ENRICH HELPERS ────────────────────────────────────────────────────────────
function enrichWorkspace(ws) {
  const members = ws.members.map(m => {
    const user = users.find(u => u.id === m.userId);
    return { ...m, user: user ? publicUser(user) : null };
  });
  return { ...ws, members };
}

function enrichTask(task) {
  const user = users.find(u => u.id === task.userId);
  return { ...task, user: user ? publicUser(user) : null };
}

// ─── SOCKET.IO ─────────────────────────────────────────────────────────────────
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'] }
});

// Track online users: userId -> Set of socketIds
const onlineUsers = {};

io.on('connection', (socket) => {
  console.log('Socket connected:', socket.id);

  // Auth socket with JWT
  socket.on('authenticate', (token) => {
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      socket.userId = decoded.userId;
      socket.join(`user:${decoded.userId}`);

      // Track presence
      if (!onlineUsers[decoded.userId]) onlineUsers[decoded.userId] = new Set();
      onlineUsers[decoded.userId].add(socket.id);

      // Broadcast presence to all workspace rooms the user is in
      const myWorkspaces = workspaces.filter(w => w.members.some(m => m.userId === decoded.userId));
      myWorkspaces.forEach(ws => {
        socket.to(`workspace:${ws.id}`).emit('presence-update', {
          userId: decoded.userId, online: true
        });
      });

      socket.emit('authenticated', { userId: decoded.userId });
    } catch {
      socket.emit('auth-error', 'Invalid token');
    }
  });

  socket.on('join-workspace', (workspaceId) => {
    const ws = workspaces.find(w => w.id === workspaceId);
    if (!ws) return;
    if (socket.userId && ws.members.some(m => m.userId === socket.userId)) {
      socket.join(`workspace:${workspaceId}`);
      if (!socket.workspaceRooms) socket.workspaceRooms = new Set();
      socket.workspaceRooms.add(workspaceId);

      // Send current online users in this workspace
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

  socket.on('disconnect', () => {
    console.log('Socket disconnected:', socket.id);
    if (socket.userId) {
      if (onlineUsers[socket.userId]) {
        onlineUsers[socket.userId].delete(socket.id);
        if (onlineUsers[socket.userId].size === 0) {
          delete onlineUsers[socket.userId];
          // Broadcast offline status
          const myWorkspaces = workspaces.filter(w => w.members.some(m => m.userId === socket.userId));
          myWorkspaces.forEach(ws => {
            io.to(`workspace:${ws.id}`).emit('presence-update', {
              userId: socket.userId, online: false
            });
          });
        }
      }
    }
  });
});

const PORT = process.env.PORT || 5001;
server.listen(PORT, () => console.log(`[Server] Todo Collab running on port ${PORT}`));
