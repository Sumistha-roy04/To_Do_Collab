const { Server } = require('socket.io');
const config = require('./config');
const { verifyToken } = require('./auth');
const { Workspace } = require('./models');

// Wires Socket.IO onto the HTTP server and returns the realtime helpers used by the routes.
function attachRealtime(server) {
  const io = new Server(server, {
    cors: { origin: config.clientOrigins.length ? config.clientOrigins : '*' },
  });
  const onlineUsers = new Map(); // userId -> Set(socketId)

  const broadcastPresence = async (userId, online) => {
    const workspaces = await Workspace.find({ 'members.userId': userId }, { id: 1 });
    workspaces.forEach((ws) => io.to(`workspace:${ws.id}`).emit('presence-update', { userId, online }));
  };

  io.on('connection', (socket) => {
    socket.on('authenticate', async (token) => {
      try {
        const userId = verifyToken(token);
        socket.userId = userId;
        socket.join(`user:${userId}`);
        if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
        onlineUsers.get(userId).add(socket.id);
        socket.emit('authenticated', { userId });
        await broadcastPresence(userId, true);
      } catch {
        socket.emit('auth-error', 'Invalid token');
      }
    });

    socket.on('join-workspace', async (workspaceId) => {
      try {
        if (!socket.userId || typeof workspaceId !== 'string') return;
        const ws = await Workspace.findOne({ id: workspaceId });
        if (!ws || !ws.members.some((m) => m.userId === socket.userId)) return;
        socket.join(`workspace:${workspaceId}`);
        const online = ws.members.map((m) => m.userId).filter((id) => onlineUsers.get(id)?.size);
        socket.emit('workspace-presence', { workspaceId, onlineUsers: online });
      } catch (err) {
        console.error('[Socket] join-workspace failed:', err.message);
      }
    });

    socket.on('leave-workspace', (workspaceId) => socket.leave(`workspace:${workspaceId}`));

    socket.on('disconnect', async () => {
      const sockets = socket.userId && onlineUsers.get(socket.userId);
      if (!sockets) return;
      sockets.delete(socket.id);
      if (sockets.size === 0) {
        onlineUsers.delete(socket.userId);
        try { await broadcastPresence(socket.userId, false); } catch { /* db hiccup, ignore */ }
      }
    });
  });

  return {
    io,
    toWorkspace: (workspaceId, event, payload) => io.to(`workspace:${workspaceId}`).emit(event, payload),
    toUser: (userId, event, payload) => io.to(`user:${userId}`).emit(event, payload),
    removeUserFromWorkspace: (userId, workspaceId) => io.in(`user:${userId}`).socketsLeave(`workspace:${workspaceId}`),
  };
}

module.exports = { attachRealtime };
