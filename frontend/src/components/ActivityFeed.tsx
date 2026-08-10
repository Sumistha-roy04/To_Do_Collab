import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { Socket } from 'socket.io-client';
import { API_BASE } from '../config';
import {
  Plus, Edit3, CheckCircle2, Circle, Trash2,
  RefreshCw, History, ChevronDown
} from 'lucide-react';

export interface ActivityEntry {
  id: string;
  workspaceId: string;
  userId: string;
  actorName: string;
  actorAvatar: string | null;
  action: 'created' | 'updated' | 'completed' | 'uncompleted' | 'deleted';
  taskId: string;
  taskTitle: string;
  taskPriority: string;
  taskCategory: string;
  createdAt: string;
}

interface Props {
  workspaceId: string;
  token: string;
  socket: Socket | null;
  currentUserId: string;
}

const ACTION_CONFIG = {
  created:     { label: 'Created',    color: '#22c55e', bg: '#22c55e18', Icon: Plus },
  updated:     { label: 'Updated',    color: '#3b82f6', bg: '#3b82f618', Icon: Edit3 },
  completed:   { label: 'Completed',  color: '#818cf8', bg: '#818cf818', Icon: CheckCircle2 },
  uncompleted: { label: 'Reopened',   color: '#f59e0b', bg: '#f59e0b18', Icon: Circle },
  deleted:     { label: 'Deleted',    color: '#ef4444', bg: '#ef444418', Icon: Trash2 },
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  const hrs = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  if (hrs < 24) return `${hrs}h ago`;
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getDateGroup(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today.getTime() - 86400000);
  const entryDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());

  if (entryDay.getTime() === today.getTime()) return 'Today';
  if (entryDay.getTime() === yesterday.getTime()) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

function Avatar({ name, avatar, size = 8 }: { name: string; avatar: string | null; size?: number }) {
  const px = size * 4; // tailwind w-8 = 32px
  return avatar ? (
    <img src={avatar} alt={name}
      style={{ width: px, height: px }}
      className="rounded-full object-cover flex-shrink-0 ring-2 ring-white/10" />
  ) : (
    <div style={{ width: px, height: px, background: '#818cf820' }}
      className="rounded-full flex items-center justify-center flex-shrink-0 ring-2 ring-white/10">
      <span className="text-xs font-bold" style={{ color: '#818cf8' }}>
        {name[0]?.toUpperCase()}
      </span>
    </div>
  );
}

export default function ActivityFeed({ workspaceId, token, socket, currentUserId }: Props) {
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;

  const api = useCallback(() => axios.create({
    baseURL: API_BASE,
    headers: { Authorization: `Bearer ${token}` }
  }), [token]);

  const fetchActivity = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    try {
      const res = await api().get(`/activity/${workspaceId}`);
      setEntries(res.data);
    } catch {
      // silently fail
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [workspaceId, api]);

  useEffect(() => {
    fetchActivity();
  }, [fetchActivity]);

  // Real-time updates via socket
  useEffect(() => {
    if (!socket) return;
    const handler = (entry: ActivityEntry) => {
      if (entry.workspaceId === workspaceId) {
        setEntries(prev => [entry, ...prev]);
      }
    };
    socket.on('task-history-update', handler);
    return () => { socket.off('task-history-update', handler); };
  }, [socket, workspaceId]);

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-3 py-16">
        <div className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin"
          style={{ borderColor: '#818cf8', borderTopColor: 'transparent' }} />
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Loading history…</p>
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 rounded-2xl border border-dashed"
        style={{ borderColor: 'var(--border)' }}>
        <History className="w-10 h-10 opacity-30" style={{ color: '#818cf8' }} />
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>No activity yet</p>
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          Start creating, editing, or completing tasks to see history here.
        </p>
      </div>
    );
  }

  // Group by date
  const grouped: { label: string; items: ActivityEntry[] }[] = [];
  entries.slice(0, page * PAGE_SIZE).forEach(entry => {
    const label = getDateGroup(entry.createdAt);
    const last = grouped[grouped.length - 1];
    if (last && last.label === label) {
      last.items.push(entry);
    } else {
      grouped.push({ label, items: [entry] });
    }
  });

  const hasMore = entries.length > page * PAGE_SIZE;

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <div className="w-1 h-6 rounded-full" style={{ background: '#818cf8' }} />
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
            Activity History
          </h2>
          <span className="text-xs px-2 py-0.5 rounded-full"
            style={{ background: '#818cf820', color: '#818cf8' }}>
            {entries.length}
          </span>
        </div>
        <button onClick={() => fetchActivity(true)}
          className="p-1.5 rounded-lg transition-colors hover:bg-white/5"
          style={{ color: 'var(--text-muted)' }}
          title="Refresh"
          disabled={refreshing}>
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Timeline */}
      <div className="space-y-8">
        {grouped.map(group => (
          <div key={group.label}>
            {/* Date divider */}
            <div className="flex items-center gap-3 mb-4">
              <div className="flex-1 h-px" style={{ background: 'var(--border)' }} />
              <span className="text-xs font-semibold uppercase tracking-wider px-2"
                style={{ color: 'var(--text-muted)' }}>
                {group.label}
              </span>
              <div className="flex-1 h-px" style={{ background: 'var(--border)' }} />
            </div>

            {/* Entries */}
            <div className="relative">
              {/* Vertical timeline line */}
              <div className="absolute left-[18px] top-0 bottom-0 w-px"
                style={{ background: 'var(--border)' }} />

              <div className="space-y-3">
                {group.items.map(entry => {
                  const cfg = ACTION_CONFIG[entry.action] ?? ACTION_CONFIG.created;
                  const isMe = entry.userId === currentUserId;
                  return (
                    <div key={entry.id}
                      className="relative flex items-start gap-3 pl-1 group animate-fade-in">
                      {/* Timeline dot */}
                      <div className="relative z-10 flex-shrink-0 mt-1">
                        <div className="w-9 h-9 rounded-full flex items-center justify-center"
                          style={{ background: cfg.bg, border: `1.5px solid ${cfg.color}40` }}>
                          <cfg.Icon className="w-4 h-4" style={{ color: cfg.color }} />
                        </div>
                      </div>

                      {/* Card */}
                      <div className="flex-1 min-w-0 rounded-xl px-3 py-2.5 transition-colors"
                        style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            {/* Avatar */}
                            <Avatar name={entry.actorName} avatar={entry.actorAvatar} size={6} />
                            {/* Actor */}
                            <span className="font-semibold text-sm flex-shrink-0"
                              style={{ color: isMe ? '#818cf8' : 'var(--text-primary)' }}>
                              {isMe ? 'You' : entry.actorName}
                            </span>
                            {/* Action badge */}
                            <span className="text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0"
                              style={{ background: cfg.bg, color: cfg.color }}>
                              {cfg.label}
                            </span>
                          </div>
                          {/* Time */}
                          <span className="text-xs flex-shrink-0 mt-0.5"
                            style={{ color: 'var(--text-muted)' }}>
                            {timeAgo(entry.createdAt)}
                          </span>
                        </div>

                        {/* Task title */}
                        <p className={`text-sm mt-1.5 font-medium leading-snug
                          ${entry.action === 'deleted' ? 'line-through opacity-60' : ''}`}
                          style={{ color: 'var(--text-secondary)' }}>
                          "{entry.taskTitle}"
                        </p>

                        {/* Meta badges */}
                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                          <span className={`text-xs px-1.5 py-0.5 rounded-md
                            ${entry.taskPriority === 'high' ? 'priority-high'
                              : entry.taskPriority === 'medium' ? 'priority-medium'
                              : 'priority-low'}`}>
                            {entry.taskPriority}
                          </span>
                          <span className={`text-xs px-1.5 py-0.5 rounded-md cat-${entry.taskCategory}`}>
                            {entry.taskCategory}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Load more */}
      {hasMore && (
        <button
          onClick={() => setPage(p => p + 1)}
          className="mt-6 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border text-sm transition-colors hover:bg-white/5"
          style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
          <ChevronDown className="w-4 h-4" />
          Load more
        </button>
      )}
    </div>
  );
}
