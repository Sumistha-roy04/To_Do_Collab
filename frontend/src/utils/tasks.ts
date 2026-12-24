import type { Task } from '@shared/types';

export type ViewFilter = 'all' | 'my' | 'completed' | 'pending' | 'high' | 'history' | 'analytics';

export interface TaskFilters {
  view: ViewFilter;
  userId: string | 'all';
  priority: string | 'all';
  category: string | 'all';
  /** "YYYY-MM-DD" or empty for any date. */
  date: string;
}

export const defaultFilters: TaskFilters = { view: 'all', userId: 'all', priority: 'all', category: 'all', date: '' };

/** Applies the sidebar view plus the member, priority, category and calendar filters. */
export function filterTasks(tasks: Task[], f: TaskFilters, currentUserId: string | undefined): Task[] {
  return tasks.filter((t) => {
    if (f.view === 'my' && t.userId !== currentUserId) return false;
    if (f.view === 'completed' && !t.completed) return false;
    if (f.view === 'pending' && t.completed) return false;
    if (f.view === 'high' && t.priority !== 'high') return false;
    if (f.userId !== 'all' && t.userId !== f.userId) return false;
    if (f.priority !== 'all' && t.priority !== f.priority) return false;
    if (f.category !== 'all' && t.category !== f.category) return false;
    if (f.date && t.dueDate !== f.date) return false;
    return true;
  });
}

/** Percentage (0-100) of a member's tasks that are done. */
export function memberProgress(tasks: Task[], userId: string): number {
  const mine = tasks.filter((t) => t.userId === userId);
  if (!mine.length) return 0;
  return Math.round((mine.filter((t) => t.completed).length / mine.length) * 100);
}

export interface TaskCounts { all: number; my: number; myCompleted: number; completed: number; pending: number; high: number }

export function countTasks(tasks: Task[], currentUserId: string | undefined): TaskCounts {
  const completed = tasks.filter((t) => t.completed).length;
  const mine = tasks.filter((t) => t.userId === currentUserId);
  return {
    all: tasks.length,
    my: mine.length,
    myCompleted: mine.filter((t) => t.completed).length,
    completed,
    pending: tasks.length - completed,
    high: tasks.filter((t) => t.priority === 'high').length,
  };
}

/** Applies a live update from the server without duplicating or reordering tasks. */
export function upsertTask(tasks: Task[], task: Task): Task[] {
  return tasks.some((t) => t.id === task.id) ? tasks.map((t) => (t.id === task.id ? task : t)) : [...tasks, task];
}

export const greetingFor = (hour: number) => (hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening');
