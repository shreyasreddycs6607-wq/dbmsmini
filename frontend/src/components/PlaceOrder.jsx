// PlaceOrder.jsx — POS terminal
// Demonstrates: MariaDB trigger error surfacing (insufficient stock SIGNAL)
import { useState, useEffect } from 'react';
import { api } from '../api.js';
import { useToast } from '../hooks.jsx';
import { inr } from '../ui.js';

export default function PlaceOrder() {
  const [customers,  setCustomers]  = useState([]);
  const [menuItems,  setMenuItems]  = useState([]);
  const [categories, setCategories] = useState([]);
  const [custId,     setCustId]     = useState('');
  const [cart,       setCart]       = useState([]);   // [{item_id, item_name, price, qty}]
  const [selItem,    setSelItem]    = useState('');
  const [selQty,     setSelQty]     = useState(1);
  const [filterCat,  setFilterCat]  = useState('');
  const [loading,    setLoading]    = useState(false);
  const [lastOrder,  setLastOrder]  = useState(null);
  const [toast, notify]             = useToast();

  const loadMenu = () => api('/menu').then(setMenuItems).catch(e => notify(e.message));

  useEffect(() => {
    api('/customers').then(setCustomers).catch(e => notify(e.message));
    api('/categories').then(setCategories).catch(e => notify(e.message));
    loadMenu();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredMenu = menuItems.filter(
    m => m.is_available && m.stock_qty > 0 && (!filterCat || String(m.category_id) === filterCat)
  );

  const addToCart = () => {
    const item = menuItems.find(m => String(m.item_id) === selItem);
    if (!item) return notify('Select an item first.');
    setCart(prev => prev.some(c => c.item_id === item.item_id)
      ? prev.map(c => c.item_id === item.item_id ? { ...c, qty: c.qty + selQty } : c)
      : [...prev, { item_id: item.item_id, item_name: item.item_name, price: item.price, qty: selQty }]);
    setSelItem('');
    setSelQty(1);
  };

  const removeFromCart = id => setCart(prev => prev.filter(c => c.item_id !== id));
  const updateQty = (id, qty) => {
    if (qty < 1) return;
    setCart(prev => prev.map(c => c.item_id === id ? { ...c, qty } : c));
  };

  const cartTotal = cart.reduce((sum, c) => sum + c.price * c.qty, 0);

  const placeOrder = async () => {
    setLoading(true);
    try {
      const data = await api('/orders', {
        method: 'POST',
        body: {
          customer_id: parseInt(custId),
          items: cart.map(c => ({ item_id: c.item_id, quantity: c.qty })),
        },
      });
      setLastOrder(data);
      setCart([]);
      setCustId('');
      notify(`Token #${data.token_number}: order placed. Total: ${inr(data.total_amount)}`, 'success');
      loadMenu();   // show updated stock
    } catch (err) {
      // Surfaces the exact MariaDB SIGNAL message, e.g. "Insufficient stock for this item"
      notify(err.message);
      loadMenu();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {toast}

      {lastOrder && (
        <div className="card border-green-200 bg-green-50">
          <p className="font-bold text-green-800">✅ Order Placed Successfully!</p>
          <p className="text-sm text-green-700 mt-1">
            Token: <strong>#{lastOrder.token_number}</strong> &nbsp;|&nbsp;
            Order ID: <strong>#{lastOrder.order_id}</strong> &nbsp;|&nbsp;
            Total: <strong>{inr(lastOrder.total_amount)}</strong>
          </p>
          <button className="btn-secondary mt-2 text-xs" onClick={() => setLastOrder(null)}>Dismiss</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* ── Left: Customer + Item selector ── */}
        <div className="lg:col-span-2 space-y-4">
          <div className="card">
            <h2 className="text-base font-bold mb-3">1. Select Customer</h2>
            <select className="input" value={custId} onChange={e => setCustId(e.target.value)}>
              <option value="">-- Choose customer --</option>
              {customers.map(c => (
                <option key={c.customer_id} value={c.customer_id}>{c.full_name} ({c.role})</option>
              ))}
            </select>
          </div>

          <div className="card">
            <h2 className="text-base font-bold mb-3">2. Add Items to Cart</h2>
            <div className="flex flex-wrap gap-2 mb-3">
              {[{ category_id: '', category_name: 'All' }, ...categories].map(c => (
                <button key={c.category_id}
                  onClick={() => setFilterCat(String(c.category_id))}
                  className={`text-xs btn ${filterCat === String(c.category_id) ? 'btn-primary' : 'btn-secondary'}`}>
                  {c.category_name}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-72 overflow-y-auto pr-1">
              {filteredMenu.map(item => (
                <button key={item.item_id}
                  onClick={() => setSelItem(String(item.item_id))}
                  className={`text-left p-3 rounded-lg border-2 transition-all text-sm
                    ${selItem === String(item.item_id)
                      ? 'border-orange-500 bg-orange-50'
                      : 'border-gray-200 hover:border-orange-300 bg-white'}`}>
                  <p className="font-semibold leading-tight">{item.item_name}</p>
                  <p className="text-orange-600 font-bold mt-1">{inr(item.price)}</p>
                  <p className="text-xs text-gray-400 mt-0.5">Stock: {item.stock_qty}</p>
                </button>
              ))}
            </div>
            <div className="flex gap-3 mt-4">
              <div className="flex-1">
                <label className="block text-xs font-medium text-gray-600 mb-1">Quantity</label>
                <input type="number" min="1" className="input" value={selQty}
                  onChange={e => setSelQty(parseInt(e.target.value) || 1)} />
              </div>
              <div className="flex items-end">
                <button className="btn-primary" onClick={addToCart} disabled={!selItem}>Add to Cart</button>
              </div>
            </div>
          </div>
        </div>

        {/* ── Right: Cart ── */}
        <div className="card flex flex-col">
          <h2 className="text-base font-bold mb-3">🛒 Cart</h2>
          {cart.length === 0 ? (
            <p className="text-gray-400 text-sm flex-1 flex items-center justify-center">Cart is empty</p>
          ) : (
            <div className="flex-1 space-y-2 overflow-y-auto max-h-80">
              {cart.map(item => (
                <div key={item.item_id} className="flex items-center gap-2 p-2 rounded-lg bg-gray-50">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{item.item_name}</p>
                    <p className="text-xs text-gray-500">{inr(item.price)} × {item.qty}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button aria-label="Decrease quantity" className="w-6 h-6 rounded bg-gray-200 text-sm font-bold hover:bg-gray-300"
                      onClick={() => updateQty(item.item_id, item.qty - 1)}>−</button>
                    <span className="w-6 text-center text-sm font-semibold">{item.qty}</span>
                    <button aria-label="Increase quantity" className="w-6 h-6 rounded bg-gray-200 text-sm font-bold hover:bg-gray-300"
                      onClick={() => updateQty(item.item_id, item.qty + 1)}>+</button>
                  </div>
                  <p className="text-sm font-bold text-orange-600 w-16 text-right">{inr(item.price * item.qty)}</p>
                  <button onClick={() => removeFromCart(item.item_id)} aria-label="Remove from cart"
                    className="text-red-400 hover:text-red-600 ml-1">✕</button>
                </div>
              ))}
            </div>
          )}
          <div className="border-t mt-4 pt-4">
            <div className="flex justify-between font-bold text-base mb-4">
              <span>Total</span>
              <span className="text-orange-600">{inr(cartTotal)}</span>
            </div>
            <button className="btn-primary w-full text-base py-3" onClick={placeOrder}
              disabled={loading || !cart.length || !custId}>
              {loading ? 'Placing Order…' : '✓ Place Order'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
