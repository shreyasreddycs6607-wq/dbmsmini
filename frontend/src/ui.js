// ui.js — shared display constants and formatters.
export const STATUS_COLOR = {
  Pending:   'bg-yellow-100 text-yellow-800',
  Preparing: 'bg-blue-100 text-blue-800',
  Ready:     'bg-emerald-100 text-emerald-800',
  Completed: 'bg-green-100 text-green-800',
  Cancelled: 'bg-gray-100 text-gray-500',
};
export const PAY_COLOR  = { Paid: 'bg-green-100 text-green-700', Pending: 'bg-red-100 text-red-700' };
export const ROLE_COLOR = {
  Student: 'bg-blue-100 text-blue-700',
  Faculty: 'bg-purple-100 text-purple-700',
  Staff:   'bg-teal-100 text-teal-700',
};

export const inr      = n => `₹${Number(n).toFixed(2)}`;
export const fmtDate  = d => new Date(d).toLocaleString('en-IN');
