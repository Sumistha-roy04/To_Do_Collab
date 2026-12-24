import { Bell, CheckSquare, ChevronLeft, Menu, Search, Settings, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { PublicUser, Workspace } from '@shared/types';
import Avatar from './Avatar';

interface Props {
  workspace: Workspace;
  user: PublicUser | null;
  isOwner: boolean;
  onSearch: () => void;
  onToggleMembers: () => void;
  onToggleNotifications: () => void;
  onSettings: () => void;
  onToggleSidebar: () => void;
}

const iconButton = 'p-2 rounded-lg hover:bg-white/5 transition-colors';

export default function DashboardNav({
  workspace, user, isOwner, onSearch, onToggleMembers, onToggleNotifications, onSettings, onToggleSidebar,
}: Props) {
  const navigate = useNavigate();
  const muted = { color: 'var(--text-muted)' };

  return (
    <nav className="border-b sticky top-0 z-30 flex-shrink-0"
      style={{ background: 'rgba(15,15,26,0.95)', backdropFilter: 'blur(20px)', borderColor: 'var(--border)' }}>
      <div className="px-4 h-14 flex items-center gap-3">
        <button onClick={() => navigate('/workspaces')} className="p-1.5 rounded-lg hover:bg-white/5 transition-colors flex-shrink-0"
          style={muted} aria-label="Back to workspaces">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="w-7 h-7 rounded-lg bg-brand-600 flex items-center justify-center flex-shrink-0">
          <CheckSquare className="w-3.5 h-3.5 text-white" />
        </div>
        <div className="flex flex-col leading-tight min-w-0">
          <span className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{workspace.name}</span>
          <span className="text-xs" style={muted}>{workspace.members.length} members</span>
        </div>

        <div className="flex-1" />

        <button onClick={onSearch} className={`${iconButton} hidden sm:block`} style={muted} title="Search" aria-label="Search">
          <Search className="w-4.5 h-4.5" />
        </button>
        <button onClick={onToggleMembers} className={`${iconButton} hidden sm:block`} style={muted} title="Members" aria-label="Members">
          <Users className="w-4.5 h-4.5" />
        </button>
        <button onClick={onToggleNotifications} className={iconButton} style={muted} title="Notifications" aria-label="Notifications">
          <Bell className="w-4.5 h-4.5" />
        </button>
        {isOwner && (
          <button onClick={onSettings} className={iconButton} style={muted} title="Settings" aria-label="Workspace settings">
            <Settings className="w-4.5 h-4.5" />
          </button>
        )}
        <button onClick={() => navigate('/profile')} className="flex-shrink-0" aria-label="Your profile">
          <Avatar user={user ? { name: user.name, avatar: user.avatar } : null} size={8} />
        </button>
        <button onClick={onToggleSidebar} className="p-2 rounded-lg hover:bg-white/5 sm:hidden" style={muted} aria-label="Menu">
          <Menu className="w-4 h-4" />
        </button>
      </div>
    </nav>
  );
}
