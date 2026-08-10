import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { API_BASE } from '../config';
import {
  Plus, Users, Hash, LogOut, ChevronRight, Loader2,
  Globe, Lock, Settings, X, CheckSquare, UserCircle
} from 'lucide-react';

interface Workspace {
  id: string; name: string; description: string;
  owner: string; members: any[]; inviteCode: string; createdAt: string;
}

export default function WorkspacesPage() {
  const { user, token, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);

  const [createForm, setCreateForm] = useState({ name: '', description: '' });
  const [joinCode, setJoinCode] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const api = axios.create({ baseURL: API_BASE, headers: { Authorization: `Bearer ${token}` } });

  const fetchWorkspaces = async () => {
    try {
      const res = await api.get('/workspaces');
      setWorkspaces(res.data);
    } catch {
      showToast('Failed to load workspaces', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchWorkspaces(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.name.trim()) return;
    setActionLoading(true);
    try {
      const res = await api.post('/workspaces', createForm);
      setWorkspaces(prev => [res.data, ...prev]);
      setShowCreate(false);
      setCreateForm({ name: '', description: '' });
      showToast(`Workspace "${res.data.name}" created!`, 'success');
      navigate(`/workspace/${res.data.id}`);
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Failed to create', 'error');
    } finally { setActionLoading(false); }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setActionLoading(true);
    try {
      const res = await api.post('/workspaces/join', { inviteCode: joinCode.trim() });
      setWorkspaces(prev => [res.data, ...prev]);
      setShowJoin(false);
      setJoinCode('');
      showToast(`Joined "${res.data.name}"!`, 'success');
      navigate(`/workspace/${res.data.id}`);
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Invalid code', 'error');
    } finally { setActionLoading(false); }
  };

  const wsEmojis = ['🏠', '💻', '📚', '🏸', '🎯', '🚀', '⚡', '🌟', '🎨', '📊'];
  const getEmoji = (ws: Workspace) => wsEmojis[ws.name.charCodeAt(0) % wsEmojis.length];

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-primary)' }}>
      {/* Navbar */}
      <nav className="border-b sticky top-0 z-30" style={{ background: 'rgba(15,15,26,0.9)', backdropFilter: 'blur(20px)', borderColor: 'var(--border)' }}>
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-brand-600 flex items-center justify-center">
              <CheckSquare className="w-4 h-4 text-white" />
            </div>
            <span className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>TaskBoard</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => navigate('/profile')}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg transition-colors hover:bg-white/5">
              {user?.avatar
                ? <img src={user.avatar} alt="" className="w-7 h-7 rounded-full object-cover" />
                : <div className="w-7 h-7 rounded-full bg-brand-600/30 flex items-center justify-center">
                  <span className="text-xs font-bold text-brand-400">{user?.name[0]?.toUpperCase()}</span>
                </div>}
              <span className="text-sm font-medium hidden sm:block" style={{ color: 'var(--text-secondary)' }}>{user?.name}</span>
            </button>
            <button onClick={logout} className="p-2 rounded-lg hover:bg-white/5 transition-colors" style={{ color: 'var(--text-muted)' }} title="Sign out">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </nav>

      <div className="max-w-6xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
            My Workspaces
          </h1>
          <p style={{ color: 'var(--text-secondary)' }}>
            Collaborate with your friends and teammates
          </p>
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap gap-3 mb-8">
          <button onClick={() => setShowCreate(true)} className="btn-primary flex items-center gap-2">
            <Plus className="w-4 h-4" /> New Workspace
          </button>
          <button onClick={() => setShowJoin(true)} className="btn-secondary flex items-center gap-2">
            <Hash className="w-4 h-4" /> Join with Code
          </button>
        </div>

        {/* Workspace grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="skeleton h-40 rounded-2xl" />
            ))}
          </div>
        ) : workspaces.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 gap-4">
            <div className="w-20 h-20 rounded-3xl flex items-center justify-center text-4xl" style={{ background: 'var(--bg-card)' }}>📋</div>
            <div className="text-center">
              <h3 className="text-lg font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>No workspaces yet</h3>
              <p style={{ color: 'var(--text-secondary)' }}>Create one or join with an invite code</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {workspaces.map(ws => (
              <button key={ws.id} onClick={() => navigate(`/workspace/${ws.id}`)}
                className="task-card text-left group hover:border-brand-500/30 transition-all duration-200 animate-fade-in">
                <div className="flex items-start gap-3 mb-4">
                  <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0"
                    style={{ background: 'var(--brand-light)' }}>
                    {getEmoji(ws)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{ws.name}</h3>
                    {ws.description && (
                      <p className="text-sm truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>{ws.description}</p>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: 'var(--text-muted)' }} />
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                    <Users className="w-3.5 h-3.5" />
                    <span className="text-xs">{ws.members.length} member{ws.members.length !== 1 ? 's' : ''}</span>
                  </div>
                  {ws.owner === user?.id
                    ? <span className="text-xs px-2 py-0.5 rounded-full flex items-center gap-1 bg-brand-600/20 text-brand-400">
                        <Settings className="w-3 h-3" /> Owner
                      </span>
                    : <span className="text-xs px-2 py-0.5 rounded-full flex items-center gap-1 bg-white/5 text-gray-400">
                        <Globe className="w-3 h-3" /> Member
                      </span>
                  }
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Create modal */}
      {showCreate && (
        <div className="modal-backdrop" onClick={() => setShowCreate(false)}>
          <div className="glass-strong rounded-2xl p-6 w-full max-w-md animate-scale-in" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>Create Workspace</h3>
              <button onClick={() => setShowCreate(false)} className="p-1 rounded-lg hover:bg-white/5 transition-colors" style={{ color: 'var(--text-muted)' }}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Workspace Name *</label>
                <input className="input" placeholder="e.g. College Friends" value={createForm.name}
                  onChange={e => setCreateForm(f => ({ ...f, name: e.target.value }))} autoFocus />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Description</label>
                <textarea className="input resize-none h-20" placeholder="What's this workspace for?"
                  value={createForm.description}
                  onChange={e => setCreateForm(f => ({ ...f, description: e.target.value }))} />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary flex-1">Cancel</button>
                <button type="submit" disabled={actionLoading || !createForm.name.trim()} className="btn-primary flex-1 flex items-center justify-center gap-2">
                  {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Join modal */}
      {showJoin && (
        <div className="modal-backdrop" onClick={() => setShowJoin(false)}>
          <div className="glass-strong rounded-2xl p-6 w-full max-w-md animate-scale-in" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>Join Workspace</h3>
              <button onClick={() => setShowJoin(false)} className="p-1 rounded-lg hover:bg-white/5 transition-colors" style={{ color: 'var(--text-muted)' }}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleJoin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Invite Code</label>
                <input className="input font-mono tracking-widest text-center text-lg uppercase"
                  placeholder="COLG-7X92" value={joinCode}
                  onChange={e => setJoinCode(e.target.value.toUpperCase())} autoFocus maxLength={10} />
                <p className="text-xs mt-1.5" style={{ color: 'var(--text-muted)' }}>Ask the workspace owner for their invite code</p>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowJoin(false)} className="btn-secondary flex-1">Cancel</button>
                <button type="submit" disabled={actionLoading || !joinCode.trim()} className="btn-primary flex-1 flex items-center justify-center gap-2">
                  {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Hash className="w-4 h-4" />}
                  Join
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
