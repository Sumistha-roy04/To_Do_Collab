import { Router, type Request } from 'express';
import type { ActivityEntry, Priority } from '../../../shared/types';
import { PRIORITIES, TaskModel, type TaskDoc } from '../models';
import { asyncHandler, HttpError, isDateString, isNonEmptyString, type AuthedRequest } from '../http';
import { enrichTask, enrichTasks, getMemberWorkspace, logActivity } from '../services';
import { realtimeOf } from '../app-context';
import type { Payload } from '../realtime';

const router = Router();
const h = asyncHandler<AuthedRequest>;

type TaskFields = Partial<Pick<TaskDoc, 'title' | 'description' | 'priority' | 'category' | 'dueDate'>>;

/** Validates the editable task fields. Returns { value } or { error }. */
export function readTaskFields(body: unknown, { partial }: { partial: boolean }): { value?: TaskFields; error?: string } {
  const out: TaskFields = {};
  const { title, description, priority, category, dueDate } = (body || {}) as Record<string, unknown>;

  if (title !== undefined || !partial) {
    if (!isNonEmptyString(title, 200)) return { error: 'Title is required (max 200 characters)' };
    out.title = title.trim();
  }
  if (description !== undefined) {
    if (typeof description !== 'string' || description.length > 2000) return { error: 'Description is too long' };
    out.description = description;
  }
  if (priority !== undefined) {
    if (!PRIORITIES.includes(priority as Priority)) return { error: `Priority must be one of ${PRIORITIES.join(', ')}` };
    out.priority = priority as Priority;
  }
  if (category !== undefined) {
    if (!isNonEmptyString(category, 40)) return { error: 'Invalid category' };
    out.category = category.trim();
  }
  if (dueDate !== undefined) {
    if (dueDate !== null && dueDate !== '' && !isDateString(dueDate)) return { error: 'Due date must be YYYY-MM-DD' };
    out.dueDate = (dueDate as string) || null;
  }
  return { value: out };
}

/** Loads a task that belongs to the caller (only the author may change a task). */
async function getOwnTask(taskId: string, userId: string, verb: string) {
  const task = await TaskModel.findOne({ id: taskId });
  if (!task) throw new HttpError(404, 'Task not found');
  if (task.userId !== userId) throw new HttpError(403, `You can only ${verb} your own tasks`);
  return task;
}

function broadcast<E extends 'task-created' | 'task-updated' | 'task-toggled' | 'task-deleted'>(
  req: Request, workspaceId: string, event: E, payload: Payload<E>, activity: ActivityEntry,
) {
  const rt = realtimeOf(req);
  rt.toWorkspace(workspaceId, event, payload);
  rt.toWorkspace(workspaceId, 'task-history-update', activity);
}

router.post('/', h(async (req, res) => {
  const { workspaceId } = req.body || {};
  if (!isNonEmptyString(workspaceId)) return res.status(400).json({ error: 'workspaceId and title are required' });
  const { value, error } = readTaskFields(req.body, { partial: false });
  if (error) return res.status(400).json({ error });

  await getMemberWorkspace(workspaceId, req.userId);
  const task = await TaskModel.create({ ...value, workspaceId, userId: req.userId });

  const enriched = await enrichTask(task);
  const activity = await logActivity(workspaceId, req.userId, 'created', task);
  broadcast(req, workspaceId, 'task-created', enriched, activity);
  return res.status(201).json(enriched);
}));

router.get('/workspace/:workspaceId', h(async (req, res) => {
  await getMemberWorkspace(req.params.workspaceId, req.userId);
  const tasks = await TaskModel.find({ workspaceId: req.params.workspaceId }).sort({ createdAt: 1 });
  return res.json(await enrichTasks(tasks));
}));

router.put('/:id', h(async (req, res) => {
  const task = await getOwnTask(req.params.id, req.userId, 'edit');
  const { value, error } = readTaskFields(req.body, { partial: true });
  if (error) return res.status(400).json({ error });

  Object.assign(task, value, { updatedAt: new Date().toISOString() });
  await task.save();

  const enriched = await enrichTask(task);
  const activity = await logActivity(task.workspaceId, req.userId, 'updated', task);
  broadcast(req, task.workspaceId, 'task-updated', enriched, activity);
  return res.json(enriched);
}));

router.patch('/:id/toggle', h(async (req, res) => {
  const task = await getOwnTask(req.params.id, req.userId, 'toggle');
  task.completed = !task.completed;
  task.updatedAt = new Date().toISOString();
  await task.save();

  const enriched = await enrichTask(task);
  const activity = await logActivity(task.workspaceId, req.userId, task.completed ? 'completed' : 'uncompleted', task);
  broadcast(req, task.workspaceId, 'task-toggled', enriched, activity);
  return res.json(enriched);
}));

router.delete('/:id', h(async (req, res) => {
  const task = await getOwnTask(req.params.id, req.userId, 'delete');
  const activity = await logActivity(task.workspaceId, req.userId, 'deleted', task);
  await TaskModel.deleteOne({ id: task.id });
  broadcast(req, task.workspaceId, 'task-deleted', { id: task.id, workspaceId: task.workspaceId }, activity);
  return res.json({ success: true });
}));

export default router;
