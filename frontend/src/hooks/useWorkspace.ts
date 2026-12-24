import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Task, Workspace } from '@shared/types';
import { api, apiError } from '../lib/api';
import { useSocket } from '../contexts/SocketContext';
import { useToast } from '../contexts/ToastContext';
import { upsertTask } from '../utils/tasks';

/** Loads a workspace and its tasks, keeps them in sync over Socket.IO and exposes task actions. */
export function useWorkspace(workspaceId: string | undefined, currentUserId: string | undefined) {
  const { socket, joinWorkspace, leaveWorkspace } = useSocket();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      api.get<Workspace>(`/workspaces/${workspaceId}`),
      api.get<Task[]>(`/tasks/workspace/${workspaceId}`),
    ])
      .then(([ws, list]) => {
        if (cancelled) return;
        setWorkspace(ws.data);
        setTasks(list.data);
      })
      .catch(() => {
        if (cancelled) return;
        showToast('Failed to load workspace', 'error');
        navigate('/workspaces');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [workspaceId, navigate, showToast]);

  useEffect(() => {
    if (!workspaceId || !socket) return undefined;
    joinWorkspace(workspaceId);
    return () => leaveWorkspace(workspaceId);
  }, [workspaceId, socket, joinWorkspace, leaveWorkspace]);

  useEffect(() => {
    if (!socket) return undefined;
    const onTask = (task: Task) => setTasks((prev) => upsertTask(prev, task));
    const onTaskDeleted = ({ id }: { id: string }) => setTasks((prev) => prev.filter((t) => t.id !== id));
    const onMemberJoined = ({ workspace: ws }: { workspace: Workspace }) => {
      setWorkspace(ws);
      showToast('A new member joined!', 'info');
    };
    const onMemberRemoved = ({ userId }: { userId: string }) => {
      if (userId === currentUserId) {
        showToast('You were removed from this workspace', 'warning');
        navigate('/workspaces');
        return;
      }
      setWorkspace((prev) => (prev ? { ...prev, members: prev.members.filter((m) => m.userId !== userId) } : prev));
      setTasks((prev) => prev.filter((t) => t.userId !== userId));
    };
    const onWorkspaceDeleted = () => {
      showToast('This workspace was deleted', 'warning');
      navigate('/workspaces');
    };

    socket.on('task-created', onTask);
    socket.on('task-updated', onTask);
    socket.on('task-toggled', onTask);
    socket.on('task-deleted', onTaskDeleted);
    socket.on('member-joined', onMemberJoined);
    socket.on('member-removed', onMemberRemoved);
    socket.on('workspace-updated', setWorkspace);
    socket.on('workspace-deleted', onWorkspaceDeleted);
    return () => {
      socket.off('task-created', onTask);
      socket.off('task-updated', onTask);
      socket.off('task-toggled', onTask);
      socket.off('task-deleted', onTaskDeleted);
      socket.off('member-joined', onMemberJoined);
      socket.off('member-removed', onMemberRemoved);
      socket.off('workspace-updated', setWorkspace);
      socket.off('workspace-deleted', onWorkspaceDeleted);
    };
  }, [socket, navigate, showToast, currentUserId]);

  const toggleTask = useCallback(async (task: Task) => {
    if (task.userId !== currentUserId) return;
    try {
      const res = await api.patch<Task>(`/tasks/${task.id}/toggle`);
      setTasks((prev) => upsertTask(prev, res.data));
    } catch (err) { showToast(apiError(err, 'Failed to update task'), 'error'); }
  }, [currentUserId, showToast]);

  const deleteTask = useCallback(async (taskId: string) => {
    try {
      await api.delete(`/tasks/${taskId}`);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      showToast('Task deleted', 'success');
    } catch (err) { showToast(apiError(err, 'Failed to delete'), 'error'); }
  }, [showToast]);

  const removeMember = useCallback(async (userId: string) => {
    if (!workspaceId) return;
    try {
      await api.delete(`/workspaces/${workspaceId}/members/${userId}`);
      showToast('Member removed', 'success');
    } catch (err) { showToast(apiError(err, 'Failed to remove'), 'error'); }
  }, [workspaceId, showToast]);

  const addLocalTask = useCallback((task: Task) => setTasks((prev) => upsertTask(prev, task)), []);

  return { workspace, setWorkspace, tasks, loading, toggleTask, deleteTask, removeMember, addLocalTask };
}
