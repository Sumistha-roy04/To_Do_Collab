import { useToast } from '../contexts/ToastContext';
import { X, CheckCircle2, AlertCircle, Info, AlertTriangle } from 'lucide-react';

export default function ToastContainer() {
  const { toasts, removeToast } = useToast();

  const icons = {
    success: <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0" />,
    error: <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />,
    info: <Info className="w-4 h-4 text-blue-400 flex-shrink-0" />,
    warning: <AlertTriangle className="w-4 h-4 text-yellow-400 flex-shrink-0" />,
  };

  const colors = {
    success: 'bg-green-500/10 border-green-500/20 text-green-100',
    error: 'bg-red-500/10 border-red-500/20 text-red-100',
    info: 'bg-blue-500/10 border-blue-500/20 text-blue-100',
    warning: 'bg-yellow-500/10 border-yellow-500/20 text-yellow-100',
  };

  if (!toasts.length) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
      {toasts.map(t => (
        <div key={t.id} className={`toast border ${colors[t.type]} shadow-2xl`}>
          {icons[t.type]}
          <p className="flex-1 text-sm">{t.message}</p>
          <button onClick={() => removeToast(t.id)} className="opacity-60 hover:opacity-100 transition-opacity flex-shrink-0">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
