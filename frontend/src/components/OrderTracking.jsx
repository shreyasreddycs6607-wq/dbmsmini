// OrderTracking.jsx — Live orders, status updates, item deletion, payment recording
import { useState, useEffect, useCallback } from 'react';
import { api } from '../api.js';
import { useToast } from '../hooks.jsx';
import { STATUS_COLOR, PAY_COLOR, inr, fmtDate } from '../ui.js';

const STATUSES = Object.keys(STATUS_COLOR);
const isOpen   = o => o.status !== 'Completed' && o.status !== 'Cancelled';
const canEditItems = o => o.status === 'Pending' || o.status === 'Preparing';

export default function OrderTracking() {
  const [orders,       setOrders]       = useState([]);
  const [expanded,     setExpanded]     = useState(null);
  const [orderDetail,  setOrderDetail]  = useState({});   // { [order_id]: detail }
  const [payMethod,    setPayMethod]    = useState({});   // { [order_id]: 'Cash' | 'UPI' | 'Card' }
  const [filterStatus, setFilterStatus] = useState('');
  const [busy,         setBusy]         = useState(false);
  const [toast, notify]               = useToast();

  const loadOrders = useCallback(
    () => api('/orders').then(setOrders).catch(e => notify(e.message)),
    [notify]
  );
  useEffect(() => { loadOrders(); }, [loadOrders]);

  // Always fetches fresh; callers drop the cache entry first if they want a spinner.
  const loadDetail = id =>
    api(`/orders/${id}`)
      .then(d => setOrderDetail(prev => ({ ...prev, [id]: d })))
      .catch(e => notify(e.message));

  const toggleExpand = id => {
    const opening = expanded !== id;
    setExpanded(opening ? id : null);
    if (opening && !orderDetail[id]) loadDetail(id);
  };

  // Run an API call, toast the outcome, refresh the list.
  const act = async (fn, okMsg) => {
    setBusy(true);
    try {
      await fn();
      notify(okMsg, 'success');
      await loadOrders();
    } catch (err) {
      notify(err.message);
    } finally {
      setBusy(false);
    }
  };

  const updateStatus = (id, status) => {
    const cancel = status === 'Cancelled';
    if (cancel && !window.confirm('Cancel this order? All its items go back to stock (DB trigger).')) return;
    return act(() => api(`/orders/${id}/status`, { method: 'PATCH', body: { status } }),
      cancel ? 'Order cancelled — stock restored via trigger.' : `Status → ${status}`);
  };

  const deleteItem = (orderId, orderItemId) => {
    if (!window.confirm('Remove this item? Stock will be restored by DB trigger.')) return;
    return act(async () => {
      await api(`/orders/${orderId}/items/${orderItemId}`, { method: 'DELETE' });
      await loadDetail(orderId);
    }, 'Item removed — stock restored via trigger.');
  };

  const recordPayment = (order) =>
    act(async () => {
      await api('/payments', {
        method: 'POST',
        body: { order_id: order.order_id, payment_method: payMethod[order.order_id] },
      });
      setOrderDetail(prev => { const n = { ...prev }; delete n[order.order_id]; return n; });
    }, 'Payment recorded!');

  const displayed = filterStatus ? orders.filter(o => o.status === filterStatus) : orders;

  return (
    <div className="space-y-5">
      {toast}

      {/* Filter bar */}
      <div className="flex flex-wrap gap-2 items-center">
        <span className="text-sm font-medium text-gray-600 mr-1">Filter:</span>
        {['', ...STATUSES].map(s => (
          <button key={s || 'all'} onClick={() => setFilterStatus(s)}
            className={`text-xs btn ${filterStatus === s ? 'btn-primary' : 'btn-secondary'}`}>{s || 'All'}</button>
        ))}
        <button onClick={loadOrders} className="ml-auto btn-secondary text-xs">↻ Refresh</button>
      </div>

      {displayed.length === 0 && (
        <div className="card text-center text-gray-400 py-10">No orders found.</div>
      )}

      {displayed.map(order => {
        const detail = orderDetail[order.order_id];
        const open   = expanded === order.order_id;
        const method = payMethod[order.order_id] || '';

        return (
          <div key={order.order_id} className="card">
            {/* Header row */}
            <div className="flex flex-wrap gap-3 items-center">
              <button onClick={() => toggleExpand(order.order_id)}
                className="font-mono text-sm font-bold text-gray-500 hover:text-orange-600 w-16 text-left">
                #{order.order_id}
              </button>
              <div className="flex-1">
                <p className="font-semibold text-sm">{order.full_name}</p>
                <p className="text-xs text-gray-400">Token {order.token_number} · {order.role} · {fmtDate(order.order_date)}</p>
              </div>
              <span className="font-bold text-orange-600">{inr(order.total_amount)}</span>
              <span className={`badge ${STATUS_COLOR[order.status]}`}>{order.status}</span>
              {order.payment_status
                ? <span className={`badge ${PAY_COLOR[order.payment_status]}`}>{order.payment_status}</span>
                : <span className="badge bg-red-100 text-red-700">Unpaid</span>}
              <button onClick={() => toggleExpand(order.order_id)} aria-label={open ? 'Collapse' : 'Expand'}
                className="text-gray-400 hover:text-orange-500 text-lg leading-none ml-1">
                {open ? '▲' : '▼'}
              </button>
            </div>

            {open && (
              <div className="mt-4 border-t pt-4 space-y-4">
                {/* Items table */}
                {detail ? (
                  <table className="w-full text-sm">
                    <thead>
                      <tr>{['Item','Qty','Unit Price','Subtotal',''].map(h => <th key={h} className="table-th">{h}</th>)}</tr>
                    </thead>
                    <tbody>
                      {detail.items.map(item => (
                        <tr key={item.order_item_id} className="hover:bg-gray-50">
                          <td className="table-td">{item.item_name}</td>
                          <td className="table-td">{item.quantity}</td>
                          <td className="table-td">{inr(item.unit_price)}</td>
                          <td className="table-td font-semibold">{inr(item.subtotal)}</td>
                          <td className="table-td">
                            {canEditItems(order) && detail.items.length > 1 && (
                              <button disabled={busy} onClick={() => deleteItem(order.order_id, item.order_item_id)}
                                className="text-xs text-red-500 hover:text-red-700 font-medium">Remove</button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-sm text-gray-400 text-center py-4">Loading items…</p>
                )}

                {/* Status buttons */}
                {isOpen(order) && (
                  <div className="flex flex-wrap gap-2">
                    <span className="text-xs font-medium text-gray-500 self-center">Change status:</span>
                    {['Pending', 'Preparing', 'Ready'].filter(s => s !== order.status).map(s => (
                      <button key={s} disabled={busy} onClick={() => updateStatus(order.order_id, s)}
                        className="text-xs btn-secondary">{s}</button>
                    ))}
                    <button disabled={busy} onClick={() => updateStatus(order.order_id, 'Cancelled')}
                      className="text-xs btn-danger">Cancel Order</button>
                  </div>
                )}

                {/* Payment — only if unpaid; the server completes the order and fixes the amount */}
                {!order.payment_status && order.status !== 'Cancelled' && (
                  <div className="flex flex-wrap gap-3 items-end bg-orange-50 rounded-lg p-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Payment Method</label>
                      <select className="input w-36" value={method}
                        onChange={e => setPayMethod(prev => ({ ...prev, [order.order_id]: e.target.value }))}>
                        <option value="">Select…</option>
                        {['Cash', 'UPI', 'Card'].map(m => <option key={m}>{m}</option>)}
                      </select>
                    </div>
                    <p className="text-sm pb-2">Amount due: <strong>{inr(order.total_amount)}</strong></p>
                    <button className="btn-success text-sm" disabled={busy || !method}
                      onClick={() => recordPayment(order)}>
                      Record Payment
                    </button>
                  </div>
                )}

                {order.payment_status === 'Paid' && (
                  <p className="text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2">
                    ✅ Paid via <strong>{order.payment_method}</strong> on {fmtDate(order.paid_at)}
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
