const express = require('express');
const { Task, PRIORITIES } = require('../models');
const { asyncHandler, isNonEmptyString, isDateString, HttpError } = require('../http');
const { enrichTask, enrichTasks, logActivity, getMemberWorkspace } = require('../services');

const router = express.Router();

// Validates the editable task fields. Returns { value } or { error }.
const readTaskFields = (body, { partial }) => {
  const out = {};
  const { title, description, priority, category, dueDate } = body || {};

  if (title !== undefined || !partial) {
    if (!isNonEmptyString(title, 200)) return { error: 'Title is required (max 200 characters)' };
    out.title = title.trim();
  }
  if (description !== undefined) {
    if (typeof description !== 'string' || description.length > 2000) return { error: 'Description is too long' };
    out.description = description;
  }
  if (priority !== undefined) {
    if (!PRIORITIES.includes(priority)) return { error: `Priority must be one of ${PRIORITIES.join(', ')}` };
    out.priority = priority;
  }
  if (category !== undefined) {
    if (!isNonEmptyString(category, 40)) return { error: 'Invalid category' };
    out.category = category.trim();
  }
  if (dueDate !== undefined) {
    if (dueDate !== null && dueDate !== '' && !isDateString(dueDate)) return { error: 'Due date must be YYYY-MM-DD' };
    out.dueDate = dueDate || null;
  }
  return { value: out };
};

// Loads a task that belongs to the caller (only owners may change their tasks).
const getOwnTask = async (taskId, userId, verb) => {
  const task = await Task.findOne({ id: taskId });
  if (!task) throw new HttpError(404, 'Task not found');
  if (task.userId !== userId) throw new HttpError(403, `You can only ${verb} your own tasks`);
  return task;
};

const broadcast = (req, task, event, payload, activity) => {
  const rt = req.app.locals.realtime;
  rt.toWorkspace(task.workspaceId, event, payload);
  rt.toWorkspace(task.workspaceId, 'task-history-update', activity);
};

router.post('/', asyncHandler(async (req, res) => {
  const { workspaceId } = req.body || {};
  if (!isNonEmptyString(workspaceId)) return res.status(400).json({ error: 'workspaceId and title are required' });
  const { value, error } = readTaskFields(req.body, { partial: false });
  if (error) return res.status(400).json({ error });

  await getMemberWorkspace(workspaceId, req.userId);
  const task = await Task.create({ ...value, workspaceId, userId: req.userId });

  const enriched = await enrichTask(task);
  const activity = await logActivity(workspaceId, req.userId, 'created', task);
  broadcast(req, task, 'task-created', enriched, activity);
  return res.status(201).json(enriched);
}));

router.get('/workspace/:workspaceId', asyncHandler(async (req, res) => {
  await getMemberWorkspace(req.params.workspaceId, req.userId);
  const tasks = await Task.find({ workspaceId: req.params.workspaceId }).sort({ createdAt: 1 });
  return res.json(await enrichTasks(tasks));
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const task = await getOwnTask(req.params.id, req.userId, 'edit');
  const { value, error } = readTaskFields(req.body, { partial: true });
  if (error) return res.status(400).json({ error });

  Object.assign(task, value, { updatedAt: new Date().toISOString() });
  await task.save();

  const enriched = await enrichTask(task);
  const activity = await logActivity(task.workspaceId, req.userId, 'updated', task);
  broadcast(req, task, 'task-updated', enriched, activity);
  return res.json(enriched);
}));

router.patch('/:id/toggle', asyncHandler(async (req, res) => {
  const task = await getOwnTask(req.params.id, req.userId, 'toggle');
  task.completed = !task.completed;
  task.updatedAt = new Date().toISOString();
  await task.save();

  const enriched = await enrichTask(task);
  const activity = await logActivity(task.workspaceId, req.userId, task.completed ? 'completed' : 'uncompleted', task);
  broadcast(req, task, 'task-toggled', enriched, activity);
  return res.json(enriched);
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const task = await getOwnTask(req.params.id, req.userId, 'delete');
  const activity = await logActivity(task.workspaceId, req.userId, 'deleted', task);
  await Task.deleteOne({ id: task.id });
  broadcast(req, task, 'task-deleted', { id: task.id, workspaceId: task.workspaceId }, activity);
  return res.json({ success: true });
}));

module.exports = router;
