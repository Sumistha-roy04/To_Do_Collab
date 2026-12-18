const express = require('express');
const { Workspace, Task, Activity, User } = require('../models');
const { asyncHandler, isNonEmptyString } = require('../http');
const {
  enrichWorkspace, enrichWorkspaces, createNotification,
  getMemberWorkspace, getOwnedWorkspace, generateInviteCode,
} = require('../services');

const router = express.Router();

router.post('/', asyncHandler(async (req, res) => {
  const { name, description } = req.body || {};
  if (!isNonEmptyString(name, 80)) return res.status(400).json({ error: 'Workspace name is required' });

  const workspace = await Workspace.create({
    name: name.trim(),
    description: typeof description === 'string' ? description.slice(0, 500) : '',
    owner: req.userId,
    members: [{ userId: req.userId, role: 'owner' }],
    inviteCode: await generateInviteCode(name),
  });
  return res.status(201).json(await enrichWorkspace(workspace));
}));

router.get('/', asyncHandler(async (req, res) => {
  const mine = await Workspace.find({ 'members.userId': req.userId }).sort({ createdAt: 1 });
  return res.json(await enrichWorkspaces(mine));
}));

router.post('/join', asyncHandler(async (req, res) => {
  const { inviteCode } = req.body || {};
  if (!isNonEmptyString(inviteCode, 40)) return res.status(400).json({ error: 'Invite code required' });

  const ws = await Workspace.findOne({ inviteCode: inviteCode.trim().toUpperCase() });
  if (!ws) return res.status(404).json({ error: 'Invalid invite code' });
  if (ws.members.some((m) => m.userId === req.userId)) return res.status(400).json({ error: 'Already a member' });

  ws.members.push({ userId: req.userId, role: 'member' });
  ws.updatedAt = new Date().toISOString();
  await ws.save();

  const joiner = await User.findOne({ id: req.userId });
  const notif = await createNotification(ws.owner, 'member_joined',
    `${joiner ? joiner.name : 'Someone'} joined your workspace "${ws.name}"`,
    { workspaceId: ws.id, userId: req.userId });

  const enriched = await enrichWorkspace(ws);
  const rt = req.app.locals.realtime;
  rt.toWorkspace(ws.id, 'member-joined', { workspace: enriched, userId: req.userId });
  rt.toUser(ws.owner, 'notification', notif);
  return res.json(enriched);
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const ws = await getMemberWorkspace(req.params.id, req.userId);
  return res.json(await enrichWorkspace(ws));
}));

router.put('/:id', asyncHandler(async (req, res) => {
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
  req.app.locals.realtime.toWorkspace(ws.id, 'workspace-updated', enriched);
  return res.json(enriched);
}));

router.post('/:id/regenerate-code', asyncHandler(async (req, res) => {
  const ws = await getOwnedWorkspace(req.params.id, req.userId);
  ws.inviteCode = await generateInviteCode(ws.name);
  ws.updatedAt = new Date().toISOString();
  await ws.save();
  return res.json({ inviteCode: ws.inviteCode });
}));

router.delete('/:id/members/:userId', asyncHandler(async (req, res) => {
  const ws = await getOwnedWorkspace(req.params.id, req.userId);
  const target = req.params.userId;
  if (target === req.userId) return res.status(400).json({ error: 'Cannot remove yourself' });
  if (!ws.members.some((m) => m.userId === target)) return res.status(404).json({ error: 'Member not found' });

  ws.members = ws.members.filter((m) => m.userId !== target);
  ws.updatedAt = new Date().toISOString();
  await ws.save();

  const notif = await createNotification(target, 'member_removed',
    `You were removed from workspace "${ws.name}"`, { workspaceId: ws.id });

  const rt = req.app.locals.realtime;
  rt.toUser(target, 'notification', notif);
  rt.toWorkspace(ws.id, 'member-removed', { workspaceId: ws.id, userId: target });
  // Stop sending this workspace's live updates to the removed member.
  rt.removeUserFromWorkspace(target, ws.id);
  return res.json({ success: true });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const ws = await getOwnedWorkspace(req.params.id, req.userId);

  await Promise.all([
    Task.deleteMany({ workspaceId: ws.id }),
    Activity.deleteMany({ workspaceId: ws.id }),
  ]);
  await Promise.all(ws.members
    .filter((m) => m.userId !== req.userId)
    .map((m) => createNotification(m.userId, 'workspace_deleted',
      `Workspace "${ws.name}" was deleted by the owner`, { workspaceId: ws.id })));

  const rt = req.app.locals.realtime;
  rt.toWorkspace(ws.id, 'workspace-deleted', { workspaceId: ws.id });
  await Workspace.deleteOne({ id: ws.id });
  return res.json({ success: true });
}));

module.exports = router;
