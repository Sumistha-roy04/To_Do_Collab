import { Router } from 'express';
import { ActivityModel, TaskModel, User, WorkspaceModel } from '../models';
import { asyncHandler, isNonEmptyString, type AuthedRequest } from '../http';
import {
  createNotification, enrichWorkspace, enrichWorkspaces, generateInviteCode, getMemberWorkspace, getOwnedWorkspace,
} from '../services';
import { realtimeOf } from '../app-context';

const router = Router();
const h = asyncHandler<AuthedRequest>;

router.post('/', h(async (req, res) => {
  const { name, description } = req.body || {};
  if (!isNonEmptyString(name, 80)) return res.status(400).json({ error: 'Workspace name is required' });

  const workspace = await WorkspaceModel.create({
    name: name.trim(),
    description: typeof description === 'string' ? description.slice(0, 500) : '',
    owner: req.userId,
    members: [{ userId: req.userId, role: 'owner' }],
    inviteCode: await generateInviteCode(name),
  });
  return res.status(201).json(await enrichWorkspace(workspace));
}));

router.get('/', h(async (req, res) => {
  const mine = await WorkspaceModel.find({ 'members.userId': req.userId }).sort({ createdAt: 1 });
  return res.json(await enrichWorkspaces(mine));
}));

router.post('/join', h(async (req, res) => {
  const { inviteCode } = req.body || {};
  if (!isNonEmptyString(inviteCode, 40)) return res.status(400).json({ error: 'Invite code required' });

  const ws = await WorkspaceModel.findOne({ inviteCode: inviteCode.trim().toUpperCase() });
  if (!ws) return res.status(404).json({ error: 'Invalid invite code' });
  if (ws.members.some((m) => m.userId === req.userId)) return res.status(400).json({ error: 'Already a member' });

  ws.members.push({ userId: req.userId, role: 'member', joinedAt: new Date().toISOString() });
  ws.updatedAt = new Date().toISOString();
  await ws.save();

  const joiner = await User.findOne({ id: req.userId });
  const notif = await createNotification(ws.owner, 'member_joined',
    `${joiner ? joiner.name : 'Someone'} joined your workspace "${ws.name}"`,
    { workspaceId: ws.id, userId: req.userId });

  const enriched = await enrichWorkspace(ws);
  const rt = realtimeOf(req);
  rt.toWorkspace(ws.id, 'member-joined', { workspace: enriched, userId: req.userId });
  rt.toUser(ws.owner, 'notification', notif);
  return res.json(enriched);
}));

router.get('/:id', h(async (req, res) => {
  const ws = await getMemberWorkspace(req.params.id, req.userId);
  return res.json(await enrichWorkspace(ws));
}));

router.put('/:id', h(async (req, res) => {
  const ws = await getOwnedWorkspace(req.params.id, req.userId);
  const { name, description } = req.body || {};
  if (name !== undefined) {
    if (!isNonEmptyString(name, 80)) return res.status(400).json({ error: 'Workspace name is required' });
    ws.name = name.trim();
  }
  if (typeof description === 'string') ws.description = description.slice(0, 500);
  ws.updatedAt = new Date().toISOString();
  await ws.save();

  const enriched = await enrichWorkspace(ws);
  realtimeOf(req).toWorkspace(ws.id, 'workspace-updated', enriched);
  return res.json(enriched);
}));

router.post('/:id/regenerate-code', h(async (req, res) => {
  const ws = await getOwnedWorkspace(req.params.id, req.userId);
  ws.inviteCode = await generateInviteCode(ws.name);
  ws.updatedAt = new Date().toISOString();
  await ws.save();
  return res.json({ inviteCode: ws.inviteCode });
}));

router.delete('/:id/members/:userId', h(async (req, res) => {
  const ws = await getOwnedWorkspace(req.params.id, req.userId);
  const target = req.params.userId;
  if (target === req.userId) return res.status(400).json({ error: 'Cannot remove yourself' });
  if (!ws.members.some((m) => m.userId === target)) return res.status(404).json({ error: 'Member not found' });

  ws.members = ws.members.filter((m) => m.userId !== target);
  ws.updatedAt = new Date().toISOString();
  await ws.save();

  const notif = await createNotification(target, 'member_removed',
    `You were removed from workspace "${ws.name}"`, { workspaceId: ws.id });

  const rt = realtimeOf(req);
  rt.toUser(target, 'notification', notif);
  rt.toWorkspace(ws.id, 'member-removed', { workspaceId: ws.id, userId: target });
  // Stop sending this workspace's live updates to the removed member (on every server).
  rt.removeUserFromWorkspace(target, ws.id);
  return res.json({ success: true });
}));

router.delete('/:id', h(async (req, res) => {
  const ws = await getOwnedWorkspace(req.params.id, req.userId);

  await Promise.all([
    TaskModel.deleteMany({ workspaceId: ws.id }),
    ActivityModel.deleteMany({ workspaceId: ws.id }),
  ]);
  await Promise.all(ws.members
    .filter((m) => m.userId !== req.userId)
    .map((m) => createNotification(m.userId, 'workspace_deleted',
      `Workspace "${ws.name}" was deleted by the owner`, { workspaceId: ws.id })));

  realtimeOf(req).toWorkspace(ws.id, 'workspace-deleted', { workspaceId: ws.id });
  await WorkspaceModel.deleteOne({ id: ws.id });
  return res.json({ success: true });
}));

export default router;
