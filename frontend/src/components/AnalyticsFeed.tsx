import React, { useState } from 'react';
import { BarChart3, TrendingUp, Calendar, CheckSquare, Trophy, Star } from 'lucide-react';
import type { Task } from '../pages/DashboardPage';

interface Member {
  userId: string;
  role: string;
  joinedAt: string;
  user?: {
    id: string;
    name: string;
    avatar: string | null;
    email: string;
  };
}

interface Props {
  tasks: Task[];
  members: Member[];
  currentUserId: string;
}

export default function AnalyticsFeed({ tasks, members, currentUserId }: Props) {
  const [timeframe, setTimeframe] = useState<'day' | 'week' | 'month'>('week');
  const [selectedUser, setSelectedUser] = useState<string>('all');

  // Filter tasks based on selected user
  const userFilteredTasks = selectedUser === 'all'
    ? tasks
    : tasks.filter(t => t.userId === selectedUser);

  // Get date strings for time calculations
  const getLocalDateString = (dateObj: Date) => {
    const tzOffset = dateObj.getTimezoneOffset() * 60000;
    return new Date(dateObj.getTime() - tzOffset).toISOString().slice(0, 10);
  };

  const todayStr = getLocalDateString(new Date());

  // Helpers to check timeframe containment
  const getStartOfWeek = (d: Date) => {
    const date = new Date(d);
    const day = date.getDay();
    const diff = date.getDate() - day + (day === 0 ? -6 : 1); // Adjust when day is Sunday
    return new Date(date.setDate(diff));
  };

  // Group tasks by period
  const getPeriods = () => {
    const periodsMap: { [key: string]: { assigned: number; completed: number; list: Task[] } } = {};
    const now = new Date();

    if (timeframe === 'day') {
      // Last 7 days
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(now.getDate() - i);
        const dayStr = getLocalDateString(d);
        const label = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
        periodsMap[dayStr] = { assigned: 0, completed: 0, list: [] };
        // Save display label as key reference
        (periodsMap[dayStr] as any).label = label;
      }

      userFilteredTasks.forEach(t => {
        const dateStr = t.createdAt.slice(0, 10);
        if (periodsMap[dateStr]) {
          periodsMap[dateStr].assigned++;
          if (t.completed) periodsMap[dateStr].completed++;
          periodsMap[dateStr].list.push(t);
        }
      });
    } else if (timeframe === 'week') {
      // Last 4 weeks
      for (let i = 3; i >= 0; i--) {
        const d = new Date();
        d.setDate(now.getDate() - (i * 7));
        const start = getStartOfWeek(d);
        const end = new Date(start);
        end.setDate(start.getDate() + 6);
        const startStr = getLocalDateString(start);
        const endStr = getLocalDateString(end);
        const label = `Week ${now.getDate() - d.getDate() < 7 && i === 0 ? 'Current' : 4 - i}`;

        periodsMap[label] = { assigned: 0, completed: 0, list: [] };
        (periodsMap[label] as any).start = startStr;
        (periodsMap[label] as any).end = endStr;
        (periodsMap[label] as any).label = `${start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} - ${end.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
      }

      userFilteredTasks.forEach(t => {
        const taskDate = t.createdAt.slice(0, 10);
        Object.keys(periodsMap).forEach(key => {
          const start = (periodsMap[key] as any).start;
          const end = (periodsMap[key] as any).end;
          if (taskDate >= start && taskDate <= end) {
            periodsMap[key].assigned++;
            if (t.completed) periodsMap[key].completed++;
            periodsMap[key].list.push(t);
          }
        });
      });
    } else {
      // Last 3 months
      for (let i = 2; i >= 0; i--) {
        const d = new Date();
        d.setMonth(now.getMonth() - i);
        const year = d.getFullYear();
        const month = d.getMonth();
        const label = d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
        periodsMap[label] = { assigned: 0, completed: 0, list: [] };
        (periodsMap[label] as any).year = year;
        (periodsMap[label] as any).month = month;
        (periodsMap[label] as any).label = label;
      }

      userFilteredTasks.forEach(t => {
        const dateObj = new Date(t.createdAt);
        const year = dateObj.getFullYear();
        const month = dateObj.getMonth();

        Object.keys(periodsMap).forEach(key => {
          const targetYear = (periodsMap[key] as any).year;
          const targetMonth = (periodsMap[key] as any).month;
          if (year === targetYear && month === targetMonth) {
            periodsMap[key].assigned++;
            if (t.completed) periodsMap[key].completed++;
            periodsMap[key].list.push(t);
          }
        });
      });
    }

    return Object.keys(periodsMap).map(key => ({
      key,
      label: (periodsMap[key] as any).label,
      ...periodsMap[key]
    }));
  };

  const periodData = getPeriods();

  // Summary Metrics
  const totalAssigned = userFilteredTasks.length;
  const totalCompleted = userFilteredTasks.filter(t => t.completed).length;
  const strikeRate = totalAssigned ? Math.round((totalCompleted / totalAssigned) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Filters Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
            <BarChart3 className="w-5 h-5 text-brand-400" />
            Performance Analytics
          </h2>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Analyze task assignment & strike rates</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* User selector */}
          <select 
            value={selectedUser} 
            onChange={(e) => setSelectedUser(e.target.value)}
            className="text-xs px-3 py-1.5 rounded-full border border-white/10 bg-transparent cursor-pointer"
            style={{ color: 'var(--text-secondary)', background: 'var(--bg-card)' }}
          >
            <option value="all">Everyone's Performance</option>
            {members.map(m => (
              <option key={m.userId} value={m.userId}>
                {m.userId === currentUserId ? 'My Performance' : m.user?.name}
              </option>
            ))}
          </select>

          {/* Timeframe selector */}
          <div className="flex bg-white/5 rounded-full p-0.5 border border-white/10">
            {(['day', 'week', 'month'] as const).map(mode => (
              <button
                key={mode}
                onClick={() => setTimeframe(mode)}
                className={`text-xs px-3 py-1 rounded-full capitalize transition-all ${timeframe === mode ? 'bg-brand-600 text-white font-medium shadow-md' : 'text-gray-400 hover:text-gray-200'}`}
              >
                {mode === 'day' ? 'Daily' : mode === 'week' ? 'Weekly' : 'Monthly'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Analytics Hero Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass rounded-2xl p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 flex items-center justify-center text-indigo-400">
            <CheckSquare className="w-6 h-6" />
          </div>
          <div>
            <p className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>{totalAssigned}</p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Assigned Tasks</p>
          </div>
        </div>

        <div className="glass rounded-2xl p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-green-500/10 flex items-center justify-center text-green-400">
            <Trophy className="w-6 h-6" />
          </div>
          <div>
            <p className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>{totalCompleted}</p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Completed Tasks</p>
          </div>
        </div>

        <div className="glass rounded-2xl p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-yellow-500/10 flex items-center justify-center text-yellow-400">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div className="flex-1">
            <p className="text-2xl font-bold flex items-baseline gap-1" style={{ color: 'var(--text-primary)' }}>
              {strikeRate}%
              <span className="text-xs font-normal" style={{ color: 'var(--text-muted)' }}>strike rate</span>
            </p>
            {/* mini progress bar */}
            <div className="progress-bar mt-1.5" style={{ height: '4px' }}>
              <div className="progress-fill" style={{ width: `${strikeRate}%`, background: 'var(--brand-light)' }} />
            </div>
          </div>
        </div>
      </div>

      {/* Chart visualization list */}
      <div className="glass rounded-2xl p-5 border" style={{ borderColor: 'var(--border)' }}>
        <h3 className="text-sm font-semibold mb-6 flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
          <Calendar className="w-4 h-4 text-brand-400" />
          Performance Breakdown
        </h3>

        <div className="space-y-6">
          {periodData.map(period => {
            const periodStrike = period.assigned ? Math.round((period.completed / period.assigned) * 100) : 0;
            return (
              <div key={period.key} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between text-xs gap-2">
                  <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>{period.label}</div>
                  <div style={{ color: 'var(--text-secondary)' }}>
                    {period.completed}/{period.assigned} completed · <span className="font-bold text-brand-400">{periodStrike}% Strike Rate</span>
                  </div>
                </div>

                {/* Progress Visual Bar */}
                <div className="relative w-full h-8 bg-white/5 rounded-xl border border-white/5 overflow-hidden flex items-center px-3">
                  {/* Completion Fill */}
                  <div 
                    className="absolute left-0 top-0 bottom-0 bg-brand-600/20 transition-all duration-500" 
                    style={{ width: `${periodStrike}%` }} 
                  />
                  {/* Labels on top of progress bar */}
                  <div className="relative z-10 w-full flex items-center justify-between text-[11px] text-gray-400">
                    <span>{period.assigned > 0 ? `${period.assigned} Assigned` : 'No tasks assigned'}</span>
                    {period.assigned > 0 && (
                      <span className="flex items-center gap-1">
                        <Star className="w-3 h-3 text-yellow-400 fill-yellow-400" />
                        {periodStrike >= 80 ? 'Excellent 🔥' : periodStrike >= 50 ? 'Good 👍' : 'Needs Focus ⏳'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
