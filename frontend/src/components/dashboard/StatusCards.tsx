import { TrendingUp } from 'lucide-react';
import type { Member } from '@shared/types';
import Avatar from './Avatar';

interface Props {
  myCompleted: number;
  myTotal: number;
  friends: Member[];
  progressOf: (userId: string) => number;
}

export default function StatusCards({ myCompleted, myTotal, friends, progressOf }: Props) {
  const percent = myTotal ? Math.round((myCompleted / myTotal) * 100) : 0;
  const label = 'text-xs font-semibold uppercase tracking-wider';

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
      <div className="glass rounded-2xl p-5 relative overflow-hidden flex flex-col justify-between" style={{ minHeight: '120px' }} data-testid="my-status">
        <div className="flex items-center justify-between">
          <div>
            <p className={`${label} mb-1`} style={{ color: 'var(--text-secondary)' }}>My Status</p>
            <p className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
              {myCompleted} <span className="text-sm font-normal" style={{ color: 'var(--text-secondary)' }}>/ {myTotal} tasks completed</span>
            </p>
          </div>
          <div className="flex items-center gap-1.5 relative z-10">
            <TrendingUp className="w-5 h-5 text-brand-400 opacity-60" />
            <span className="text-3xl font-extrabold" style={{ color: 'var(--text-primary)' }}>{percent}%</span>
          </div>
        </div>
        <div className="progress-bar mt-4" style={{ height: '4px' }}>
          <div className="progress-fill" style={{ width: `${percent}%` }} />
        </div>
      </div>

      <div className="glass rounded-2xl p-5 flex flex-col justify-between" style={{ minHeight: '120px' }}>
        <p className={`${label} mb-2`} style={{ color: 'var(--text-secondary)' }}>Friends' Status</p>
        <div className="space-y-3 overflow-y-auto max-h-20">
          {friends.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>No friends in this workspace yet</p>
          ) : friends.map((m) => (
            <div key={m.userId} className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Avatar user={m.user} size={6} />
                <span className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>{m.user?.name}</span>
              </div>
              <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{progressOf(m.userId)}% complete</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
