import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useSocket } from '../contexts/SocketContext';
import { API_BASE } from '../config';
import {
  Plus, Search, Bell, ChevronLeft, Settings, Users,
  Filter, CheckSquare, Clock, AlertTriangle, RefreshCw,
  Copy, UserMinus, Trash2, Edit3, X, LogOut, Hash,
  TrendingUp, CheckCircle2, Circle, MoreHorizontal, Menu, History
} from 'lucide-react';
import AddTaskModal from '../components/AddTaskModal';
import EditTaskModal from '../components/EditTaskModal';
import SearchModal from '../components/SearchModal';
import NotificationPanel from '../components/NotificationPanel';
import WorkspaceSettingsModal from '../components/WorkspaceSettingsModal';
import ActivityFeed from '../components/ActivityFeed';

export interface Task {
  id: string; workspaceId: string; userId: string;
  title: string; description: string; completed: boolean;
  priority: 'low' | 'medium' | 'high'; category: string;
  dueDate: string | null; createdAt: string; updatedAt: string;
  user?: { id: string; name: string; avatar: string | null };
}

export interface Member {
  userId: string; role: string; joinedAt: string;
  user?: { id: string; name: string; avatar: string | null; email: string };
}

export interface Workspace {
  id: string; name: string; description: string; owner: string;
  members: Member[]; inviteCode: string; createdAt: string;
}

type FilterType = 'all' | 'my' | 'completed' | 'pending' | 'high' | 'history';

export default function DashboardPage() {
  const { id: wsId } = useParams<{ id: string }>();
  const { user, token } = useAuth();
  const { showToast } = useToast();
  const { socket, onlineUsers, joinWorkspace, leaveWorkspace } = useSocket();
  const navigate = useNavigate();

  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterType>('all');
  const [filterUser, setFilterUser] = useState<string>('all');
  const [filterPriority, setFilterPriority] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');

  const [showAddTask, setShowAddTask] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const [showFilterBar, setShowFilterBar] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const api = useCallback(() => axios.create({
    baseURL: API_BASE, headers: { Authorization: `Bearer ${token}` }
  }), [token]);

  // Fetch workspace + tasks
  const fetchAll = async () => {
    if (!wsId) return;
    try {
      const [wsRes, taskRes] = await Promise.all([
        api().get(`/workspaces/${wsId}`),
        api().get(`/tasks/workspace/${wsId}`)
      ]);
      setWorkspace(wsRes.data);
      setTasks(taskRes.data);
    } catch {
      showToast('Failed to load workspace', 'error');
      navigate('/workspaces');
    } finally { setLoading(false); }
  };

  useEffect(() => { fetchAll(); }, [wsId]);

  // Join socket room for real-time
  useEffect(() => {
    if (wsId && socket) {
      joinWorkspace(wsId);
      return () => leaveWorkspace(wsId);
    }
  }, [wsId, socket]);

  // Socket event listeners
  useEffect(() => {
    if (!socket) return;
    const onTaskCreated = (task: Task) => setTasks(prev => [...prev, task]);
    const onTaskUpdated = (task: Task) => setTasks(prev => prev.map(t => t.id === task.id ? task : t));
    const onTaskDeleted = ({ id }: { id: string }) => setTasks(prev => prev.filter(t => t.id !== id));
    const onTaskToggled = (task: Task) => setTasks(prev => prev.map(t => t.id === task.id ? task : t));
    const onMemberJoined = ({ workspace: ws }: { workspace: Workspace }) => { setWorkspace(ws); showToast('A new member joined!', 'info'); };
    const onMemberRemoved = ({ userId }: { workspaceId: string; userId: string }) => {
      setWorkspace(prev => prev ? { ...prev, members: prev.members.filter(m => m.userId !== userId) } : prev);
    };
    const onWsUpdated = (ws: Workspace) => setWorkspace(ws);
    const onWsDeleted = () => { showToast('This workspace was deleted', 'warning'); navigate('/workspaces'); };

    socket.on('task-created', onTaskCreated);
    socket.on('task-updated', onTaskUpdated);
    socket.on('task-deleted', onTaskDeleted);
    socket.on('task-toggled', onTaskToggled);
    socket.on('member-joined', onMemberJoined);
    socket.on('member-removed', onMemberRemoved);
    socket.on('workspace-updated', onWsUpdated);
    socket.on('workspace-deleted', onWsDeleted);

    return () => {
      socket.off('task-created', onTaskCreated);
      socket.off('task-updated', onTaskUpdated);
      socket.off('task-deleted', onTaskDeleted);
      socket.off('task-toggled', onTaskToggled);
      socket.off('member-joined', onMemberJoined);
      socket.off('member-removed', onMemberRemoved);
      socket.off('workspace-updated', onWsUpdated);
      socket.off('workspace-deleted', onWsDeleted);
    };
  }, [socket, navigate]);

  const toggleTask = async (task: Task) => {
    if (task.userId !== user?.id) return;
    try {
      await api().patch(`/tasks/${task.id}/toggle`);
    } catch { showToast('Failed to update task', 'error'); }
  };

  const deleteTask = async (taskId: string) => {
    try {
      await api().delete(`/tasks/${taskId}`);
      showToast('Task deleted', 'success');
    } catch { showToast('Failed to delete', 'error'); }
  };

  // Filter tasks
  const getFilteredTasks = (taskList: Task[]) => {
    return taskList.filter(t => {
      if (filter === 'my' && t.userId !== user?.id) return false;
      if (filter === 'completed' && !t.completed) return false;
      if (filter === 'pending' && t.completed) return false;
      if (filter === 'high' && t.priority !== 'high') return false;
      if (filterUser !== 'all' && t.userId !== filterUser) return false;
      if (filterPriority !== 'all' && t.priority !== filterPriority) return false;
      if (filterCategory !== 'all' && t.category !== filterCategory) return false;
      return true;
    });
  };

  const myTasks = getFilteredTasks(tasks.filter(t => t.userId === user?.id));
  const friendTasks = tasks.filter(t => t.userId !== user?.id);

  // Group friend tasks by user
  const friendsByUser = workspace?.members
    .filter(m => m.userId !== user?.id)
    .map(m => ({
      member: m,
      tasks: getFilteredTasks(friendTasks.filter(t => t.userId === m.userId))
    })) ?? [];

  // Stats
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.completed).length;
  const pendingTasks = totalTasks - completedTasks;
  const myCompleted = tasks.filter(t => t.userId === user?.id && t.completed).length;
  const myTotal = tasks.filter(t => t.userId === user?.id).length;

  const getMemberProgress = (uid: string) => {
    const memberTasks = tasks.filter(t => t.userId === uid);
    if (!memberTasks.length) return 0;
    return Math.round((memberTasks.filter(t => t.completed).length / memberTasks.length) * 100);
  };

  const getDueLabel = (dueDate: string | null, completed: boolean) => {
    if (!dueDate) return null;
    if (completed) return { label: 'Done', cls: 'due-done' };
    const d = new Date(dueDate);
    const now = new Date();
    const diffMs = d.getTime() - now.getTime();
    const diffDays = Math.ceil(diffMs / 86400000);
    if (diffDays < 0) return { label: 'Overdue', cls: 'due-overdue' };
    if (diffDays === 0) return { label: 'Today', cls: 'due-soon' };
    if (diffDays === 1) return { label: 'Tomorrow', cls: 'due-soon' };
    return { label: `${diffDays}d`, cls: 'due-normal' };
  };

  const priorityClass = (p: string) =>
    p === 'high' ? 'priority-high' : p === 'medium' ? 'priority-medium' : 'priority-low';

  const catClass = (c: string) => `cat-${c}` as string;

  const Avatar = ({ user: u, size = 8 }: { user?: { name: string; avatar: string | null } | null; size?: number }) => {
    if (!u) return <div className={`w-${size} h-${size} rounded-full bg-gray-600`} />;
    return u.avatar
      ? <img src={u.avatar} alt={u.name} className={`w-${size} h-${size} rounded-full object-cover flex-shrink-0`} />
      : <div className={`w-${size} h-${size} rounded-full bg-brand-600/30 flex items-center justify-center flex-shrink-0`}>
          <span className={`${size <= 8 ? 'text-xs' : 'text-sm'} font-bold text-brand-400`}>{u.name[0]?.toUpperCase()}</span>
        </div>;
  };

  const TaskRow = ({ task, isOwn }: { task: Task; isOwn: boolean }) => {
    const [menuOpen, setMenuOpen] = useState(false);
    const due = getDueLabel(task.dueDate, task.completed);

    return (
      <div className={`task-card group relative ${task.completed ? 'completed' : ''}`}>
        <div className="flex items-start gap-3">
          {/* Checkbox */}
          <button
            onClick={() => isOwn && toggleTask(task)}
            className={`task-checkbox mt-0.5 ${task.completed ? 'checked' : ''} ${!isOwn ? 'readonly' : 'hover:border-brand-400'}`}
            disabled={!isOwn}
            title={isOwn ? 'Toggle completion' : 'Read-only'}
          >
            {task.completed && <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 12 12">
              <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>}
          </button>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <p className={`font-medium text-sm ${task.completed ? 'line-through' : ''}`}
              style={{ color: task.completed ? 'var(--text-muted)' : 'var(--text-primary)' }}>
              {task.title}
            </p>
            {task.description && (
              <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>{task.description}</p>
            )}
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className={`text-xs px-2 py-0.5 rounded-full ${priorityClass(task.priority)}`}>
                {task.priority}
              </span>
              <span className={`text-xs px-2 py-0.5 rounded-full ${catClass(task.category)}`}>
                {task.category}
              </span>
              {due && (
                <span className={`text-xs flex items-center gap-1 ${due.cls}`}>
                  <Clock className="w-3 h-3" /> {due.label}
                </span>
              )}
            </div>
          </div>

          {/* Actions (own tasks only) */}
          {isOwn && (
            <div className="relative">
              <button onClick={() => setMenuOpen(!menuOpen)}
                className="p-1 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity hover:bg-white/10"
                style={{ color: 'var(--text-muted)' }}>
                <MoreHorizontal className="w-4 h-4" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-full mt-1 z-20 glass-strong rounded-xl shadow-2xl py-1 min-w-36 animate-scale-in"
                  onMouseLeave={() => setMenuOpen(false)}>
                  <button onClick={() => { setEditingTask(task); setMenuOpen(false); }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-white/5 transition-colors"
                    style={{ color: 'var(--text-secondary)' }}>
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button onClick={() => { deleteTask(task.id); setMenuOpen(false); }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-red-500/10 transition-colors text-red-400">
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg-primary)' }}>
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-brand-600 animate-pulse flex items-center justify-center">
          <CheckSquare className="w-5 h-5 text-white" />
        </div>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Loading workspace…</p>
      </div>
    </div>
  );

  if (!workspace) return null;

  const isOwner = workspace.owner === user?.id;

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg-primary)' }}>
      {/* Top Navbar */}
      <nav className="border-b sticky top-0 z-30 flex-shrink-0"
        style={{ background: 'rgba(15,15,26,0.95)', backdropFilter: 'blur(20px)', borderColor: 'var(--border)' }}>
        <div className="px-4 h-14 flex items-center gap-3">
          {/* Left */}
          <button onClick={() => navigate('/workspaces')}
            className="p-1.5 rounded-lg hover:bg-white/5 transition-colors flex-shrink-0"
            style={{ color: 'var(--text-muted)' }}>
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="w-7 h-7 rounded-lg bg-brand-600 flex items-center justify-center flex-shrink-0">
            <CheckSquare className="w-3.5 h-3.5 text-white" />
          </div>
          <div className="flex flex-col leading-tight min-w-0">
            <span className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{workspace.name}</span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{workspace.members.length} members</span>
          </div>

          <div className="flex-1" />

          {/* Right actions */}
          <button onClick={() => setShowSearch(true)}
            className="p-2 rounded-lg hover:bg-white/5 transition-colors hidden sm:block"
            style={{ color: 'var(--text-muted)' }} title="Search">
            <Search className="w-4.5 h-4.5" />
          </button>
          <button onClick={() => setShowMembers(!showMembers)}
            className="p-2 rounded-lg hover:bg-white/5 transition-colors hidden sm:block"
            style={{ color: 'var(--text-muted)' }} title="Members">
            <Users className="w-4.5 h-4.5" />
          </button>
          <button onClick={() => setShowNotifs(!showNotifs)}
            className="p-2 rounded-lg hover:bg-white/5 transition-colors"
            style={{ color: 'var(--text-muted)' }} title="Notifications">
            <Bell className="w-4.5 h-4.5" />
          </button>
          {isOwner && (
            <button onClick={() => setShowSettings(true)}
              className="p-2 rounded-lg hover:bg-white/5 transition-colors"
              style={{ color: 'var(--text-muted)' }} title="Settings">
              <Settings className="w-4.5 h-4.5" />
            </button>
          )}
          {/* User avatar */}
          <button onClick={() => navigate('/profile')}
            className="flex-shrink-0">
            <Avatar user={user ? { name: user.name, avatar: user.avatar } : null} size={8} />
          </button>
          {/* Mobile menu */}
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-2 rounded-lg hover:bg-white/5 sm:hidden"
            style={{ color: 'var(--text-muted)' }}>
            <Menu className="w-4 h-4" />
          </button>
        </div>
      </nav>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Sidebar */}
        <aside className={`${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} sm:translate-x-0 fixed sm:relative z-20 sm:z-auto
          w-64 flex-shrink-0 border-r flex flex-col transition-transform duration-300`}
          style={{ background: 'var(--bg-secondary)', borderColor: 'var(--border)', height: 'calc(100vh - 56px)', top: '56px' }}>
          <div className="p-4 flex-1 overflow-y-auto">
            {/* Filter tabs */}
            <div className="mb-6">
              <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>View</p>
              {([
                ['all', 'All Tasks', CheckSquare],
                ['my', 'My Tasks', CheckCircle2],
                ['completed', 'Completed', CheckCircle2],
                ['pending', 'Pending', Circle],
                ['high', 'High Priority', AlertTriangle],
              ] as const).map(([val, label, Icon]) => (
                <button key={val} onClick={() => { setFilter(val); setSidebarOpen(false); }}
                  className={`sidebar-item w-full ${filter === val ? 'active' : ''}`}>
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                  <span className="ml-auto text-xs px-1.5 py-0.5 rounded-md" style={{ background: 'var(--bg-card)' }}>
                    {val === 'all' ? tasks.length
                      : val === 'my' ? myTotal
                      : val === 'completed' ? completedTasks
                      : val === 'pending' ? pendingTasks
                      : tasks.filter(t => t.priority === 'high').length}
                  </span>
                </button>
              ))}
              {/* History tab */}
              <button onClick={() => { setFilter('history'); setSidebarOpen(false); }}
                className={`sidebar-item w-full ${filter === 'history' ? 'active' : ''}`}>
                <History className="w-4 h-4" />
                <span>History</span>
              </button>
            </div>

            {/* Members progress */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: 'var(--text-muted)' }}>Members</p>
              <div className="space-y-3">
                {workspace.members.map(m => {
                  const prog = getMemberProgress(m.userId);
                  const isOnline = onlineUsers.has(m.userId);
                  return (
                    <div key={m.userId} className="flex items-center gap-2.5">
                      <div className="relative">
                        <Avatar user={m.user ? { name: m.user.name, avatar: m.user.avatar } : null} size={7} />
                        <div className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 ${isOnline ? 'online-dot' : 'offline-dot'}`}
                          style={{ borderColor: 'var(--bg-secondary)' }} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                            {m.userId === user?.id ? 'You' : m.user?.name}
                          </span>
                          <span className="text-xs flex-shrink-0" style={{ color: 'var(--text-muted)' }}>{prog}%</span>
                        </div>
                        <div className="progress-bar" style={{ height: '4px' }}>
                          <div className="progress-fill" style={{ width: `${prog}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </aside>

        {/* Overlay for mobile sidebar */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-10 bg-black/50 sm:hidden" onClick={() => setSidebarOpen(false)} />
        )}

        {/* Main content */}
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-4xl mx-auto px-4 py-6">
            {/* Greeting + stats */}
            <div className="mb-6">
              <h1 className="text-2xl font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                {greeting}, {user?.name?.split(' ')[0]} 👋
              </h1>
              <p style={{ color: 'var(--text-secondary)' }}>{workspace.name} · {workspace.members.length} members</p>
            </div>

            {/* ── HISTORY VIEW ── */}
            {filter === 'history' ? (
              <ActivityFeed
                workspaceId={wsId!}
                token={token!}
                socket={socket}
                currentUserId={user?.id || ''}
              />
            ) : (
              <>
                {/* Progress banner */}
                <div className="glass rounded-2xl p-4 mb-6">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>My Progress</p>
                      <p className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>{myCompleted} / {myTotal} tasks</p>
                    </div>
                    <div className="text-right">
                      <p className="text-3xl font-bold" style={{ color: '#818cf8' }}>
                        {myTotal ? Math.round((myCompleted / myTotal) * 100) : 0}%
                      </p>
                    </div>
                  </div>
                  <div className="progress-bar">
                    <div className="progress-fill" style={{ width: `${myTotal ? (myCompleted / myTotal) * 100 : 0}%` }} />
                  </div>
                </div>

                {/* Stat cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
                  {[
                    { label: 'Total Tasks', value: totalTasks, icon: CheckSquare, color: '#818cf8' },
                    { label: 'Completed', value: completedTasks, icon: CheckCircle2, color: '#22c55e' },
                    { label: 'Pending', value: pendingTasks, icon: Circle, color: '#f59e0b' },
                    { label: 'Members', value: workspace.members.length, icon: Users, color: '#3b82f6' },
                  ].map(({ label, value, icon: Icon, color }) => (
                    <div key={label} className="task-card flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                        style={{ background: `${color}20` }}>
                        <Icon className="w-5 h-5" style={{ color }} />
                      </div>
                      <div>
                        <p className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>{value}</p>
                        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{label}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Filter chips */}
                <div className="flex flex-wrap items-center gap-2 mb-6">
                  <button onClick={() => setShowFilterBar(!showFilterBar)}
                    className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border transition-all
                      ${showFilterBar ? 'bg-brand-600/20 border-brand-500/40 text-brand-400' : 'border-white/10 text-gray-400 hover:border-white/20'}`}>
                    <Filter className="w-3 h-3" /> Filters
                  </button>
                  {showFilterBar && (
                    <>
                      <select className="text-xs px-3 py-1.5 rounded-full border border-white/10 bg-transparent cursor-pointer"
                        style={{ color: 'var(--text-secondary)', background: 'var(--bg-card)' }}
                        value={filterUser} onChange={e => setFilterUser(e.target.value)}>
                        <option value="all">All members</option>
                        {workspace.members.map(m => (
                          <option key={m.userId} value={m.userId}>{m.userId === user?.id ? 'Me' : m.user?.name}</option>
                        ))}
                      </select>
                      <select className="text-xs px-3 py-1.5 rounded-full border border-white/10 bg-transparent cursor-pointer"
                        style={{ color: 'var(--text-secondary)', background: 'var(--bg-card)' }}
                        value={filterPriority} onChange={e => setFilterPriority(e.target.value)}>
                        <option value="all">Any priority</option>
                        <option value="high">High</option>
                        <option value="medium">Medium</option>
                        <option value="low">Low</option>
                      </select>
                      <select className="text-xs px-3 py-1.5 rounded-full border border-white/10 bg-transparent cursor-pointer"
                        style={{ color: 'var(--text-secondary)', background: 'var(--bg-card)' }}
                        value={filterCategory} onChange={e => setFilterCategory(e.target.value)}>
                        <option value="all">Any category</option>
                        {['study','work','personal','project','fitness','shopping','other'].map(c => (
                          <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>
                        ))}
                      </select>
                    </>
                  )}
                </div>

                {/* MY TASKS */}
                <section className="mb-8">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <div className="w-1 h-6 rounded-full bg-brand-500" />
                      <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>My Tasks</h2>
                      <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'var(--brand-light)', color: '#818cf8' }}>
                        {myTasks.length}
                      </span>
                    </div>
                    <button onClick={() => setShowAddTask(true)} className="btn-primary flex items-center gap-1.5 text-xs py-1.5 px-3">
                      <Plus className="w-3.5 h-3.5" /> Add Task
                    </button>
                  </div>

                  {myTasks.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 py-10 rounded-2xl border border-dashed"
                      style={{ borderColor: 'var(--border)' }}>
                      <span className="text-3xl">✅</span>
                      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                        {filter !== 'all' ? 'No tasks match this filter' : 'You have no tasks yet'}
                      </p>
                      <button onClick={() => setShowAddTask(true)} className="text-sm text-brand-400 hover:text-brand-300 transition-colors">
                        + Add your first task
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {myTasks.map(t => <TaskRow key={t.id} task={t} isOwn={true} />)}
                    </div>
                  )}
                </section>

                {/* FRIENDS' TASKS */}
                {(filter === 'all' || filter === 'completed' || filter === 'pending' || filter === 'high') && (
                  <section>
                    <div className="flex items-center gap-2 mb-4">
                      <div className="w-1 h-6 rounded-full bg-purple-500" />
                      <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>Friends' Tasks</h2>
                    </div>

                    {friendsByUser.filter(({ tasks: ft }) => ft.length > 0 || filter === 'all').length === 0 ? (
                      <div className="flex flex-col items-center gap-2 py-10 rounded-2xl border border-dashed"
                        style={{ borderColor: 'var(--border)' }}>
                        <span className="text-3xl">👥</span>
                        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>No friends' tasks to show</p>
                      </div>
                    ) : (
                      <div className="space-y-6">
                        {friendsByUser.map(({ member, tasks: ft }) => {
                          const allFriendTasks = tasks.filter(t => t.userId === member.userId);
                          const doneCount = allFriendTasks.filter(t => t.completed).length;
                          const isOnline = onlineUsers.has(member.userId);
                          return (
                            <div key={member.userId} className="glass rounded-2xl p-4">
                              <div className="flex items-center justify-between mb-4">
                                <div className="flex items-center gap-3">
                                  <div className="relative">
                                    <Avatar user={member.user ? { name: member.user.name, avatar: member.user.avatar } : null} size={9} />
                                    <div className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 ${isOnline ? 'online-dot' : 'offline-dot'}`}
                                      style={{ borderColor: 'var(--bg-card)' }} />
                                  </div>
                                  <div>
                                    <p className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>{member.user?.name}</p>
                                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                                      {doneCount}/{allFriendTasks.length} completed
                                      {isOnline && <span className="ml-2 text-green-400">● Online</span>}
                                    </p>
                                  </div>
                                </div>
                                <div className="text-right">
                                  <p className="text-lg font-bold" style={{ color: '#818cf8' }}>
                                    {allFriendTasks.length ? Math.round((doneCount / allFriendTasks.length) * 100) : 0}%
                                  </p>
                                </div>
                              </div>

                              {/* Mini progress */}
                              <div className="progress-bar mb-4">
                                <div className="progress-fill"
                                  style={{ width: `${allFriendTasks.length ? (doneCount / allFriendTasks.length) * 100 : 0}%` }} />
                              </div>

                              {ft.length === 0 ? (
                                <p className="text-sm text-center py-3" style={{ color: 'var(--text-muted)' }}>
                                  No tasks matching filter
                                </p>
                              ) : (
                                <div className="space-y-2">
                                  {ft.map(t => <TaskRow key={t.id} task={t} isOwn={false} />)}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}
              </>
            )}
          </div>
        </main>

        {/* Right panels */}
        {showMembers && (
          <aside className="hidden lg:flex flex-col w-72 border-l flex-shrink-0"
            style={{ background: 'var(--bg-secondary)', borderColor: 'var(--border)' }}>
            <div className="p-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border)' }}>
              <h3 className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>Members</h3>
              <button onClick={() => setShowMembers(false)} className="p-1 rounded hover:bg-white/5" style={{ color: 'var(--text-muted)' }}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {workspace.members.map(m => {
                const prog = getMemberProgress(m.userId);
                const isOnline = onlineUsers.has(m.userId);
                const mTasks = tasks.filter(t => t.userId === m.userId);
                return (
                  <div key={m.userId} className="task-card">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="relative">
                        <Avatar user={m.user ? { name: m.user.name, avatar: m.user.avatar } : null} size={10} />
                        <div className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 ${isOnline ? 'online-dot' : 'offline-dot'}`}
                          style={{ borderColor: 'var(--bg-card)' }} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                          {m.userId === user?.id ? `${m.user?.name} (You)` : m.user?.name}
                        </p>
                        <p className="text-xs capitalize" style={{ color: 'var(--text-muted)' }}>{m.role}</p>
                      </div>
                      {isOwner && m.userId !== user?.id && (
                        <button onClick={async () => {
                          if (!confirm(`Remove ${m.user?.name}?`)) return;
                          try {
                            await api().delete(`/workspaces/${wsId}/members/${m.userId}`);
                            showToast('Member removed', 'success');
                          } catch { showToast('Failed to remove', 'error'); }
                        }} className="p-1 rounded hover:bg-red-500/10 transition-colors text-red-400 opacity-0 group-hover:opacity-100">
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-xs mb-1.5" style={{ color: 'var(--text-muted)' }}>
                      <span>{mTasks.filter(t => t.completed).length}/{mTasks.length} done</span>
                      <span>{prog}%</span>
                    </div>
                    <div className="progress-bar" style={{ height: '4px' }}>
                      <div className="progress-fill" style={{ width: `${prog}%` }} />
                    </div>
                  </div>
                );
              })}

              {/* Invite code */}
              <div className="task-card mt-4">
                <p className="text-xs font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>Invite Code</p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-center font-mono font-bold text-brand-400 bg-brand-600/10 rounded-lg px-3 py-2">
                    {workspace.inviteCode}
                  </code>
                  <button onClick={() => { navigator.clipboard.writeText(workspace.inviteCode); showToast('Copied!', 'success'); }}
                    className="p-2 rounded-lg hover:bg-white/5 transition-colors" style={{ color: 'var(--text-muted)' }}>
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Modals */}
      {showAddTask && wsId && (
        <AddTaskModal workspaceId={wsId} token={token!} onClose={() => setShowAddTask(false)}
          onCreated={(t) => { setTasks(p => [...p, t]); showToast('Task added!', 'success'); }} />
      )}
      {editingTask && (
        <EditTaskModal task={editingTask} token={token!} onClose={() => setEditingTask(null)}
          onUpdated={(t) => { setTasks(p => p.map(x => x.id === t.id ? t : x)); showToast('Task updated!', 'success'); }} />
      )}
      {showSearch && (
        <SearchModal tasks={tasks} currentUserId={user?.id || ''} onClose={() => setShowSearch(false)} />
      )}
      {showNotifs && token && (
        <NotificationPanel token={token} onClose={() => setShowNotifs(false)} />
      )}
      {showSettings && workspace && token && (
        <WorkspaceSettingsModal workspace={workspace} token={token}
          onClose={() => setShowSettings(false)}
          onUpdated={setWorkspace}
          onDeleted={() => navigate('/workspaces')} />
      )}
    </div>
  );
}
