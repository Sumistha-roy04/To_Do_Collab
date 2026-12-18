// Date helpers that work on plain "YYYY-MM-DD" strings in the user's local time zone.
// Due dates are stored without a time, so comparing strings avoids UTC off-by-one bugs.

export const toLocalDateString = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

// Parses "YYYY-MM-DD" as local midnight (new Date('2026-12-24') would be UTC midnight).
export const parseLocalDate = (s: string): Date => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (s: string, days: number): string => {
  const d = parseLocalDate(s);
  d.setDate(d.getDate() + days);
  return toLocalDateString(d);
};

// Whole calendar days from `from` to `to` (both "YYYY-MM-DD"), DST safe.
export const daysBetween = (from: string, to: string): number => {
  const a = parseLocalDate(from);
  const b = parseLocalDate(to);
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
    - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
};

export type DueLabel = { label: string; cls: 'due-done' | 'due-soon' | 'due-overdue' | 'due-normal' };

export const getDueLabel = (dueDate: string | null, completed: boolean, now: Date = new Date()): DueLabel | null => {
  if (!dueDate) return null;
  if (completed) return { label: 'Done', cls: 'due-done' };
  const diff = daysBetween(toLocalDateString(now), dueDate);
  if (diff < 0) return { label: 'Overdue', cls: 'due-overdue' };
  if (diff === 0) return { label: 'Today', cls: 'due-soon' };
  if (diff === 1) return { label: 'Tomorrow', cls: 'due-soon' };
  return { label: `${diff}d`, cls: 'due-normal' };
};

type Dated = { dueDate: string | null; completed: boolean };

export type DueGroup<T> = { key: 'overdue' | 'today' | 'tomorrow' | 'upcoming' | 'none'; title: string; tasks: T[] };

// Splits tasks into the dashboard's "Overdue / Today / Tomorrow / Upcoming / No date" sections.
// Completed tasks that are past due are not "overdue", so they are left out of every group,
// matching the previous behaviour of the dashboard.
export const groupByDueDate = <T extends Dated>(tasks: T[], now: Date = new Date()): DueGroup<T>[] => {
  const today = toLocalDateString(now);
  const tomorrow = addDays(today, 1);
  const groups: DueGroup<T>[] = [
    { key: 'overdue', title: '🔴 Overdue', tasks: tasks.filter((t) => !t.completed && !!t.dueDate && t.dueDate < today) },
    { key: 'today', title: '⚡ Today', tasks: tasks.filter((t) => t.dueDate === today) },
    { key: 'tomorrow', title: '📅 Tomorrow', tasks: tasks.filter((t) => t.dueDate === tomorrow) },
    { key: 'upcoming', title: '🚀 Upcoming', tasks: tasks.filter((t) => !!t.dueDate && t.dueDate > tomorrow) },
    { key: 'none', title: '⏳ Later / No Due Date', tasks: tasks.filter((t) => !t.dueDate) },
  ];
  return groups.filter((g) => g.tasks.length > 0);
};
