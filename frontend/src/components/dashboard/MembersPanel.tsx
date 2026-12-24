import { Copy, UserMinus, X } from 'lucide-react';
import type { Task, Workspace } from '@shared/types';
import Avatar from './Avatar';

interface Props {
  workspace: Workspace;
  tasks: Task[];
  currentUserId: string | undefined;
  isOwner: boolean;
  onlineUsers: Set<string>;
  progressOf: (userId: string) => number;
  onRemove: (userId: string) => void;
  onCopyCode: () => void;
  onClose: () => void;
}

export default function MembersPanel({
  workspace, tasks, currentUserId, isOwner, onlineUsers, progressOf, onRemove, onCopyCode, onClose,
}: Props) {
  return (
    <aside className="hidden lg:flex flex-col w-72 border-l flex-shrink-0" style={{ background: 'var(--bg-secondary)', borderColor: 'var(--border)' }}>
      <div className="p-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border)' }}>
        <h3 className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>Members</h3>
        <button onClick={onClose} className="p-1 rounded hover:bg-white/5" style={{ color: 'var(--text-muted)' }} aria-label="Close members">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {workspace.members.map((m) => {
          const progress = progressOf(m.userId);
          const memberTasks = tasks.filter((t) => t.userId === m.userId);
          const isOnline = onlineUsers.has(m.userId);
          return (
            <div key={m.userId} className="task-card group">
              <div className="flex items-center gap-3 mb-3">
                <div className="relative">
                  <Avatar user={m.user} size={10} />
                  <div className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 ${isOnline ? 'online-dot' : 'offline-dot'}`}
                    style={{ borderColor: 'var(--bg-card)' }} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                    {m.userId === currentUserId ? `${m.user?.name} (You)` : m.user?.name}
                  </p>
                  <p className="text-xs capitalize" style={{ color: 'var(--text-muted)' }}>{m.role}</p>
                </div>
                {isOwner && m.userId !== currentUserId && (
                  <button onClick={() => { if (confirm(`Remove ${m.user?.name}?`)) onRemove(m.userId); }}
                    className="p-1 rounded hover:bg-red-500/10 transition-colors text-red-400 opacity-0 group-hover:opacity-100 focus:opacity-100"
                    aria-label={`Remove ${m.user?.name}`}>
                    <UserMinus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="flex items-center justify-between text-xs mb-1.5" style={{ color: 'var(--text-muted)' }}>
                <span>{memberTasks.filter((t) => t.completed).length}/{memberTasks.length} done</span>
                <span>{progress}%</span>
              </div>
              <div className="progress-bar" style={{ height: '4px' }}>
                <div className="progress-fill" style={{ width: `${progress}%` }} />
              </div>
            </div>
          );
        })}

        <div className="task-card mt-4">
          <p className="text-xs font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>Invite Code</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-center font-mono font-bold text-brand-400 bg-brand-600/10 rounded-lg px-3 py-2" data-testid="invite-code">
              {workspace.inviteCode}
            </code>
            <button onClick={onCopyCode} className="p-2 rounded-lg hover:bg-white/5 transition-colors" style={{ color: 'var(--text-muted)' }} aria-label="Copy invite code">
              <Copy className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
