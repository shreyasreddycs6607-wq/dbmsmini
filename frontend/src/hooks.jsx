// hooks.jsx — small shared hooks.
import { useState, useEffect, useCallback } from 'react';
import Toast from './components/Toast.jsx';

// const [toast, notify] = useToast();  →  render {toast}; notify(msg, 'success'|'error')
export function useToast() {
  const [t, setT] = useState(null);
  const close  = useCallback(() => setT(null), []);
  const notify = useCallback((message, type = 'error') => setT({ message, type }), []);
  return [t && <Toast message={t.message} type={t.type} onClose={close} />, notify];
}

// Value that only updates after `ms` of quiet — keeps search from firing per keystroke.
export function useDebounced(value, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}
