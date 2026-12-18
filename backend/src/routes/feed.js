const express = require('express');
const { Activity, Notification } = require('../models');
const { asyncHandler } = require('../http');
const { getMemberWorkspace } = require('../services');

const activity = express.Router();
activity.get('/:workspaceId', asyncHandler(async (req, res) => {
  await getMemberWorkspace(req.params.workspaceId, req.userId);
  const entries = await Activity.find({ workspaceId: req.params.workspaceId }).sort({ createdAt: -1 }).limit(100);
  return res.json(entries.map((e) => e.toObject()));
}));

const notifications = express.Router();
notifications.get('/', asyncHandler(async (req, res) => {
  const list = await Notification.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(50);
  return res.json(list.map((n) => n.toObject()));
}));
notifications.patch('/read-all', asyncHandler(async (req, res) => {
  await Notification.updateMany({ userId: req.userId }, { read: true });
  return res.json({ success: true });
}));
notifications.patch('/:id/read', asyncHandler(async (req, res) => {
  await Notification.updateOne({ id: req.params.id, userId: req.userId }, { read: true });
  return res.json({ success: true });
}));

module.exports = { activity, notifications };
