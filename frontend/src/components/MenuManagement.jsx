// MenuManagement.jsx — Full CRUD for Menu_Item
import { useState, useEffect, useCallback } from 'react';
import { api } from '../api.js';
import { useToast, useDebounced } from '../hooks.jsx';
import { inr } from '../ui.js';

const EMPTY_FORM = { item_name: '', category_id: '', price: '', stock_qty: '', is_available: true };
const LOW_STOCK  = 10;

export default function MenuManagement() {
  const [items,      setItems]      = useState([]);
  const [categories, setCategories] = useState([]);
  const [form,       setForm]       = useState(EMPTY_FORM);
  const [editId,     setEditId]     = useState(null);
  const [search,     setSearch]     = useState('');
  const [loading,    setLoading]    = useState(false);
  const [toast, notify]             = useToast();
  const q = useDebounced(search.trim());

  const loadItems = useCallback(
    () => api(q ? `/menu/search?q=${encodeURIComponent(q)}` : '/menu')
      .then(setItems).catch(e => notify(e.message)),
    [q, notify]
  );
  useEffect(() => { loadItems(); }, [loadItems]);

  useEffect(() => {
    api('/categories').then(setCategories).catch(e => notify(e.message));
  }, [notify]);

  const set    = key => e => setForm(f => ({ ...f, [key]: e.target.value }));
  const reset  = () => { setEditId(null); setForm(EMPTY_FORM); };

  const handleSubmit = async e => {
    e.preventDefault();
    setLoading(true);
    try {
      await api(editId ? `/menu/${editId}` : '/menu', {
        method: editId ? 'PUT' : 'POST',
        body: {
          ...form,
          price:     parseFloat(form.price),
          stock_qty: parseInt(form.stock_qty) || 0,
        },
      });
      notify(editId ? 'Item updated!' : 'Item added!', 'success');
      reset();
      loadItems();
    } catch (err) {
      notify(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = item => {
    setEditId(item.item_id);
    setForm({
      item_name:    item.item_name,
      category_id:  item.category_id,
      price:        item.price,
      stock_qty:    item.stock_qty,
      is_available: Boolean(item.is_available),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleAvailable = async item => {
    try {
      const { message } = await api(`/menu/${item.item_id}/availability`, {
        method: 'PATCH', body: { is_available: !item.is_available },
      });
      notify(`${item.item_name}: ${message}`, 'success');
      loadItems();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleDelete = async id => {
    if (!window.confirm('Delete this menu item?')) return;
    try {
      await api(`/menu/${id}`, { method: 'DELETE' });
      notify('Item deleted.', 'success');
      loadItems();
    } catch (err) {
      notify(err.message);   // e.g. FK RESTRICT: item already appears in orders
    }
  };

  return (
    <div className="space-y-6">
      {toast}

      {/* ── Form ── */}
      <div className="card">
        <h2 className="text-lg font-bold mb-4">{editId ? '✏️ Edit Item' : '➕ Add Menu Item'}</h2>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Item Name *</label>
            <input className="input" value={form.item_name} onChange={set('item_name')}
              placeholder="e.g. Masala Dosa" required />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Category *</label>
            <select className="input" value={form.category_id} onChange={set('category_id')} required>
              <option value="">Select category</option>
              {categories.map(c => (
                <option key={c.category_id} value={c.category_id}>{c.category_name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Price (₹) *</label>
            <input className="input" type="number" min="0.01" step="0.01" value={form.price}
              onChange={set('price')} placeholder="0.00" required />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Stock Qty</label>
            <input className="input" type="number" min="0" value={form.stock_qty}
              onChange={set('stock_qty')} placeholder="0" />
          </div>
          <div className="flex items-end gap-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" className="w-4 h-4 accent-orange-500"
                checked={Boolean(form.is_available)}
                onChange={e => setForm(f => ({ ...f, is_available: e.target.checked }))} />
              <span className="text-sm font-medium text-gray-700">Available</span>
            </label>
          </div>
          <div className="flex items-end gap-2">
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Saving…' : editId ? 'Update Item' : 'Add Item'}
            </button>
            {editId && <button type="button" className="btn-secondary" onClick={reset}>Cancel</button>}
          </div>
        </form>
      </div>

      {/* ── Search + Table ── */}
      <div className="card">
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <h2 className="text-lg font-bold flex-1">Menu Items ({items.length})</h2>
          <input className="input sm:w-64" placeholder="Search items…"
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                {['ID','Name','Category','Price','Stock','Status','Actions'].map(h => (
                  <th key={h} className="table-th">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr><td colSpan={7} className="table-td text-center text-gray-400 py-8">No items found</td></tr>
              ) : items.map(item => (
                <tr key={item.item_id} className="hover:bg-orange-50 transition-colors">
                  <td className="table-td font-mono text-xs text-gray-400">{item.item_id}</td>
                  <td className="table-td font-medium">{item.item_name}</td>
                  <td className="table-td">
                    <span className="badge bg-orange-100 text-orange-700">{item.category_name}</span>
                  </td>
                  <td className="table-td font-semibold">{inr(item.price)}</td>
                  <td className="table-td">
                    <span className={`font-semibold ${item.stock_qty < LOW_STOCK ? 'text-red-600' : 'text-gray-700'}`}>
                      {item.stock_qty}
                    </span>
                  </td>
                  <td className="table-td">
                    {item.is_available
                      ? <span className="badge bg-green-100 text-green-700">Available</span>
                      : <span className="badge bg-gray-100 text-gray-500">Unavailable</span>}
                  </td>
                  <td className="table-td">
                    <div className="flex gap-2">
                      <button onClick={() => toggleAvailable(item)}
                        className="text-xs btn bg-amber-100 text-amber-800 hover:bg-amber-200 py-1 whitespace-nowrap">
                        {item.is_available ? 'Sold out' : 'Back on'}</button>
                      <button onClick={() => handleEdit(item)}
                        className="text-xs btn bg-blue-100 text-blue-700 hover:bg-blue-200 py-1">Edit</button>
                      <button onClick={() => handleDelete(item.item_id)}
                        className="text-xs btn bg-red-100 text-red-700 hover:bg-red-200 py-1">Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
