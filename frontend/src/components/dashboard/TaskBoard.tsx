import { Calendar, Plus } from 'lucide-react';
import type { Task } from '@shared/types';
import { groupByDueDate } from '../../utils/dates';
import TaskRow from './TaskRow';

interface Props {
  tasks: Task[];
  currentUserId: string | undefined;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onAdd: () => void;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (taskId: string) => void;
}

/** The main list: tasks grouped into Overdue / Today / Tomorrow / Upcoming / No date. */
export default function TaskBoard({ tasks, currentUserId, selectedDate, onSelectDate, onAdd, onToggle, onEdit, onDelete }: Props) {
  const groups = groupByDueDate(tasks);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
            {selectedDate ? `Tasks for ${selectedDate}` : 'Workspace tasks (Date-wise)'}
          </h2>
          {selectedDate && (
            <button onClick={() => onSelectDate('')} className="text-xs px-2 py-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 transition-colors">
              Clear Date Filter
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <label className="relative flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border border-white/10"
            style={{ background: 'var(--bg-card)', color: 'var(--text-secondary)' }}>
            <Calendar className="w-3.5 h-3.5" />
            <span className="sr-only">Filter by due date</span>
            <input type="date" value={selectedDate} onChange={(e) => onSelectDate(e.target.value)}
              className="bg-transparent border-none outline-none text-xs cursor-pointer" style={{ color: 'var(--text-primary)' }} />
          </label>
          <button onClick={onAdd} className="btn-primary flex items-center gap-1.5 text-xs py-1.5 px-3">
            <Plus className="w-3.5 h-3.5" /> Add Task
          </button>
        </div>
      </div>

      {tasks.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 rounded-2xl border border-dashed" style={{ borderColor: 'var(--border)' }}>
          <span className="text-3xl">📝</span>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>No tasks found in this view</p>
          <button onClick={onAdd} className="text-sm text-brand-400 hover:text-brand-300 transition-colors">+ Add a task</button>
        </div>
      ) : groups.map((g) => (
        <section key={g.key} className="glass rounded-2xl p-4 border" style={{ borderColor: 'var(--border)' }} aria-label={g.title} data-group={g.key}>
          <h3 className="text-sm font-bold mb-3 flex items-center justify-between" style={{ color: 'var(--text-primary)' }}>
            <span>{g.title}</span>
            <span className="text-xs font-normal px-2 py-0.5 rounded-full bg-white/5" style={{ color: 'var(--text-muted)' }}>
              {g.tasks.length} {g.tasks.length === 1 ? 'task' : 'tasks'}
            </span>
          </h3>
          <div className="space-y-2">
            {g.tasks.map((t) => (
              <TaskRow key={t.id} task={t} isOwn={t.userId === currentUserId} onToggle={onToggle} onEdit={onEdit} onDelete={onDelete} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
