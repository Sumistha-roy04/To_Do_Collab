import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckSquare } from 'lucide-react';
import type { Task } from '@shared/types';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useSocket } from '../contexts/SocketContext';
import { useWorkspace } from '../hooks/useWorkspace';
import { countTasks, defaultFilters, filterTasks, greetingFor, memberProgress, type ViewFilter } from '../utils/tasks';
import DashboardNav from '../components/dashboard/DashboardNav';
import Sidebar from '../components/dashboard/Sidebar';
import StatusCards from '../components/dashboard/StatusCards';
import TaskBoard from '../components/dashboard/TaskBoard';
import MembersPanel from '../components/dashboard/MembersPanel';
import AddTaskModal from '../components/AddTaskModal';
import EditTaskModal from '../components/EditTaskModal';
import SearchModal from '../components/SearchModal';
import NotificationPanel from '../components/NotificationPanel';
import WorkspaceSettingsModal from '../components/WorkspaceSettingsModal';
import ActivityFeed from '../components/ActivityFeed';
import AnalyticsFeed from '../components/AnalyticsFeed';

type Panel = 'none' | 'addTask' | 'search' | 'notifications' | 'settings';

export default function DashboardPage() {
  const { id: wsId } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { socket, onlineUsers } = useSocket();
  const navigate = useNavigate();
  const { workspace, setWorkspace, tasks, loading, toggleTask, deleteTask, removeMember, addLocalTask } = useWorkspace(wsId, user?.id);

  const [view, setView] = useState<ViewFilter>(defaultFilters.view);
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [selectedDate, setSelectedDate] = useState('');
  const [panel, setPanel] = useState<Panel>('none');
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [showMembers, setShowMembers] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const visibleTasks = useMemo(
    () => filterTasks(tasks, { ...defaultFilters, view, userId: memberFilter, date: selectedDate }, user?.id),
    [tasks, view, memberFilter, selectedDate, user?.id],
  );
  const counts = useMemo(() => countTasks(tasks, user?.id), [tasks, user?.id]);
  const progressOf = useCallback((uid: string) => memberProgress(tasks, uid), [tasks]);
  const closePanel = () => setPanel('none');

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg-primary)' }}>
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-600 animate-pulse flex items-center justify-center">
            <CheckSquare className="w-5 h-5 text-white" />
          </div>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Loading workspace…</p>
        </div>
      </div>
    );
  }
  if (!workspace || !wsId) return null;

  const isOwner = workspace.owner === user?.id;
  const friends = workspace.members.filter((m) => m.userId !== user?.id);

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg-primary)' }}>
      <DashboardNav
        workspace={workspace}
        user={user}
        isOwner={isOwner}
        onSearch={() => setPanel('search')}
        onToggleMembers={() => setShowMembers((v) => !v)}
        onToggleNotifications={() => setPanel((p) => (p === 'notifications' ? 'none' : 'notifications'))}
        onSettings={() => setPanel('settings')}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
      />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar
          open={sidebarOpen}
          view={view}
          counts={counts}
          members={workspace.members}
          currentUserId={user?.id}
          onlineUsers={onlineUsers}
          selectedMember={memberFilter}
          progressOf={progressOf}
          onSelectView={(v) => { setView(v); setSidebarOpen(false); }}
          onSelectMember={(uid) => {
            setMemberFilter((prev) => (prev === uid ? 'all' : uid));
            if (view === 'history') setView('all');
          }}
        />
        {sidebarOpen && <div className="fixed inset-0 z-10 bg-black/50 sm:hidden" onClick={() => setSidebarOpen(false)} />}

        <main className="flex-1 overflow-y-auto">
          <div className="max-w-4xl mx-auto px-4 py-6">
            <div className="mb-6">
              <h1 className="text-2xl font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                {greetingFor(new Date().getHours())}, {user?.name?.split(' ')[0]} 👋
              </h1>
              <p style={{ color: 'var(--text-secondary)' }}>{workspace.name} · {workspace.members.length} members</p>
            </div>

            {view === 'history' ? (
              <ActivityFeed workspaceId={wsId} socket={socket} currentUserId={user?.id || ''} />
            ) : view === 'analytics' ? (
              <AnalyticsFeed tasks={tasks} members={workspace.members} currentUserId={user?.id || ''} />
            ) : (
              <>
                <StatusCards myCompleted={counts.myCompleted} myTotal={counts.my} friends={friends} progressOf={progressOf} />
                <TaskBoard
                  tasks={visibleTasks}
                  currentUserId={user?.id}
                  selectedDate={selectedDate}
                  onSelectDate={setSelectedDate}
                  onAdd={() => setPanel('addTask')}
                  onToggle={toggleTask}
                  onEdit={setEditingTask}
                  onDelete={deleteTask}
                />
              </>
            )}
          </div>
        </main>

        {showMembers && (
          <MembersPanel
            workspace={workspace}
            tasks={tasks}
            currentUserId={user?.id}
            isOwner={isOwner}
            onlineUsers={onlineUsers}
            progressOf={progressOf}
            onRemove={removeMember}
            onCopyCode={() => { navigator.clipboard.writeText(workspace.inviteCode); showToast('Copied!', 'success'); }}
            onClose={() => setShowMembers(false)}
          />
        )}
      </div>

      {panel === 'addTask' && (
        <AddTaskModal workspaceId={wsId} onClose={closePanel}
          onCreated={(task) => { addLocalTask(task); showToast('Task added!', 'success'); }} />
      )}
      {editingTask && (
        <EditTaskModal task={editingTask} onClose={() => setEditingTask(null)}
          onUpdated={(task) => { addLocalTask(task); showToast('Task updated!', 'success'); }} />
      )}
      {panel === 'search' && <SearchModal tasks={tasks} currentUserId={user?.id || ''} onClose={closePanel} />}
      {panel === 'notifications' && <NotificationPanel onClose={closePanel} />}
      {panel === 'settings' && (
        <WorkspaceSettingsModal workspace={workspace} onClose={closePanel} onUpdated={setWorkspace}
          onDeleted={() => navigate('/workspaces')} />
      )}
    </div>
  );
}
