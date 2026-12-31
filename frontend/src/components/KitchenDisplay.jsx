// KitchenDisplay.jsx — Vendor Kitchen Display System (KDS) with 1-tap status & payment
import { useState, useEffect, useCallback } from 'react';
import { api } from '../api.js';
import { useToast } from '../hooks.jsx';
import { inr, fmtDate } from '../ui.js';

export default function KitchenDisplay() {
  const [orders, setOrders] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [toast, notify] = useToast();

  const load = useCallback(async () => {
    try {
      const rows = await api('/orders/live');
      setOrders(rows);
    } catch (e) {
      notify(e.message);
    }
  }, [notify]);

  useEffect(() => {
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [load]);

  const setStatus = async (orderId, status) => {
    if (status === 'Cancelled' && !window.confirm('Cancel this order? Its items go back to stock.')) return;
    setBusyId(orderId);
    try {
      await api(`/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status },
      });
      notify(`Order updated to ${status}`, 'success');
      await load();
    } catch (e) {
      notify(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const completeWithPayment = async (order, method) => {
    setBusyId(order.order_id);
    try {
      await api('/payments', {
        method: 'POST',
        body: {
          order_id: order.order_id,
          payment_method: method,
          amount_paid: Number(order.total_amount),
        },
      });
      notify(`Token #${order.token_number} paid (${method}) & completed!`, 'success');
      await load();
    } catch (e) {
      notify(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const pending = orders.filter(o => o.status === 'Pending');
  const preparing = orders.filter(o => o.status === 'Preparing');
  const ready = orders.filter(o => o.status === 'Ready');

  const renderCard = (o, actions) => (
    <div key={o.order_id} className="card p-4 space-y-3 border border-gray-200">
      <div className="flex justify-between items-start">
        <div>
          <span className="text-xl font-extrabold text-gray-900">#{o.token_number}</span>
          <span className="ml-2 text-sm font-medium text-gray-600">{o.full_name}</span>
          {!o.is_today && <p className="text-xs font-semibold text-red-600">Old order: {fmtDate(o.order_date)}</p>}
        </div>
        <span className="font-bold text-orange-600">{inr(o.total_amount)}</span>
      </div>

      <ul className="text-sm text-gray-700 space-y-1 bg-gray-50 p-2.5 rounded-lg">
        {o.items.map(it => (
          <li key={it.item_id} className="flex justify-between">
            <span>{it.item_name}</span>
            <span className="font-semibold">× {it.quantity}</span>
          </li>
        ))}
      </ul>

      <div className="flex gap-2 pt-1">{actions}</div>
    </div>
  );

  return (
    <div className="space-y-4">
      {toast}

      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Kitchen Display System (Live)</h2>
          <p className="text-xs text-gray-500">Auto-refreshes every 5 seconds · 1-tap order progression</p>
        </div>
        <button onClick={load} className="btn bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm">
          ↻ Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Incoming */}
        <div className="space-y-3">
          <div className="flex items-center justify-between bg-yellow-50 border border-yellow-200 px-3 py-2 rounded-lg">
            <span className="font-bold text-yellow-800">⏳ Incoming</span>
            <span className="badge bg-yellow-200 text-yellow-900">{pending.length}</span>
          </div>
          {pending.length === 0 && <p className="text-sm text-gray-400 text-center py-6">No incoming orders</p>}
          {pending.map(o =>
            renderCard(
              o,
              <>
                <button
                  disabled={busyId === o.order_id}
                  onClick={() => setStatus(o.order_id, 'Preparing')}
                  className="btn bg-blue-600 hover:bg-blue-700 text-white flex-1 text-sm py-1.5"
                >
                  Start Preparing
                </button>
                <button
                  disabled={busyId === o.order_id}
                  onClick={() => setStatus(o.order_id, 'Cancelled')}
                  className="btn bg-gray-200 hover:bg-red-100 hover:text-red-700 text-gray-700 text-sm py-1.5"
                >
                  Cancel
                </button>
              </>
            )
          )}
        </div>

        {/* Preparing */}
        <div className="space-y-3">
          <div className="flex items-center justify-between bg-blue-50 border border-blue-200 px-3 py-2 rounded-lg">
            <span className="font-bold text-blue-800">🍳 Preparing</span>
            <span className="badge bg-blue-200 text-blue-900">{preparing.length}</span>
          </div>
          {preparing.length === 0 && <p className="text-sm text-gray-400 text-center py-6">Nothing cooking</p>}
          {preparing.map(o =>
            renderCard(
              o,
              <button
                disabled={busyId === o.order_id}
                onClick={() => setStatus(o.order_id, 'Ready')}
                className="btn bg-emerald-600 hover:bg-emerald-700 text-white w-full text-sm py-1.5"
              >
                Mark Ready for Pickup
              </button>
            )
          )}
        </div>

        {/* Ready */}
        <div className="space-y-3">
          <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
            <span className="font-bold text-emerald-800">✅ Ready for Pickup</span>
            <span className="badge bg-emerald-200 text-emerald-900">{ready.length}</span>
          </div>
          {ready.length === 0 && <p className="text-sm text-gray-400 text-center py-6">No orders waiting</p>}
          {ready.map(o =>
            renderCard(
              o,
              <>
                <button
                  disabled={busyId === o.order_id}
                  onClick={() => completeWithPayment(o, 'UPI')}
                  className="btn bg-green-600 hover:bg-green-700 text-white flex-1 text-sm py-1.5"
                >
                  UPI Paid
                </button>
                <button
                  disabled={busyId === o.order_id}
                  onClick={() => completeWithPayment(o, 'Cash')}
                  className="btn bg-orange-600 hover:bg-orange-700 text-white flex-1 text-sm py-1.5"
                >
                  Cash Paid
                </button>
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
}
