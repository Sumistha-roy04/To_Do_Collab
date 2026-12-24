import { Router } from 'express';
import { ActivityModel, NotificationModel } from '../models';
import { asyncHandler, type AuthedRequest } from '../http';
import { getMemberWorkspace } from '../services';

const h = asyncHandler<AuthedRequest>;

export const activityRouter = Router();
activityRouter.get('/:workspaceId', h(async (req, res) => {
  await getMemberWorkspace(req.params.workspaceId, req.userId);
  const entries = await ActivityModel.find({ workspaceId: req.params.workspaceId }).sort({ createdAt: -1 }).limit(100);
  return res.json(entries.map((e) => e.toObject()));
}));

export const notificationsRouter = Router();
notificationsRouter.get('/', h(async (req, res) => {
  const list = await NotificationModel.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(50);
  return res.json(list.map((n) => n.toObject()));
}));
notificationsRouter.patch('/read-all', h(async (req, res) => {
  await NotificationModel.updateMany({ userId: req.userId }, { read: true });
  return res.json({ success: true });
}));
notificationsRouter.patch('/:id/read', h(async (req, res) => {
  await NotificationModel.updateOne({ id: req.params.id, userId: req.userId }, { read: true });
  return res.json({ success: true });
}));
