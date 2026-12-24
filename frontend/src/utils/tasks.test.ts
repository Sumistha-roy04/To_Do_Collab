import { describe, it, expect } from 'vitest';
import type { Task } from '@shared/types';
import { countTasks, defaultFilters, filterTasks, greetingFor, memberProgress, upsertTask } from './tasks';

const task = (id: string, over: Partial<Task> = {}): Task => ({
  id, workspaceId: 'w1', userId: 'me', title: id, description: '', completed: false,
  priority: 'medium', category: 'other', dueDate: null, createdAt: '2026-12-01T00:00:00Z', ...over,
});

const tasks = [
  task('a'),
  task('b', { completed: true, priority: 'high' }),
  task('c', { userId: 'friend', dueDate: '2026-12-24' }),
  task('d', { userId: 'friend', completed: true, category: 'study' }),
];
const ids = (list: Task[]) => list.map((t) => t.id);

describe('filterTasks', () => {
  it('shows everything by default', () => {
    expect(ids(filterTasks(tasks, defaultFilters, 'me'))).toEqual(['a', 'b', 'c', 'd']);
  });

  it.each([
    ['my', ['a', 'b']],
    ['completed', ['b', 'd']],
    ['pending', ['a', 'c']],
    ['high', ['b']],
  ] as const)('view %s', (view, expected) => {
    expect(ids(filterTasks(tasks, { ...defaultFilters, view }, 'me'))).toEqual(expected);
  });

  it('combines member, category and date filters', () => {
    expect(ids(filterTasks(tasks, { ...defaultFilters, userId: 'friend' }, 'me'))).toEqual(['c', 'd']);
    expect(ids(filterTasks(tasks, { ...defaultFilters, category: 'study' }, 'me'))).toEqual(['d']);
    expect(ids(filterTasks(tasks, { ...defaultFilters, date: '2026-12-24' }, 'me'))).toEqual(['c']);
    expect(ids(filterTasks(tasks, { ...defaultFilters, view: 'completed', userId: 'friend' }, 'me'))).toEqual(['d']);
  });
});

describe('progress and counts', () => {
  it('computes per-member progress', () => {
    expect(memberProgress(tasks, 'me')).toBe(50);
    expect(memberProgress([...tasks, task('e', { userId: 'friend' })], 'friend')).toBe(33);
    expect(memberProgress(tasks, 'nobody')).toBe(0);
  });

  it('counts the sidebar badges', () => {
    expect(countTasks(tasks, 'me')).toEqual({ all: 4, my: 2, myCompleted: 1, completed: 2, pending: 2, high: 1 });
  });
});

describe('upsertTask', () => {
  it('replaces an existing task in place', () => {
    const next = upsertTask(tasks, task('b', { title: 'renamed' }));
    expect(ids(next)).toEqual(['a', 'b', 'c', 'd']);
    expect(next[1].title).toBe('renamed');
  });

  it('appends a new task once, even if the event arrives twice', () => {
    const once = upsertTask(tasks, task('z'));
    expect(ids(upsertTask(once, task('z')))).toEqual(['a', 'b', 'c', 'd', 'z']);
  });
});

it('greets by time of day', () => {
  expect(greetingFor(8)).toBe('Good morning');
  expect(greetingFor(13)).toBe('Good afternoon');
  expect(greetingFor(21)).toBe('Good evening');
});
