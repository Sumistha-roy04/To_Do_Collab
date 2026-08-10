import { useState, useEffect } from 'react';
import { X, Search } from 'lucide-react';
import type { Task } from '../pages/DashboardPage';
import { Clock } from 'lucide-react';

interface Props {
  tasks: Task[];
  currentUserId: string;
  onClose: () => void;
}

export default function SearchModal({ tasks, currentUserId, onClose }: Props) {
  const [query, setQuery] = useState('');

  const results = query.trim().length < 2 ? [] : tasks.filter(t => {
    const q = query.toLowerCase();
    return t.title.toLowerCase().includes(q)
      || t.description.toLowerCase().includes(q)
      || t.category.toLowerCase().includes(q)
      || t.user?.name.toLowerCase().includes(q);
  });

  // Keyboard shortcut close
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const priorityClass = (p: string) =>
    p === 'high' ? 'priority-high' : p === 'medium' ? 'priority-medium' : 'priority-low';

  return (
    <div className="modal-backdrop items-start pt-20" onClick={onClose}>
      <div className="glass-strong rounded-2xl w-full max-w-xl animate-scale-in overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 p-4 border-b" style={{ borderColor: 'var(--border)' }}>
          <Search className="w-5 h-5 flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input className="flex-1 bg-transparent focus:outline-none text-sm" placeholder="Search tasks, members, categories…"
            style={{ color: 'var(--text-primary)' }} value={query} onChange={e => setQuery(e.target.value)} autoFocus />
          <button onClick={onClose} className="p-1 rounded hover:bg-white/5" style={{ color: 'var(--text-muted)' }}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto">
          {query.trim().length < 2 ? (
            <div className="flex flex-col items-center gap-2 py-12">
              <Search className="w-8 h-8" style={{ color: 'var(--text-muted)' }} />
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Type to search tasks…</p>
            </div>
          ) : results.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12">
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>No tasks found for "{query}"</p>
            </div>
          ) : (
            <div className="p-2">
              <p className="text-xs px-2 py-1 mb-1" style={{ color: 'var(--text-muted)' }}>
                {results.length} result{results.length !== 1 ? 's' : ''}
              </p>
              {results.map(t => (
                <div key={t.id} className="flex items-start gap-3 p-3 rounded-xl hover:bg-white/5 transition-colors">
                  <div className={`w-4 h-4 mt-0.5 rounded flex-shrink-0 flex items-center justify-center border-2 transition-all
                    ${t.completed ? 'bg-brand-600 border-brand-600' : 'border-white/20'}`}>
                    {t.completed && <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 12 12">
                      <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-medium ${t.completed ? 'line-through' : ''}`}
                      style={{ color: t.completed ? 'var(--text-muted)' : 'var(--text-primary)' }}>
                      {t.title}
                    </p>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        👤 {t.userId === currentUserId ? 'You' : t.user?.name}
                      </span>
                      <span className={`text-xs px-1.5 py-0.5 rounded-full ${priorityClass(t.priority)}`}>{t.priority}</span>
                      {t.dueDate && (
                        <span className="text-xs flex items-center gap-0.5" style={{ color: 'var(--text-muted)' }}>
                          <Clock className="w-3 h-3" /> {new Date(t.dueDate).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
