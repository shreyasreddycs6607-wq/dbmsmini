// CustomerManagement.jsx — Add, edit, search, view customers
import { useState, useEffect, useCallback } from 'react';
import { api } from '../api.js';
import { useToast, useDebounced } from '../hooks.jsx';
import { ROLE_COLOR, STATUS_COLOR, inr, fmtDate } from '../ui.js';

const EMPTY = { full_name: '', role: 'Student', phone: '' };

export default function CustomerManagement() {
  const [customers, setCustomers] = useState([]);
  const [form,      setForm]      = useState(EMPTY);
  const [editId,    setEditId]    = useState(null);
  const [search,    setSearch]    = useState('');
  const [selected,  setSelected]  = useState(null);  // customer detail
  const [loading,   setLoading]   = useState(false);
  const [toast, notify]           = useToast();
  const q = useDebounced(search.trim());

  const loadCustomers = useCallback(
    () => api(q ? `/customers/search?q=${encodeURIComponent(q)}` : '/customers')
      .then(setCustomers).catch(e => notify(e.message)),
    [q, notify]
  );
  useEffect(() => { loadCustomers(); }, [loadCustomers]);

  const set   = key => e => setForm(f => ({ ...f, [key]: e.target.value }));
  const reset = () => { setEditId(null); setForm(EMPTY); };

  const handleSubmit = async e => {
    e.preventDefault();
    setLoading(true);
    try {
      await api(editId ? `/customers/${editId}` : '/customers', {
        method: editId ? 'PUT' : 'POST',
        body: form,
      });
      notify(editId ? 'Customer updated!' : 'Customer added!', 'success');
      reset();
      loadCustomers();
    } catch (err) {
      notify(err.message);
    } finally {
      setLoading(false);
    }
  };

  const viewDetail = cust =>
    api(`/customers/${cust.customer_id}`).then(setSelected).catch(e => notify(e.message));

  const startEdit = c => {
    setEditId(c.customer_id);
    setForm({ full_name: c.full_name, role: c.role, phone: c.phone || '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="space-y-6">
      {toast}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* ── Form ── */}
        <div className="card lg:col-span-1">
          <h2 className="text-lg font-bold mb-4">{editId ? '✏️ Edit Customer' : '➕ Add Customer'}</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Full Name *</label>
              <input className="input" value={form.full_name} onChange={set('full_name')}
                placeholder="e.g. Anmisha Reddy" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Role *</label>
              <select className="input" value={form.role} onChange={set('role')}>
                {Object.keys(ROLE_COLOR).map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Phone</label>
              <input className="input" value={form.phone} onChange={set('phone')}
                placeholder="10-digit mobile number" maxLength={15} inputMode="tel" />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn-primary flex-1" disabled={loading}>
                {loading ? 'Saving…' : editId ? 'Update' : 'Add Customer'}
              </button>
              {editId && <button type="button" className="btn-secondary" onClick={reset}>Cancel</button>}
            </div>
          </form>
        </div>

        {/* ── List ── */}
        <div className="card lg:col-span-2">
          <div className="flex flex-col sm:flex-row gap-3 mb-4">
            <h2 className="text-lg font-bold flex-1">Customers ({customers.length})</h2>
            <input className="input sm:w-56" placeholder="Search name or phone…"
              value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  {['ID','Name','Role','Phone','Actions'].map(h => (
                    <th key={h} className="table-th">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {customers.length === 0 ? (
                  <tr><td colSpan={5} className="table-td text-center text-gray-400 py-8">No customers found</td></tr>
                ) : customers.map(c => (
                  <tr key={c.customer_id} className="hover:bg-orange-50">
                    <td className="table-td font-mono text-xs text-gray-400">{c.customer_id}</td>
                    <td className="table-td font-medium">{c.full_name}</td>
                    <td className="table-td"><span className={`badge ${ROLE_COLOR[c.role]}`}>{c.role}</span></td>
                    <td className="table-td text-gray-500">{c.phone || '—'}</td>
                    <td className="table-td">
                      <div className="flex gap-2">
                        <button onClick={() => viewDetail(c)}
                          className="text-xs btn bg-orange-100 text-orange-700 hover:bg-orange-200 py-1">View</button>
                        <button onClick={() => startEdit(c)}
                          className="text-xs btn bg-blue-100 text-blue-700 hover:bg-blue-200 py-1">Edit</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ── Customer Detail Panel ── */}
      {selected && (
        <div className="card border-orange-200">
          <div className="flex justify-between items-start mb-4">
            <div>
              <h3 className="text-lg font-bold">{selected.full_name}</h3>
              <p className="text-sm text-gray-500">
                <span className={`badge ${ROLE_COLOR[selected.role]} mr-2`}>{selected.role}</span>
                {selected.phone && <span>📞 {selected.phone}</span>}
              </p>
            </div>
            <button onClick={() => setSelected(null)} aria-label="Close"
              className="text-gray-400 hover:text-gray-700 text-xl">×</button>
          </div>
          <h4 className="text-sm font-semibold text-gray-600 mb-2">Order History</h4>
          {!selected.orders?.length ? (
            <p className="text-sm text-gray-400">No orders yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr>
                  {['Order ID','Date','Total','Status'].map(h => (
                    <th key={h} className="table-th">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {selected.orders.map(o => (
                  <tr key={o.order_id} className="hover:bg-gray-50">
                    <td className="table-td font-mono">#{o.order_id}</td>
                    <td className="table-td">{fmtDate(o.order_date)}</td>
                    <td className="table-td font-semibold">{inr(o.total_amount)}</td>
                    <td className="table-td"><span className={`badge ${STATUS_COLOR[o.status]}`}>{o.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
