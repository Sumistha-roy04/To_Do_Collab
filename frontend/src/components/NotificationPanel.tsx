import { useState, useEffect } from 'react';
import axios from 'axios';
import { X, Bell, Check, CheckCheck } from 'lucide-react';
import { API_BASE } from '../config';

interface Notification {
  id: string; type: string; message: string; read: boolean; createdAt: string;
}

interface Props { token: string; onClose: () => void; }

export default function NotificationPanel({ token, onClose }: Props) {
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  const api = axios.create({ baseURL: API_BASE, headers: { Authorization: `Bearer ${token}` } });

  useEffect(() => {
    api.get('/notifications').then(r => setNotifs(r.data)).finally(() => setLoading(false));
  }, []);

  const markRead = async (id: string) => {
    await api.patch(`/notifications/${id}/read`);
    setNotifs(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const markAllRead = async () => {
    await api.patch('/notifications/read-all');
    setNotifs(prev => prev.map(n => ({ ...n, read: true })));
  };

  const typeIcon = (type: string) => {
    if (type === 'member_joined') return '👋';
    if (type === 'member_removed') return '👋';
    if (type === 'workspace_deleted') return '🗑️';
    return '🔔';
  };

  const unreadCount = notifs.filter(n => !n.read).length;

  return (
    <div className="fixed inset-0 z-40 flex justify-end" onClick={onClose}>
      <div className="w-80 sm:w-96 h-full glass-strong border-l animate-slide-down flex flex-col"
        style={{ borderColor: 'var(--border)' }} onClick={e => e.stopPropagation()}>
        <div className="p-4 border-b flex items-center justify-between flex-shrink-0" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4" style={{ color: 'var(--text-primary)' }} />
            <h3 className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>Notifications</h3>
            {unreadCount > 0 && (
              <span className="text-xs px-1.5 py-0.5 rounded-full bg-brand-600 text-white">{unreadCount}</span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <button onClick={markAllRead} className="p-1.5 rounded-lg hover:bg-white/5 transition-colors text-xs flex items-center gap-1"
                style={{ color: 'var(--text-muted)' }}>
                <CheckCheck className="w-3.5 h-3.5" /> All read
              </button>
            )}
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/5 transition-colors" style={{ color: 'var(--text-muted)' }}>
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="space-y-2 p-4">
              {[...Array(3)].map((_, i) => <div key={i} className="skeleton h-16 rounded-xl" />)}
            </div>
          ) : notifs.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-16">
              <Bell className="w-10 h-10" style={{ color: 'var(--text-muted)' }} />
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>No notifications yet</p>
            </div>
          ) : (
            <div className="p-2 space-y-1">
              {notifs.map(n => (
                <div key={n.id} onClick={() => !n.read && markRead(n.id)}
                  className={`flex items-start gap-3 p-3 rounded-xl transition-colors cursor-pointer
                    ${n.read ? 'opacity-60' : 'hover:bg-white/5'}`}>
                  <span className="text-xl flex-shrink-0">{typeIcon(n.type)}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm" style={{ color: 'var(--text-primary)' }}>{n.message}</p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </div>
                  {!n.read && <div className="w-2 h-2 rounded-full bg-brand-500 flex-shrink-0 mt-1.5" />}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
