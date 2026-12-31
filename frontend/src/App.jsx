// App.jsx — Two-sided Campus Canteen Platform: Student Self-Order + Vendor KDS/POS
import { useState, useEffect } from 'react';
import { api, session } from './api.js';
import StudentPortal      from './components/StudentPortal.jsx';
import KitchenDisplay     from './components/KitchenDisplay.jsx';
import MenuManagement     from './components/MenuManagement.jsx';
import PlaceOrder         from './components/PlaceOrder.jsx';
import OrderTracking      from './components/OrderTracking.jsx';
import CustomerManagement from './components/CustomerManagement.jsx';
import ReportsDashboard   from './components/ReportsDashboard.jsx';

const VENDOR_TABS = [
  { id: 'kds',       label: 'Kitchen Board', icon: '👨‍🍳', component: KitchenDisplay },
  { id: 'menu',      label: 'Menu',          icon: '🍽️', component: MenuManagement },
  { id: 'order',     label: 'POS Order',     icon: '🛒', component: PlaceOrder },
  { id: 'tracking',  label: 'All Orders',    icon: '📋', component: OrderTracking },
  { id: 'customers', label: 'Customers',     icon: '👥', component: CustomerManagement },
  { id: 'reports',   label: 'Reports',       icon: '📊', component: ReportsDashboard },
];

export default function App() {
  const [mode, setMode] = useState('student'); // 'student' | 'vendor'
  const [showPinModal, setShowPinModal] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [activeTab, setActiveTab] = useState('kds');

  const ActiveVendorComponent = VENDOR_TABS.find(t => t.id === activeTab)?.component;

  // Session expired (or the server restarted): back to the student side, ask for the PIN again.
  useEffect(() => {
    const onSignedOut = () => {
      if (mode !== 'vendor') return;   // students never notice
      setMode('student');
      setPin('');
      setPinError('Your session ended. Enter the PIN again.');
      setShowPinModal(true);
    };
    window.addEventListener('staff-signed-out', onSignedOut);
    return () => window.removeEventListener('staff-signed-out', onSignedOut);
  }, [mode]);

  const signOut = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    session.clear();
    setMode('student');
  };

  const switchToVendor = () => {
    if (session.get()) {
      setMode('vendor');
    } else {
      setPin('');
      setPinError('');
      setShowPinModal(true);
    }
  };

  const handlePinSubmit = async e => {
    e.preventDefault();
    setPinError('');
    try {
      const { token } = await api('/auth/vendor', { method: 'POST', body: { pin } });
      session.set(token);
      setShowPinModal(false);
      setMode('vendor');
    } catch (err) {
      setPinError(err.message || 'Invalid PIN');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5]">
      {/* ── Header ── */}
      <header className="bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 text-white shadow-md">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center text-2xl shadow-inner">
              🍽️
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-extrabold tracking-tight leading-tight">CampusBite</h1>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white/20 text-white">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                  Live
                </span>
              </div>
              <p className="text-orange-50/90 text-xs mt-0.5">
                {mode === 'student'
                  ? 'Skip the queue · Live stock · Instant UPI & pickup token'
                  : 'Vendor & Kitchen Console · MariaDB-powered'}
              </p>
            </div>
          </div>

          {/* Mode Switcher */}
          <div className="flex bg-black/15 backdrop-blur-sm p-1 rounded-xl gap-1">
            <button
              onClick={() => setMode('student')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                mode === 'student' ? 'bg-white text-orange-600 shadow-sm' : 'text-white/90 hover:text-white'
              }`}
            >
              🎓 Student / QR
            </button>
            <button
              onClick={switchToVendor}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                mode === 'vendor' ? 'bg-white text-orange-600 shadow-sm' : 'text-white/90 hover:text-white'
              }`}
            >
              👨‍🍳 Vendor / Staff
            </button>
          </div>
        </div>
      </header>

      {/* ── Vendor Tab bar ── */}
      {mode === 'vendor' && (
        <nav className="bg-white border-b border-gray-200 shadow-sm sticky top-0 z-40">
          <div className="max-w-7xl mx-auto px-4 flex overflow-x-auto">
            {VENDOR_TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap
                  ${activeTab === tab.id
                    ? 'border-orange-500 text-orange-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            ))}
            <button onClick={signOut} className="ml-auto px-4 py-3 text-sm font-medium text-gray-500 hover:text-red-600 whitespace-nowrap">
              🔒 Lock
            </button>
          </div>
        </nav>
      )}

      {/* ── Content ── */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">
        {mode === 'student' ? <StudentPortal /> : (ActiveVendorComponent && <ActiveVendorComponent />)}
      </main>

      {/* ── Vendor PIN Modal ── */}
      {showPinModal && (
        <div role="dialog" aria-modal="true" aria-label="Staff sign-in"
          onKeyDown={e => e.key === 'Escape' && setShowPinModal(false)}
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <form onSubmit={handlePinSubmit} className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-gray-900">Vendor Access</h2>
            <p className="text-xs text-gray-500">Enter staff PIN to open Kitchen Board, Menu &amp; Reports.</p>
            <input
              type="password"
              autoFocus
              required
              placeholder="Enter PIN"
              aria-label="Staff PIN"
              autoComplete="off"
              value={pin}
              onChange={e => setPin(e.target.value)}
              className="input text-center text-lg tracking-widest"
            />
            {pinError && <p className="text-xs text-red-600 font-medium">{pinError}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowPinModal(false)}
                className="btn bg-gray-100 text-gray-700 flex-1"
              >
                Cancel
              </button>
              <button type="submit" className="btn bg-orange-600 text-white flex-1">
                Unlock
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── Footer ── */}
      <footer className="bg-gray-800 text-gray-400 text-xs text-center py-3">
        CampusBite · MariaDB triggers &amp; views power all business logic · 3NF schema
      </footer>
    </div>
  );
}
