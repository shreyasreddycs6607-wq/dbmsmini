// Toast.jsx — reusable notification (auto-dismisses after 4s)
import { useEffect } from 'react';

const STYLE = {
  error:   { box: 'bg-red-50 border-red-400 text-red-800',       icon: '⚠️', title: 'Error' },
  success: { box: 'bg-green-50 border-green-400 text-green-800', icon: '✅', title: 'Success' },
  info:    { box: 'bg-blue-50 border-blue-400 text-blue-800',    icon: 'ℹ️', title: 'Info' },
};

export default function Toast({ message, type = 'error', onClose }) {
  // Restart the timer only when a new message arrives, not on every parent render.
  useEffect(() => {
    const t = setTimeout(onClose, 4000);
    return () => clearTimeout(t);
  }, [message, type, onClose]);

  const s = STYLE[type] || STYLE.info;
  return (
    <div role="alert" className={`fixed top-4 right-4 z-50 max-w-sm border-l-4 rounded-lg shadow-lg px-4 py-3 ${s.box}`}>
      <div className="flex items-start gap-2">
        <span className="text-lg">{s.icon}</span>
        <div>
          <p className="font-semibold text-sm">{s.title}</p>
          <p className="text-sm mt-0.5">{message}</p>
        </div>
        <button onClick={onClose} aria-label="Dismiss" className="ml-auto text-lg leading-none opacity-60 hover:opacity-100">×</button>
      </div>
    </div>
  );
}
