import { AlertTriangle, BarChart3, CheckCircle2, CheckSquare, Circle, History, type LucideIcon } from 'lucide-react';
import type { Member } from '@shared/types';
import type { TaskCounts, ViewFilter } from '../../utils/tasks';
import Avatar from './Avatar';

interface Props {
  open: boolean;
  view: ViewFilter;
  counts: TaskCounts;
  members: Member[];
  currentUserId: string | undefined;
  onlineUsers: Set<string>;
  selectedMember: string;
  progressOf: (userId: string) => number;
  onSelectView: (view: ViewFilter) => void;
  onSelectMember: (userId: string) => void;
}

const VIEWS: [Exclude<ViewFilter, 'history' | 'analytics'>, string, LucideIcon, keyof TaskCounts][] = [
  ['all', 'All Tasks', CheckSquare, 'all'],
  ['my', 'My Tasks', CheckCircle2, 'my'],
  ['completed', 'Completed', CheckCircle2, 'completed'],
  ['pending', 'Pending', Circle, 'pending'],
  ['high', 'High Priority', AlertTriangle, 'high'],
];

export default function Sidebar({
  open, view, counts, members, currentUserId, onlineUsers, selectedMember, progressOf, onSelectView, onSelectMember,
}: Props) {
  const heading = 'text-xs font-semibold uppercase tracking-wider';

  return (
    <aside className={`${open ? 'translate-x-0' : '-translate-x-full'} sm:translate-x-0 fixed sm:relative top-14 sm:top-0 z-20 sm:z-auto
      w-64 flex-shrink-0 border-r flex flex-col transition-transform duration-300`}
      style={{ background: 'var(--bg-secondary)', borderColor: 'var(--border)', height: 'calc(100vh - 56px)' }}>
      <div className="p-4 flex-1 overflow-y-auto">
        <nav className="mb-6" aria-label="Task views">
          <p className={`${heading} mb-2`} style={{ color: 'var(--text-muted)' }}>View</p>
          {VIEWS.map(([value, label, Icon, countKey]) => (
            <button key={value} onClick={() => onSelectView(value)}
              className={`sidebar-item w-full ${view === value ? 'active' : ''}`} aria-current={view === value}>
              <Icon className="w-4 h-4" />
              <span>{label}</span>
              <span className="ml-auto text-xs px-1.5 py-0.5 rounded-md" style={{ background: 'var(--bg-card)' }}>{counts[countKey]}</span>
            </button>
          ))}
          <button onClick={() => onSelectView('history')} className={`sidebar-item w-full ${view === 'history' ? 'active' : ''}`}>
            <History className="w-4 h-4" />
            <span>History</span>
          </button>
          <button onClick={() => onSelectView('analytics')} className={`sidebar-item w-full ${view === 'analytics' ? 'active' : ''}`}>
            <BarChart3 className="w-4 h-4" />
            <span>Analytics</span>
          </button>
        </nav>

        <div>
          <p className={`${heading} mb-3`} style={{ color: 'var(--text-muted)' }}>Members</p>
          <div className="space-y-3">
            {members.map((m) => {
              const progress = progressOf(m.userId);
              const isActive = selectedMember === m.userId;
              const isOnline = onlineUsers.has(m.userId);
              return (
                <button key={m.userId} onClick={() => onSelectMember(m.userId)} data-testid="member-card"
                  className={`w-full text-left flex flex-col gap-2 p-2.5 rounded-xl transition-all bg-white/5 border
                    ${isActive ? 'border-brand-500/50 bg-brand-600/10' : 'border-white/5 hover:bg-white/10'}`}>
                  <div className="flex items-center gap-2.5">
                    <div className="relative">
                      <Avatar user={m.user} size={6} />
                      <div className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border ${isOnline ? 'online-dot' : 'offline-dot'}`}
                        style={{ borderColor: 'var(--bg-secondary)' }} title={isOnline ? 'Online' : 'Offline'} />
                    </div>
                    <span className="text-xs font-semibold truncate flex-1" style={{ color: 'var(--text-primary)' }}>
                      {m.userId === currentUserId ? 'You' : m.user?.name}
                    </span>
                    <span className="text-xs font-bold text-brand-400">{progress}%</span>
                  </div>
                  <div className="progress-bar w-full mt-1" style={{ height: '3px' }}>
                    <div className="progress-fill" style={{ width: `${progress}%` }} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}
