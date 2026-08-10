import { useState } from 'react';
import axios from 'axios';
import { X, Loader2, Calendar } from 'lucide-react';
import type { Task } from '../pages/DashboardPage';
import { API_BASE } from '../config';

interface Props {
  workspaceId: string;
  token: string;
  onClose: () => void;
  onCreated: (task: Task) => void;
}

export default function AddTaskModal({ workspaceId, token, onClose, onCreated }: Props) {
  const getTodayString = () => {
    const tzOffset = (new Date()).getTimezoneOffset() * 60000; // offset in milliseconds
    const localISOTime = (new Date(Date.now() - tzOffset)).toISOString().slice(0, 10);
    return localISOTime;
  };

  const [form, setForm] = useState({
    title: '',
    description: '',
    dueDate: getTodayString() // Default to today's date
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) { setError('Title is required'); return; }
    setLoading(true);

    const finalDueDate = form.dueDate || getTodayString();

    try {
      const res = await axios.post(`${API_BASE}/tasks`, {
        title: form.title,
        description: form.description,
        priority: 'medium',
        category: 'other',
        workspaceId,
        dueDate: finalDueDate
      }, { headers: { Authorization: `Bearer ${token}` } });
      onCreated(res.data);
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Failed to create task');
    } finally { setLoading(false); }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="glass-strong rounded-2xl p-6 w-full max-w-md animate-scale-in" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>Add New Task</h3>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-white/5 transition-colors" style={{ color: 'var(--text-muted)' }}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Task Title *</label>
            <input className="input" placeholder="What needs to be done?" value={form.title}
              onChange={e => setForm(f => ({ ...f, title: e.target.value }))} autoFocus />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Description</label>
            <textarea className="input resize-none h-20" placeholder="Additional details…"
              value={form.description}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              <Calendar className="w-3.5 h-3.5 inline mr-1" />Due Date
            </label>
            <input className="input" type="date" value={form.dueDate}
              onChange={e => setForm(f => ({ ...f, dueDate: e.target.value }))}
              min={getTodayString()} />
          </div>

          {error && <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
            <button type="submit" disabled={loading} className="btn-primary flex-1 flex items-center justify-center gap-2">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Add Task
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
