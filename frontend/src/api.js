// api.js — one fetch wrapper for the whole app.
// Pass `body` as a plain object; it is JSON-encoded here, so never stringify it first.
// Throws Error(message) on non-2xx, so DB SIGNAL text (e.g. "Insufficient
// stock for this item") reaches the toast untouched.

// Staff token: kept for this browser tab only.
export const session = {
  get:   () => sessionStorage.getItem('staffToken'),
  set:   t  => sessionStorage.setItem('staffToken', t),
  clear: () => sessionStorage.removeItem('staffToken'),
};

export async function api(path, { method = 'GET', body } = {}) {
  const token = session.get();
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(body  && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => { throw new Error('Cannot reach the server. Is the backend running?'); });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) {          // expired, or the server restarted
    session.clear();
    window.dispatchEvent(new Event('staff-signed-out'));
    return api(path, { method, body });       // once more as a guest; the token is gone now
  }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
