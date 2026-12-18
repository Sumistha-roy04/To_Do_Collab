import { describe, it, expect } from 'vitest';
import { toLocalDateString, addDays, daysBetween, getDueLabel, groupByDueDate } from './dates';

// 18 Dec 2026, 11:30 pm local time: late in the day, where UTC based code used to slip a day.
const NOW = new Date(2026, 11, 18, 23, 30);

describe('date helpers', () => {
  it('formats local dates without shifting to UTC', () => {
    expect(toLocalDateString(NOW)).toBe('2026-12-18');
    expect(toLocalDateString(new Date(2026, 0, 5, 0, 10))).toBe('2026-01-05');
  });

  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('counts calendar days', () => {
    expect(daysBetween('2026-12-18', '2026-12-25')).toBe(7);
    expect(daysBetween('2026-12-18', '2026-12-17')).toBe(-1);
  });
});

describe('getDueLabel', () => {
  it.each([
    [null, false, null],
    ['2026-12-10', true, { label: 'Done', cls: 'due-done' }],
    ['2026-12-17', false, { label: 'Overdue', cls: 'due-overdue' }],
    ['2026-12-18', false, { label: 'Today', cls: 'due-soon' }],
    ['2026-12-19', false, { label: 'Tomorrow', cls: 'due-soon' }],
    ['2026-12-21', false, { label: '3d', cls: 'due-normal' }],
    ['2027-01-01', false, { label: '14d', cls: 'due-normal' }],
  ])('%s (completed=%s)', (due, completed, expected) => {
    expect(getDueLabel(due, completed, NOW)).toEqual(expected);
  });
});

describe('groupByDueDate', () => {
  const task = (id: string, dueDate: string | null, completed = false) => ({ id, dueDate, completed });

  it('puts each task in the right section and drops empty sections', () => {
    const groups = groupByDueDate([
      task('late', '2026-12-01'),
      task('late-but-done', '2026-12-01', true),
      task('today', '2026-12-18'),
      task('tomorrow', '2026-12-19'),
      task('later', '2027-02-01'),
      task('no-date', null),
    ], NOW);

    expect(groups.map((g) => [g.key, g.tasks.map((t) => t.id)])).toEqual([
      ['overdue', ['late']],
      ['today', ['today']],
      ['tomorrow', ['tomorrow']],
      ['upcoming', ['later']],
      ['none', ['no-date']],
    ]);
  });

  it('returns nothing for an empty list', () => {
    expect(groupByDueDate([], NOW)).toEqual([]);
  });
});
