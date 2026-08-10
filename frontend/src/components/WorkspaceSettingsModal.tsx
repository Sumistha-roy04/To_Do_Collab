import { useState } from 'react';
import axios from 'axios';
import { X, Loader2, RefreshCw, Trash2, Copy, Check } from 'lucide-react';
import type { Workspace } from '../pages/DashboardPage';
import { useToast } from '../contexts/ToastContext';
import { API_BASE } from '../config';

interface Props {
  workspace: Workspace;
  token: string;
  onClose: () => void;
  onUpdated: (ws: Workspace) => void;
  onDeleted: () => void;
}

export default function WorkspaceSettingsModal({ workspace, token, onClose, onUpdated, onDeleted }: Props) {
  const { showToast } = useToast();
  const [form, setForm] = useState({ name: workspace.name, description: workspace.description });
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<'general' | 'danger'>('general');

  const api = axios.create({ baseURL: API_BASE, headers: { Authorization: `Bearer ${token}` } });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.put(`/workspaces/${workspace.id}`, form);
      onUpdated(res.data);
      showToast('Workspace updated!', 'success');
      onClose();
    } catch { showToast('Failed to update', 'error'); }
    finally { setLoading(false); }
  };

  const handleRegenCode = async () => {
    try {
      const res = await api.post(`/workspaces/${workspace.id}/regenerate-code`);
      onUpdated({ ...workspace, inviteCode: res.data.inviteCode });
      showToast('New invite code generated!', 'success');
    } catch { showToast('Failed', 'error'); }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(workspace.inviteCode);
    setCopied(true); setTimeout(() => setCopied(false), 2000);
    showToast('Copied!', 'success');
  };

  const handleDelete = async () => {
    if (!confirm(`Delete "${workspace.name}"? This will permanently delete all tasks. This cannot be undone.`)) return;
    try {
      await api.delete(`/workspaces/${workspace.id}`);
      showToast('Workspace deleted', 'warning');
      onDeleted();
    } catch { showToast('Failed to delete', 'error'); }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="glass-strong rounded-2xl w-full max-w-lg animate-scale-in overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b" style={{ borderColor: 'var(--border)' }}>
          <h3 className="font-semibold" style={{ color: 'var(--text-primary)' }}>Workspace Settings</h3>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-white/5" style={{ color: 'var(--text-muted)' }}>
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b" style={{ borderColor: 'var(--border)' }}>
          {(['general', 'danger'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-5 py-3 text-sm font-medium transition-colors capitalize
                ${tab === t ? 'border-b-2 border-brand-500 text-brand-400' : ''}`}
              style={{ color: tab === t ? undefined : 'var(--text-muted)' }}>
              {t === 'danger' ? '⚠️ Danger Zone' : 'General'}
            </button>
          ))}
        </div>

        <div className="p-5">
          {tab === 'general' ? (
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Workspace Name</label>
                <input className="input" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Description</label>
                <textarea className="input resize-none h-20" value={form.description}
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
              </div>

              {/* Invite Code */}
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Invite Code</label>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-center font-mono font-bold text-brand-400 bg-brand-600/10 rounded-lg px-4 py-2.5">
                    {workspace.inviteCode}
                  </code>
                  <button type="button" onClick={handleCopy}
                    className="p-2.5 rounded-lg hover:bg-white/5 transition-colors" style={{ color: 'var(--text-muted)' }}>
                    {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
                  </button>
                  <button type="button" onClick={handleRegenCode}
                    className="p-2.5 rounded-lg hover:bg-white/5 transition-colors" style={{ color: 'var(--text-muted)' }} title="Generate new code">
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
                <button type="submit" disabled={loading} className="btn-primary flex-1 flex items-center justify-center gap-2">
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />} Save
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-red-500/20 bg-red-500/5">
                <h4 className="font-medium text-red-400 mb-1">Delete Workspace</h4>
                <p className="text-sm mb-4" style={{ color: 'var(--text-muted)' }}>
                  Permanently delete this workspace and all its tasks. This action cannot be undone.
                </p>
                <button onClick={handleDelete} className="btn-danger flex items-center gap-2">
                  <Trash2 className="w-4 h-4" /> Delete Workspace
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
