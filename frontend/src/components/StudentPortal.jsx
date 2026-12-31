// StudentPortal.jsx — Self-service mobile/QR ordering + Live Token Pickup Board
import { useState, useEffect, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '../api.js';
import { useToast } from '../hooks.jsx';
import { inr } from '../ui.js';

// Remembered on this phone, so a refresh doesn't lose the student or their token.
const load = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const save = (key, v) => v ? localStorage.setItem(key, JSON.stringify(v)) : localStorage.removeItem(key);

export default function StudentPortal() {
  const [view, setView] = useState('order'); // 'order' | 'tokens'
  const [menu, setMenu] = useState([]);
  const [categories, setCategories] = useState([]);
  const [liveOrders, setLiveOrders] = useState([]);

  const [selectedCat, setSelectedCat] = useState('All');
  const [search, setSearch] = useState('');
  const [me, setMe] = useState(() => load('student'));   // { full_name, phone }
  const [phone, setPhone] = useState('');
  const [newName, setNewName] = useState(null);          // null = not registering
  const [config, setConfig] = useState({});              // { upi_id, upi_name }

  const [cart, setCart] = useState({}); // { item_id: qty }
  const [placing, setPlacing] = useState(false);
  const [myOrder, setMyOrder] = useState(() => load('myOrder'));   // { order_id, token_number }
  const [receipt, setReceipt] = useState(null); // { order_id, token_number, total_amount, items }
  const [toast, notify] = useToast();

  const loadMenu = useCallback(
    () => api('/menu').then(setMenu).catch(e => notify(e.message)),
    [notify]
  );

  const loadLive = useCallback(async () => {
    try {
      const rows = await api('/orders/live');
      setLiveOrders(rows.filter(o => o.is_today !== 0));   // staff also receive older open orders
    } catch {
      // silent background refresh
    }
  }, []);

  useEffect(() => {
    loadMenu();
    loadLive();
    api('/categories').then(setCategories).catch(() => {});
    api('/config').then(setConfig).catch(() => {});
    const id = setInterval(loadLive, 5000);
    return () => clearInterval(id);
  }, [loadMenu, loadLive]);

  useEffect(() => save('student', me), [me]);
  useEffect(() => save('myOrder', myOrder), [myOrder]);

  const addQty = (item, delta) => {
    setCart(prev => {
      const next = (prev[item.item_id] || 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[item.item_id];
        return copy;
      }
      if (next > item.stock_qty) {
        notify(`Only ${item.stock_qty} ${item.item_name} left in stock`);
        return prev;
      }
      return { ...prev, [item.item_id]: next };
    });
  };

  // One phone field: known number signs in, unknown number asks for a name.
  const identify = async e => {
    e.preventDefault();
    const body = { phone: phone.trim() };
    try {
      const { full_name } = newName === null
        ? await api('/customers/lookup', { method: 'POST', body })
        : await api('/customers/register', { method: 'POST', body: { ...body, full_name: newName } });
      setMe({ full_name, phone: body.phone });
      setPhone('');
      setNewName(null);
    } catch (err) {
      if (newName === null && err.message.startsWith('No account')) setNewName('');
      else notify(err.message);
    }
  };

  const placeOrder = async () => {
    if (!me) return notify('Enter your phone number first');
    const items = Object.entries(cart).map(([item_id, quantity]) => ({
      item_id: Number(item_id),
      quantity,
    }));
    if (!items.length) return notify('Your tray is empty');

    setPlacing(true);
    try {
      const res = await api('/orders', {
        method: 'POST',
        body: { phone: me.phone, items },
      });
      setCart({});
      setMyOrder({ order_id: res.order_id, token_number: res.token_number });
      setReceipt({
        order_id: res.order_id,
        token_number: res.token_number,
        total_amount: res.total_amount,
        items: cartItems,
      });
      notify(`Order placed! Your Token is #${res.token_number}`, 'success');
      await Promise.all([loadMenu(), loadLive()]);
    } catch (err) {
      notify(err.message);
      loadMenu();   // someone may have just bought the last one
    } finally {
      setPlacing(false);
    }
  };

  const filteredMenu = menu.filter(m => {
    const matchCat = selectedCat === 'All' || m.category_name === selectedCat;
    const matchSearch = m.item_name.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const cartItems = Object.entries(cart)
    .map(([id, qty]) => {
      const item = menu.find(m => m.item_id === Number(id));
      return item ? { ...item, qty } : null;
    })
    .filter(Boolean);
  const cartTotal = cartItems.reduce((s, i) => s + Number(i.price) * i.qty, 0);

  const myStatus = liveOrders.find(o => o.order_id === myOrder?.order_id)?.status;

  const readyTokens = liveOrders.filter(o => o.status === 'Ready');
  const preparingTokens = liveOrders.filter(o => o.status === 'Preparing');
  const pendingTokens = liveOrders.filter(o => o.status === 'Pending');

  return (
    <div className="space-y-5">
      {toast}

      {myStatus === 'Ready' && (
        <div role="status" className="rounded-xl bg-emerald-600 text-white px-4 py-3 font-bold text-center">
          Token #{myOrder.token_number} is ready. Please collect your order!
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-xl border border-gray-200 shadow-sm">
        <div className="flex gap-2">
          <button
            onClick={() => setView('order')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
              view === 'order' ? 'bg-orange-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            🍔 Order Food
          </button>
          <button
            onClick={() => setView('tokens')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition flex items-center gap-2 ${
              view === 'tokens' ? 'bg-orange-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            🎫 Live Token Board
            {readyTokens.length > 0 && (
              <span className="px-2 py-0.5 text-xs rounded-full bg-emerald-500 text-white">
                {readyTokens.length} Ready
              </span>
            )}
          </button>
        </div>

        {myStatus && (
          <div className="text-sm font-semibold text-orange-700 bg-orange-50 border border-orange-200 px-3 py-1.5 rounded-lg">
            Your Token: <span className="text-lg font-bold">#{myOrder.token_number}</span> · {myStatus}
          </div>
        )}
      </div>

      {view === 'order' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Menu */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex flex-wrap gap-2 items-center">
              <input
                type="text"
                aria-label="Search menu"
                placeholder="Search dosa, chai, samosa..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="input flex-1 min-w-[200px]"
              />
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                <button
                  onClick={() => setSelectedCat('All')}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${
                    selectedCat === 'All' ? 'bg-orange-600 text-white' : 'bg-gray-200 text-gray-700'
                  }`}
                >
                  All
                </button>
                {categories.map(c => (
                  <button
                    key={c.category_id}
                    onClick={() => setSelectedCat(c.category_name)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${
                      selectedCat === c.category_name ? 'bg-orange-600 text-white' : 'bg-gray-200 text-gray-700'
                    }`}
                  >
                    {c.category_name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredMenu.length === 0 && <p className="text-sm text-gray-500 py-6">Nothing matches that search.</p>}
              {filteredMenu.map(item => {
                const soldOut = !item.is_available || item.stock_qty <= 0;
                const qty = cart[item.item_id] || 0;
                return (
                  <div
                    key={item.item_id}
                    className={`card p-4 flex justify-between items-center gap-3 ${
                      soldOut ? 'opacity-60 bg-gray-50' : ''
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-gray-900">{item.item_name}</div>
                      <div className="text-xs text-gray-500">{item.category_name}</div>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="font-bold text-orange-600">{inr(item.price)}</span>
                        {soldOut ? (
                          <span className="badge bg-red-100 text-red-700">Sold Out</span>
                        ) : (
                          <span className="text-xs text-gray-500">{item.stock_qty} left</span>
                        )}
                      </div>
                    </div>

                    {!soldOut && (
                      qty === 0 ? (
                        <button
                          onClick={() => addQty(item, 1)}
                          className="btn bg-orange-600 hover:bg-orange-700 text-white px-3 py-1.5 text-sm"
                        >
                          + Add
                        </button>
                      ) : (
                        <div className="flex items-center gap-2 bg-orange-50 border border-orange-200 rounded-lg px-2 py-1">
                          <button
                            aria-label={`One less ${item.item_name}`}
                            onClick={() => addQty(item, -1)}
                            className="w-9 h-9 rounded bg-white text-orange-700 font-bold shadow-sm"
                          >
                            -
                          </button>
                          <span className="font-semibold text-sm w-4 text-center">{qty}</span>
                          <button
                            aria-label={`One more ${item.item_name}`}
                            onClick={() => addQty(item, 1)}
                            className="w-9 h-9 rounded bg-orange-600 text-white font-bold shadow-sm"
                          >
                            +
                          </button>
                        </div>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Tray & Checkout */}
          <div className="card p-4 h-fit sticky top-20 space-y-4">
            <h2 className="text-lg font-bold text-gray-900">Your Tray</h2>

            {/* Who is ordering */}
            {me ? (
              <div className="flex justify-between items-center text-sm bg-orange-50 border border-orange-200 rounded-lg px-3 py-2">
                <span>Ordering as <strong>{me.full_name}</strong></span>
                <button type="button" onClick={() => setMe(null)} className="text-xs text-orange-700 font-semibold hover:underline">
                  Not you?
                </button>
              </div>
            ) : (
              <form onSubmit={identify} className="space-y-2">
                <label htmlFor="phone" className="text-xs font-semibold text-gray-600 uppercase">Your phone number</label>
                <input
                  id="phone"
                  required
                  type="tel"
                  pattern="\+?[0-9]{7,14}"
                  title="7 to 14 digits, no spaces"
                  autoComplete="tel"
                  placeholder="10-digit mobile number"
                  value={phone}
                  onChange={e => { setPhone(e.target.value); setNewName(null); }}
                  className="input text-sm"
                />
                {newName !== null && (
                  <>
                    <p className="text-xs text-gray-600">First time here? Add your name to register.</p>
                    <input
                      required
                      autoFocus
                      autoComplete="name"
                      aria-label="Full name"
                      placeholder="Full name"
                      value={newName}
                      onChange={e => setNewName(e.target.value)}
                      className="input text-sm"
                    />
                  </>
                )}
                <button type="submit" className="btn-secondary w-full text-sm">
                  {newName === null ? 'Continue' : 'Register & continue'}
                </button>
              </form>
            )}

            {/* Cart items */}
            {cartItems.length === 0 ? (
              <p className="text-sm text-gray-400 py-4 text-center">Add items from the menu to start.</p>
            ) : (
              <div className="divide-y divide-gray-100 max-h-60 overflow-y-auto">
                {cartItems.map(i => (
                  <div key={i.item_id} className="py-2 flex justify-between text-sm">
                    <span>
                      {i.item_name} <span className="text-gray-400">× {i.qty}</span>
                    </span>
                    <span className="font-medium">{inr(Number(i.price) * i.qty)}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t pt-3 flex justify-between items-center font-bold text-lg">
              <span>Total</span>
              <span className="text-orange-600">{inr(cartTotal)}</span>
            </div>

            <button
              disabled={placing || cartItems.length === 0}
              onClick={placeOrder}
              className="btn bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white w-full py-2.5 font-semibold"
            >
              {placing ? 'Placing Order...' : 'Place Order & Get Token'}
            </button>
            <p className="text-xs text-gray-400 text-center">Pay at counter (Cash/UPI) when your token is ready.</p>
          </div>
        </div>
      ) : (
        /* Live Token Board */
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-gray-900">Live Pickup Board (Auto-refreshes)</h2>
            <button onClick={loadLive} className="btn bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm">
              ↻ Refresh
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Ready */}
            <div className="card p-4 border-t-4 border-emerald-500">
              <h3 className="font-bold text-emerald-700 mb-3 flex items-center justify-between">
                <span>✅ Ready for Pickup</span>
                <span className="badge bg-emerald-100 text-emerald-800">{readyTokens.length}</span>
              </h3>
              <div className="space-y-2">
                {readyTokens.length === 0 && <p className="text-xs text-gray-400">No orders ready yet.</p>}
                {readyTokens.map(o => (
                  <div
                    key={o.order_id}
                    className={`p-3 rounded-lg border ${
                      o.order_id === myOrder?.order_id ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-300' : 'bg-gray-50 border-gray-200'
                    }`}
                  >
                    <div className="flex justify-between items-center">
                      <span className="text-xl font-extrabold text-emerald-700">#{o.token_number}</span>
                      <span className="text-xs font-medium text-gray-600">{o.full_name}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Preparing */}
            <div className="card p-4 border-t-4 border-blue-500">
              <h3 className="font-bold text-blue-700 mb-3 flex items-center justify-between">
                <span>🍳 Preparing</span>
                <span className="badge bg-blue-100 text-blue-800">{preparingTokens.length}</span>
              </h3>
              <div className="space-y-2">
                {preparingTokens.length === 0 && <p className="text-xs text-gray-400">Kitchen is idle.</p>}
                {preparingTokens.map(o => (
                  <div
                    key={o.order_id}
                    className={`p-3 rounded-lg border ${
                      o.order_id === myOrder?.order_id ? 'bg-blue-50 border-blue-400 ring-2 ring-blue-300' : 'bg-gray-50 border-gray-200'
                    }`}
                  >
                    <div className="flex justify-between items-center">
                      <span className="text-lg font-bold text-blue-700">#{o.token_number}</span>
                      <span className="text-xs font-medium text-gray-600">{o.full_name}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Pending */}
            <div className="card p-4 border-t-4 border-yellow-500">
              <h3 className="font-bold text-yellow-700 mb-3 flex items-center justify-between">
                <span>⏳ In Queue</span>
                <span className="badge bg-yellow-100 text-yellow-800">{pendingTokens.length}</span>
              </h3>
              <div className="space-y-2">
                {pendingTokens.length === 0 && <p className="text-xs text-gray-400">Queue is empty.</p>}
                {pendingTokens.map(o => (
                  <div
                    key={o.order_id}
                    className={`p-3 rounded-lg border ${
                      o.order_id === myOrder?.order_id ? 'bg-yellow-50 border-yellow-400 ring-2 ring-yellow-300' : 'bg-gray-50 border-gray-200'
                    }`}
                  >
                    <div className="flex justify-between items-center">
                      <span className="text-lg font-bold text-yellow-700">#{o.token_number}</span>
                      <span className="text-xs font-medium text-gray-600">{o.full_name}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Digital Receipt + Dynamic UPI QR Modal */}
      {receipt && (() => {
        const upiUrl = config.upi_id && `upi://pay?pa=${encodeURIComponent(config.upi_id)}&pn=${encodeURIComponent(config.upi_name)}&am=${Number(receipt.total_amount).toFixed(2)}&tn=Token-${receipt.token_number}&cu=INR`;
        return (
          <div role="dialog" aria-modal="true" aria-label="Order receipt" className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
              <div className="text-center space-y-1">
                <span className="badge bg-emerald-100 text-emerald-800">Order Confirmed</span>
                <h2 className="text-2xl font-extrabold text-gray-900">Token #{receipt.token_number}</h2>
                <p className="text-xs text-gray-500">Order #{receipt.order_id} · Show this receipt at pickup</p>
              </div>

              {/* Itemized Receipt */}
              <div className="bg-gray-50 rounded-xl p-3 text-sm space-y-1.5 border border-gray-200 max-h-40 overflow-y-auto">
                {receipt.items.map(i => (
                  <div key={i.item_id} className="flex justify-between">
                    <span>{i.item_name} × {i.qty}</span>
                    <span className="font-medium">{inr(Number(i.price) * i.qty)}</span>
                  </div>
                ))}
                <div className="border-t pt-1.5 flex justify-between font-bold text-base text-gray-900">
                  <span>Total Payable</span>
                  <span className="text-orange-600">{inr(receipt.total_amount)}</span>
                </div>
              </div>

              {/* Dynamic UPI QR, only when the canteen has set its real UPI ID */}
              {upiUrl ? (
              <div className="flex flex-col items-center bg-orange-50 border border-orange-200 rounded-xl p-4 space-y-2">
                <QRCodeSVG value={upiUrl} size={160} bgColor="#ffffff" fgColor="#111827" />
                <p className="text-xs text-gray-600 text-center">
                  Scan with <strong>GPay / PhonePe / Paytm</strong> to pay {inr(receipt.total_amount)}
                </p>
                <a
                  href={upiUrl}
                  className="btn bg-orange-600 hover:bg-orange-700 text-white text-xs px-4 py-1.5"
                >
                  Open UPI App
                </a>
              </div>
              ) : (
                <p className="text-sm text-center text-gray-600 bg-orange-50 border border-orange-200 rounded-xl p-4">
                  Pay {inr(receipt.total_amount)} at the counter when you collect your order.
                </p>
              )}

              <button
                onClick={() => {
                  setReceipt(null);
                  setView('tokens');
                }}
                className="btn bg-gray-900 hover:bg-gray-800 text-white w-full py-2.5 font-semibold"
              >
                Track Live Token Board →
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
