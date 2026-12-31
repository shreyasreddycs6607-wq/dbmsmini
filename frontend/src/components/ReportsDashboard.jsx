// ReportsDashboard.jsx
// Executes live SQL queries and displays both the raw SQL and results.
// Each report maps directly to a named query from queries.sql.
import { useState } from 'react';
import { api } from '../api.js';

const REPORTS = [
  {
    id:    'popular-items',
    label: 'Most Popular Items',
    icon:  '🔥',
    desc:  'Top 10 menu items by total quantity ordered (Q4)',
  },
  {
    id:    'daily-revenue',
    label: 'Daily Revenue',
    icon:  '📅',
    desc:  'Date-wise revenue from the Daily_Sales_Summary view (Q9)',
  },
  {
    id:    'high-value-orders',
    label: 'High-Value Orders',
    icon:  '💎',
    desc:  'Orders above average order value — nested subquery (Q7)',
  },
  {
    id:    'unsold-items',
    label: 'Unsold Items',
    icon:  '📦',
    desc:  'Menu items that have never been ordered — LEFT JOIN anti-join (Q8)',
  },
  {
    id:    'category-breakdown',
    label: 'Category Breakdown',
    icon:  '🗂️',
    desc:  'Revenue and orders per food category (Q5)',
  },
  {
    id:    'high-spenders',
    label: 'High Spenders',
    icon:  '💸',
    desc:  'Customers who have spent more than ₹200 total (Q6)',
  },
  {
    id:    'payment-breakdown',
    label: 'Payment Methods',
    icon:  '💳',
    desc:  'Transaction count and total by payment method (Q10)',
  },
  {
    id:    'status-overview',
    label: 'Order Pipeline',
    icon:  '📊',
    desc:  'Count of orders per status (Q14)',
  },
  {
    id:    'low-stock',
    label: 'Low Stock Alert',
    icon:  '⚠️',
    desc:  'Available items with stock below 30 units (Q13)',
  },
  {
    id:    'category-price-stats',
    label: 'Category Price Stats',
    icon:  '📐',
    desc:  'Min / Max / Avg price per category with HAVING (Q15)',
  },
  {
    id:    'revenue-trend',
    label: 'Revenue Trend',
    icon:  '📈',
    desc:  'Running total and day-on-day change with window functions (Q16)',
  },
  {
    id:    'peak-hours',
    label: 'Peak Hours',
    icon:  '⏰',
    desc:  'Orders per hour ranked with RANK() OVER (Q17)',
  },
];

// Quote every cell; a leading = + - @ would run as a formula in Excel, so text cells get a '.
function downloadCsv(name, rows) {
  const cell = v => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s) && isNaN(s)) s = `'${s}`;
    return `"${s.replaceAll('"', '""')}"`;
  };
  const cols = Object.keys(rows[0]);
  const csv  = [cols, ...rows.map(r => cols.map(c => r[c]))].map(r => r.map(cell).join(',')).join('\r\n');
  const url  = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
  Object.assign(document.createElement('a'), { href: url, download: `${name}.csv` }).click();
  URL.revokeObjectURL(url);
}

function ResultTable({ data }) {
  if (!data || data.length === 0) {
    return <p className="text-sm text-gray-400 py-4 text-center">No results.</p>;
  }
  const cols = Object.keys(data[0]);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr>{cols.map(c => <th key={c} className="table-th">{c}</th>)}</tr>
        </thead>
        <tbody>
          {data.map((row, i) => (
            <tr key={i} className="hover:bg-orange-50">
              {cols.map(c => (
                <td key={c} className="table-td">
                  {row[c] === null || row[c] === undefined
                    ? <span className="text-gray-300 italic">NULL</span>
                    : String(row[c])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-gray-400 mt-2 text-right">{data.length} row(s) returned</p>
    </div>
  );
}

export default function ReportsDashboard() {
  const [results,  setResults]  = useState({});   // { [reportId]: { sql, results, loading, error } }
  const [showSql,  setShowSql]  = useState({});   // { [reportId]: bool }

  const runReport = async id => {
    setResults(prev => ({ ...prev, [id]: { loading: true, sql: '', results: [], error: null } }));
    try {
      const data = await api(`/reports/${id}`);
      setResults(prev => ({ ...prev, [id]: { loading: false, sql: data.sql, results: data.results, error: null } }));
    } catch (err) {
      setResults(prev => ({ ...prev, [id]: { loading: false, sql: '', results: [], error: err.message } }));
    }
  };

  const toggleSql = id => setShowSql(prev => ({ ...prev, [id]: !prev[id] }));

  return (
    <div className="space-y-6">
      <div className="card bg-orange-50 border-orange-200">
        <h2 className="text-lg font-bold text-orange-800">📋 DBMS Reports Dashboard</h2>
        <p className="text-sm text-orange-700 mt-1">
          Click <strong>Run Query</strong> to execute live SQL against the database.
          Toggle <strong>Show SQL</strong> to reveal the exact query executed — useful during your viva.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {REPORTS.map(report => {
          const state = results[report.id];
          return (
            <div key={report.id} className="card">
              {/* Report header */}
              <div className="flex items-start gap-3 mb-3">
                <span className="text-2xl">{report.icon}</span>
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-base">{report.label}</h3>
                  <p className="text-xs text-gray-500 mt-0.5">{report.desc}</p>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex gap-2 mb-3">
                <button
                  onClick={() => runReport(report.id)}
                  disabled={state?.loading}
                  className="btn-primary text-sm py-1.5">
                  {state?.loading ? '⏳ Running…' : '▶ Run Query'}
                </button>
                {state?.sql && (
                  <button onClick={() => toggleSql(report.id)}
                    className="btn-secondary text-sm py-1.5">
                    {showSql[report.id] ? 'Hide SQL' : 'Show SQL'}
                  </button>
                )}
                {state?.results?.length > 0 && (
                  <button onClick={() => downloadCsv(report.id, state.results)}
                    className="btn-secondary text-sm py-1.5">Download CSV</button>
                )}
              </div>

              {/* SQL block */}
              {showSql[report.id] && state?.sql && (
                <div className="mb-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">SQL Query</span>
                    <button
                      onClick={() => navigator.clipboard?.writeText(state.sql)}
                      className="text-xs text-gray-400 hover:text-gray-600">Copy</button>
                  </div>
                  <pre className="bg-gray-900 text-green-300 rounded-lg p-3 text-xs overflow-x-auto leading-relaxed whitespace-pre-wrap">
                    {state.sql}
                  </pre>
                </div>
              )}

              {/* Error */}
              {state?.error && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
                  ⚠️ {state.error}
                </div>
              )}

              {/* Results table */}
              {!state?.loading && state?.results && (
                <ResultTable data={state.results} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
