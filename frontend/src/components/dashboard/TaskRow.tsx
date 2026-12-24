import { memo } from 'react';
import { Clock, Edit3, Trash2 } from 'lucide-react';
import type { Task } from '@shared/types';
import { getDueLabel } from '../../utils/dates';
import Avatar from './Avatar';

interface Props {
  task: Task;
  isOwn: boolean;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (taskId: string) => void;
}

function TaskRow({ task, isOwn, onToggle, onEdit, onDelete }: Props) {
  const due = getDueLabel(task.dueDate, task.completed);

  return (
    <div className={`task-card group relative ${task.completed ? 'completed' : ''}`} data-testid="task-row" data-task-title={task.title}>
      <div className="flex items-start gap-3">
        <button
          onClick={() => isOwn && onToggle(task)}
          className={`task-checkbox mt-0.5 ${task.completed ? 'checked' : ''} ${!isOwn ? 'readonly' : 'hover:border-brand-400'}`}
          disabled={!isOwn}
          aria-pressed={task.completed}
          aria-label={isOwn ? `Mark "${task.title}" as ${task.completed ? 'not done' : 'done'}` : `"${task.title}" (read-only)`}
          title={isOwn ? 'Toggle completion' : 'Read-only'}
        >
          {task.completed && (
            <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 12 12" aria-hidden>
              <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </button>

        <div className="flex-1 min-w-0">
          <p className={`font-medium text-sm ${task.completed ? 'line-through' : ''}`}
            style={{ color: task.completed ? 'var(--text-muted)' : 'var(--text-primary)' }}>
            {task.title}
          </p>
          {task.description && (
            <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>{task.description}</p>
          )}
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            <div className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-white/5 border border-white/10" style={{ color: 'var(--text-secondary)' }}>
              <Avatar user={task.user} size={4} />
              <span>{isOwn ? 'Me' : task.user?.name || 'Someone'}</span>
            </div>
            {due && (
              <span className={`text-xs flex items-center gap-1 ${due.cls}`}>
                <Clock className="w-3 h-3" /> {due.label}
              </span>
            )}
          </div>
        </div>

        {isOwn && (
          <div className="flex items-center gap-1">
            <button onClick={() => onEdit(task)}
              className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity hover:bg-white/10 text-gray-400 hover:text-white"
              title="Edit task" aria-label={`Edit "${task.title}"`}>
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => { if (confirm('Delete this task?')) onDelete(task.id); }}
              className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity hover:bg-red-500/10 text-gray-400 hover:text-red-400"
              title="Delete task" aria-label={`Delete "${task.title}"`}>
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// Memoised: a live update to one task re-renders only that row.
export default memo(TaskRow);
