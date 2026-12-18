const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

const now = () => new Date().toISOString();

const userSchema = new mongoose.Schema({
  id: { type: String, default: () => uuidv4(), unique: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  password: { type: String, required: true },
  avatar: { type: String, default: null },
  bio: { type: String, default: '' },
  createdAt: { type: String, default: now },
  updatedAt: String,
});

const memberSchema = new mongoose.Schema({
  userId: String,
  role: { type: String, enum: ['owner', 'member'], default: 'member' },
  joinedAt: { type: String, default: now },
}, { _id: false });

const workspaceSchema = new mongoose.Schema({
  id: { type: String, default: () => uuidv4(), unique: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  owner: { type: String, required: true },
  members: [memberSchema],
  inviteCode: { type: String, unique: true },
  createdAt: { type: String, default: now },
  updatedAt: String,
});
workspaceSchema.index({ 'members.userId': 1 });

const PRIORITIES = ['low', 'medium', 'high'];

const taskSchema = new mongoose.Schema({
  id: { type: String, default: () => uuidv4(), unique: true },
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
});

const notificationSchema = new mongoose.Schema({
  id: { type: String, default: () => uuidv4(), unique: true },
  userId: { type: String, required: true, index: true },
  type: String,
  message: String,
  data: { type: mongoose.Schema.Types.Mixed, default: {} },
  read: { type: Boolean, default: false },
  createdAt: { type: String, default: now },
});

const activitySchema = new mongoose.Schema({
  id: { type: String, default: () => uuidv4(), unique: true },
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
});

// toObject/toJSON without Mongo internals (_id, __v) and without the password hash.
const clean = { versionKey: false, transform: (_doc, ret) => { delete ret._id; delete ret.password; return ret; } };
[userSchema, workspaceSchema, taskSchema, notificationSchema, activitySchema].forEach((s) => {
  s.set('toObject', clean);
  s.set('toJSON', clean);
});

module.exports = {
  PRIORITIES,
  User: mongoose.model('User', userSchema),
  Workspace: mongoose.model('Workspace', workspaceSchema),
  Task: mongoose.model('Task', taskSchema),
  Notification: mongoose.model('Notification', notificationSchema),
  Activity: mongoose.model('Activity', activitySchema),
};
