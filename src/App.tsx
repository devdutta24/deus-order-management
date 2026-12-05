import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  PackageCheck,
  RotateCcw,
  Search,
  Shield,
  Truck,
  UserCog
} from 'lucide-react';
import type { EditOrderDetailsInput, NewOrderInput, Order, PaymentMode, Role } from './types';
import { useDeusStore, selectActiveOrders } from './store';
import { sandboxUsers } from './seed';
import type { Screen } from './store';
import { isFirebaseEmulatorMode } from './firebase';
import { addDays, dateLabel, formatMoney, isoDate, paymentModes, toPaise } from './utils';

function dataStoreLabel() {
  return isFirebaseEmulatorMode() ? 'emulator DB' : 'production Firebase';
}

const blankOrder: NewOrderInput = {
  customerName: '',
  phoneNumber: '',
  billBookNumber: '',
  orderNumber: '',
  orderTotal: '',
  totalItems: '',
  dueDate: isoDate(new Date()),
  notes: '',
  advancePayment: '',
  advanceMode: ''
};

function App() {
  const currentUser = useDeusStore((state) => state.currentUser);
  const navigation = useDeusStore((state) => state.navigation);
  const syncState = useDeusStore((state) => state.syncState);
  const authChecking = useDeusStore((state) => state.authChecking);
  const restoreSession = useDeusStore((state) => state.restoreSession);
  const setSyncState = useDeusStore((state) => state.setSyncState);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  useEffect(() => {
    const online = () => setSyncState('Syncing');
    const offline = () => setSyncState('Offline');
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    const timer = window.setInterval(() => {
      if (navigator.onLine && syncState === 'Syncing') setSyncState('Online');
    }, 1200);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      window.clearInterval(timer);
    };
  }, [setSyncState, syncState]);

  if (authChecking) return <LoadingScreen />;
  if (!currentUser) return <LoginScreen />;

  const selectedOrderId = navigation.selectedOrderId;

  return (
    <div className="app-shell">
      <Header />
      <main className="app-main">
        {navigation.screen === 'home' && <HomeScreen />}
        {navigation.screen === 'newOrder' && <NewOrderScreen />}
        {navigation.screen === 'editOrder' && selectedOrderId && <EditOrderScreen orderId={selectedOrderId} />}
        {navigation.screen === 'rdpSearch' && <RdpSearchScreen />}
        {navigation.screen === 'selectAction' && selectedOrderId && <SelectActionScreen orderId={selectedOrderId} />}
        {navigation.screen === 'ready' && selectedOrderId && <ReadyScreen orderId={selectedOrderId} />}
        {navigation.screen === 'delivery' && selectedOrderId && <DeliveryScreen orderId={selectedOrderId} />}
        {navigation.screen === 'payment' && selectedOrderId && <PaymentScreen orderId={selectedOrderId} />}
        {navigation.screen === 'summary' && selectedOrderId && <SummaryScreen orderId={selectedOrderId} />}
        {navigation.screen === 'dueOrders' && <DueOrdersScreen />}
        {navigation.screen === 'allOrders' && <AllOrdersScreen />}
        {navigation.screen === 'users' && <UsersScreen />}
      </main>
    </div>
  );
}

function LoadingScreen() {
  return (
    <main className="login-page">
      <section className="login-card">
        <div className="brand-mark">D</div>
        <p className="eyebrow">Opening Deus</p>
        <h1>Checking saved login...</h1>
        <p className="muted">If your Firebase session is still valid, Deus will open automatically.</p>
      </section>
    </main>
  );
}

function Header() {
  const user = useDeusStore((state) => state.currentUser);
  const syncState = useDeusStore((state) => state.syncState);
  const signOut = useDeusStore((state) => state.signOut);
  return (
    <header className="topbar">
      <div>
        <p className="eyebrow">Order Management</p>
        <h1>Deus</h1>
      </div>
      <div className="header-actions">
        <span className="role-pill">{isFirebaseEmulatorMode() ? 'Firebase Emulator' : 'Production Firebase'}</span>
        <span className={`sync-pill ${syncState.toLowerCase()}`}>{syncState}</span>
        <span className="role-pill">{user?.role}</span>
        <button className="ghost small" onClick={signOut}>
          Logout
        </button>
      </div>
    </header>
  );
}

function LoginScreen() {
  const users = sandboxUsers;
  const signIn = useDeusStore((state) => state.signIn);
  const signInWithEmail = useDeusStore((state) => state.signInWithEmail);
  const authStatus = useDeusStore((state) => state.authStatus);
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const sandboxMode = isFirebaseEmulatorMode();
  return (
    <main className="login-page">
      <section className="login-card">
        <div className="brand-mark">D</div>
        <p className="eyebrow">{sandboxMode ? 'Sandbox login' : 'Production login'}</p>
        <h1>Deus</h1>
        <p className="muted">
          {sandboxMode
            ? 'This sandbox uses Firebase Emulator so we can test workflows safely without billing.'
            : 'Use a Firebase email/password account that has already been approved in Deus by Admin.'}
        </p>
        {sandboxMode ? (
          <div className="stack">
            {users
              .filter((user) => user.active)
              .map((user) => (
                <button className="primary" key={user.uid} disabled={busyUser === user.uid} onClick={async () => { setBusyUser(user.uid); await signIn(user.uid); setBusyUser(null); }}>
                  Continue as {user.displayName} <span>{user.role}</span>
                </button>
              ))}
          </div>
        ) : (
          <div className="stack">
            <Input label="Email" inputMode="text" value={email} onChange={setEmail} />
            <Input label="Password" type="password" value={password} onChange={setPassword} />
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                if (busy) return;
                setBusy(true);
                await signInWithEmail(email, password);
                setBusy(false);
              }}
            >
              {busy ? 'Signing in...' : 'Sign in'}
            </button>
          </div>
        )}
        <p className="muted">{authStatus}</p>
      </section>
    </main>
  );
}

function HomeScreen() {
  const go = useDeusStore((state) => state.go);
  const user = useDeusStore((state) => state.currentUser);
  const resetSandboxData = useDeusStore((state) => state.resetSandboxData);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMessage, setResetMessage] = useState('');
  const tiles: Array<{ label: string; screen: Screen; icon: typeof ClipboardList; hint: string }> = [
    { label: 'New Order', screen: 'newOrder', icon: ClipboardList, hint: 'Single-page order entry' },
    { label: 'Ready, Delivery and Payment', screen: 'rdpSearch', icon: PackageCheck, hint: 'Search customer and act' },
    { label: 'Due Orders', screen: 'dueOrders', icon: CalendarDays, hint: 'Today, upcoming, overdue' },
    ...(user?.role === 'Admin'
      ? [
          { label: 'All Orders', screen: 'allOrders' as Screen, icon: Search, hint: 'Admin filters and summaries' },
          { label: 'Staff Access', screen: 'users' as Screen, icon: UserCog, hint: 'Approve role records' }
        ]
      : [])
  ] as const;
  return (
    <section>
      <div className="welcome-card">
        <div>
          <p className="eyebrow">Welcome</p>
          <h2>{user?.displayName}</h2>
          <p>Choose the task. Buttons are deliberately large for fast counter and phone use.</p>
        </div>
        <Shield aria-hidden />
      </div>
      {isFirebaseEmulatorMode() && user?.role === 'Admin' && (
        <div className="warning-card">
          <strong>Sandbox tools</strong>
          <span>Use this when testing has made the sample data messy. It resets only emulator orders, payments and audit logs.</span>
          <button
            type="button"
            className="ghost small"
            disabled={resetBusy}
            onClick={async () => {
              if (!window.confirm('Reset sandbox orders, payments and audit logs back to sample data?')) return;
              setResetBusy(true);
              setResetMessage('Resetting sandbox data...');
              const result = await resetSandboxData();
              setResetMessage(result || 'Sandbox data reset to sample orders.');
              setResetBusy(false);
            }}
          >
            <RotateCcw size={16} /> {resetBusy ? 'Resetting...' : 'Reset Sandbox Data'}
          </button>
          {resetMessage && <p className={resetMessage.includes('reset') ? 'success' : 'error'}>{resetMessage}</p>}
        </div>
      )}
      <div className="tile-grid">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <button className="task-tile" key={tile.label} onClick={() => go(tile.screen)}>
              <Icon aria-hidden />
              <span>{tile.label}</span>
              <small>{tile.hint}</small>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function BackButton({ label = 'Back' }: { label?: string }) {
  const navigation = useDeusStore((state) => state.navigation);
  const replaceScreen = useDeusStore((state) => state.replaceScreen);
  const backHome = useDeusStore((state) => state.backHome);

  function handleBack() {
    if (!navigation.previousScreen) {
      backHome();
      return;
    }

    const keepSelectedOrder = ['selectAction', 'ready', 'delivery', 'payment', 'summary'].includes(navigation.previousScreen);
    replaceScreen(navigation.previousScreen, keepSelectedOrder ? navigation.selectedOrderId : null, null);
  }

  return (
    <button className="ghost back" onClick={handleBack}>
      <ArrowLeft size={18} /> {label}
    </button>
  );
}

function NewOrderScreen() {
  const createOrder = useDeusStore((state) => state.createOrder);
  const [input, setInput] = useState(blankOrder);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function update(field: keyof NewOrderInput, value: string) {
    setInput((current) => ({ ...current, [field]: value }));
  }

  async function submit() {
    if (busy) return;
    setBusy(true);
    const result = await createOrder(input);
    setError(result ?? '');
    setBusy(false);
    if (!result) setInput(blankOrder);
  }

  return (
    <section className="panel">
      <BackButton />
      <div className="section-title">
        <h2>New Order</h2>
        <p>One page only. No item table.</p>
      </div>
      <div className="form-grid">
        <Input label="Customer name" value={input.customerName} onChange={(v) => update('customerName', v)} />
        <Input label="Phone number" inputMode="tel" value={input.phoneNumber} onChange={(v) => update('phoneNumber', v)} hint="Exactly 10 digits" />
        <Input label="Bill book number" value={input.billBookNumber} onChange={(v) => update('billBookNumber', v)} />
        <Input label="Order number" value={input.orderNumber} onChange={(v) => update('orderNumber', v)} hint="Numbers and symbols only" />
        <Input label="Order total ₹" inputMode="decimal" value={input.orderTotal} onChange={(v) => update('orderTotal', v)} />
        <Input label="Total number of items" inputMode="numeric" value={input.totalItems} onChange={(v) => update('totalItems', v)} />
        <Input label="Due date" type="date" min={isoDate(new Date())} value={input.dueDate} onChange={(v) => update('dueDate', v)} />
        <Input label="Advance payment ₹" inputMode="decimal" value={input.advancePayment} onChange={(v) => update('advancePayment', v)} hint="Blank means zero" />
        <label>
          <span>Advance payment mode</span>
          <select value={input.advanceMode} onChange={(event) => update('advanceMode', event.target.value)}>
            <option value="">Select only if advance is paid</option>
            {paymentModes.map((mode) => (
              <option key={mode} value={mode}>
                {mode}
              </option>
            ))}
          </select>
        </label>
        <label className="wide">
          <span>Notes</span>
          <textarea value={input.notes} onChange={(event) => update('notes', event.target.value)} rows={4} />
        </label>
      </div>
      {error && <p className="error">{error}</p>}
      <button className="primary submit" onClick={submit} disabled={busy}>
        {busy ? 'Saving order...' : 'Submit Order'}
      </button>
    </section>
  );
}

function Input({
  label,
  value,
  onChange,
  type = 'text',
  inputMode,
  hint,
  min
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  inputMode?: 'text' | 'decimal' | 'numeric' | 'tel';
  hint?: string;
  min?: string;
}) {
  return (
    <label>
      <span>{label}</span>
      <input type={type} inputMode={inputMode} min={min} value={value} onChange={(event) => onChange(event.target.value)} />
      {hint && <small>{hint}</small>}
    </label>
  );
}

function RdpSearchScreen() {
  const orders = useDeusStore((state) => state.orders);
  const openSelectAction = useDeusStore((state) => state.openSelectAction);
  const [query, setQuery] = useState('');
  const matches = useMemo(() => {
    const active = selectActiveOrders(orders);
    const q = query.trim().toLowerCase();
    const filtered = q ? active.filter((order) => order.searchText.includes(q)) : active;
    const map = new Map<string, { name: string; phone: string; count: number; orderIds: string[] }>();
    for (const order of filtered) {
      const key = `${order.customerName.toLowerCase()}|${order.phoneNumber}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        existing.orderIds.push(order.id);
      } else {
        map.set(key, { name: order.customerName, phone: order.phoneNumber, count: 1, orderIds: [order.id] });
      }
    }
    return [...map.values()];
  }, [orders, query]);
  return (
    <section className="panel">
      <BackButton />
      <div className="section-title">
        <h2>Ready, Delivery and Payment</h2>
        <p>Search by customer name or phone. Duplicate name/phone pairs are grouped.</p>
      </div>
      <div className="search-box">
        <Search />
        <input autoFocus placeholder="Type customer name or phone" value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      <div className="card-list">
        {matches.map((match) => (
          <CustomerGroup key={`${match.name}-${match.phone}`} name={match.name} phone={match.phone} orderIds={match.orderIds} />
        ))}
      </div>
    </section>
  );

  function CustomerGroup({ name, phone, orderIds }: { name: string; phone: string; orderIds: string[] }) {
    const customerOrders = orders.filter((order) => orderIds.includes(order.id) && !order.deletedAt);
    return (
      <article className="customer-card">
        <h3>{name}</h3>
        <p>{phone}</p>
        <div className="mini-list">
          {customerOrders.map((order) => (
            <button key={order.id} className="order-row-button" onClick={() => openSelectAction(order.id, 'rdpSearch')}>
              Bill {order.billBookNumber} · Order {order.orderNumber}
              <span>{formatMoney(order.paidAmountPaise)} / {formatMoney(order.orderTotalPaise)}</span>
            </button>
          ))}
        </div>
      </article>
    );
  }
}

function SelectActionScreen({ orderId }: { orderId: string }) {
  const order = useOrder(orderId);
  const go = useDeusStore((state) => state.go);
  if (!order) return <MissingOrder />;
  return (
    <section className="panel">
      <BackButton label="Back to previous" />
      <OrderCard order={order} compact />
      <div className="action-grid">
        <button className="task-tile" onClick={() => go('ready', order.id)}>
          <CheckCircle2 /> <span>Mark Ready</span>
        </button>
        <button className="task-tile" onClick={() => go('delivery', order.id)}>
          <Truck /> <span>Delivery</span>
        </button>
        <button className="task-tile" onClick={() => go('payment', order.id)}>
          <CreditCard /> <span>Payment</span>
        </button>
        <button className="task-tile" onClick={() => go('summary', order.id)}>
          <ClipboardList /> <span>Summary</span>
        </button>
      </div>
    </section>
  );
}

function ReadyScreen({ orderId }: { orderId: string }) {
  const order = useOrder(orderId);
  const markReady = useDeusStore((state) => state.markReady);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  if (!order) return <MissingOrder />;
  return (
    <section className="panel">
      <BackButton />
      <div className="section-title">
        <h2>Mark Ready</h2>
        <p>Current status: {order.readyStatus}</p>
      </div>
      <OrderCard order={order} compact />
      <button
        className="primary submit"
        disabled={busy}
        onClick={async () => {
          if (busy) return;
          setBusy(true);
          const wasReady = order.readyStatus === 'READY';
          const error = await markReady(order.id);
          setMessage(error || (wasReady ? 'Order was already READY. No change needed.' : 'Saved to ' + dataStoreLabel() + ': order is now READY.'));
          setBusy(false);
        }}
      >
        {busy ? 'Saving ready status...' : 'Mark Order Ready'}
      </button>
      {message && <p className="success">{message}</p>}
    </section>
  );
}

function DeliveryScreen({ orderId }: { orderId: string }) {
  const order = useOrder(orderId);
  const recordDelivery = useDeusStore((state) => state.recordDelivery);
  const [quantity, setQuantity] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  if (!order) return <MissingOrder />;
  const remaining = order.totalItems - order.deliveredItems;
  const qty = Number(quantity);
  const isEnteredQuantity = quantity.trim().length > 0;
  const completesPending = isEnteredQuantity && qty === remaining && order.readyStatus !== 'READY';
  const willOverDeliver = isEnteredQuantity && qty > remaining;
  const willSubmitPartial = isEnteredQuantity && qty > 0 && qty < remaining;
  const willCompleteReady = completesPending;
  const willCompleteAlreadyReady = isEnteredQuantity && qty === remaining && order.readyStatus === 'READY';

  async function submit(markReadyIfComplete: boolean) {
    if (busy) return;
    setBusy(true);
    setSuccess('');
    setError('');
    const deliveredQuantity = Number(quantity);
    const result = await recordDelivery(orderId, deliveredQuantity, markReadyIfComplete);
    setError(result ?? '');
    if (!result) {
      setSuccess('Saved to ' + dataStoreLabel() + ': delivery of ' + deliveredQuantity + ' item' + (deliveredQuantity === 1 ? '' : 's') + ' recorded.');
      setQuantity('');
    }
    setBusy(false);
  }

  async function handleDeliveryClick() {
    setSuccess('');
    setError('');
    await submit(completesPending);
  }

  return (
    <section className="panel">
      <BackButton />
      <div className="section-title">
        <h2>Delivery</h2>
        <p>Partial deliveries are allowed.</p>
      </div>
      <div className="stat-grid">
        <Stat label="Total items" value={order.totalItems} />
        <Stat label="Already delivered" value={order.deliveredItems} />
        <Stat label="Remaining" value={remaining} />
      </div>
      <Input label="Quantity being delivered" inputMode="numeric" value={quantity} onChange={setQuantity} />
      <div className="delivery-live-check">
        <strong>Delivery check</strong>
        <span>Typed quantity: {quantity.trim() || '—'}</span>
        <span>Remaining allowed: {remaining}</span>
        {willOverDeliver && <span className="danger-text">This is more than remaining, so it will be rejected.</span>}
        {willSubmitPartial && <span className="ok-text">This will save a partial delivery.</span>}
        {willCompleteReady && <span className="ok-text">This will complete delivery and mark the order READY.</span>}
        {willCompleteAlreadyReady && <span className="ok-text">This will complete delivery. The order is already READY.</span>}
        {!isEnteredQuantity && <span>Enter a quantity, then press Submit Delivery.</span>}
      </div>
      {completesPending && (
        <div className="warning-card urgent">
          <strong>This will complete the order.</strong> It will be delivered and marked READY in one step.
        </div>
      )}
      {error && <p className="error">{error}</p>}
      {success && <p className="success">{success}</p>}
      <button type="button" className="primary submit" onClick={handleDeliveryClick} disabled={busy}>
        {busy ? 'Saving delivery...' : 'Submit Delivery'}
      </button>
    </section>
  );
}

function PaymentScreen({ orderId }: { orderId: string }) {
  const order = useOrder(orderId);
  const recordPayment = useDeusStore((state) => state.recordPayment);
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<PaymentMode | ''>('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  if (!order) return <MissingOrder />;
  const pending = order.orderTotalPaise - order.paidAmountPaise;
  return (
    <section className="panel">
      <BackButton />
      <div className="section-title">
        <h2>Payment</h2>
        <p>Payment mode must be selected. Cash is not defaulted.</p>
      </div>
      <div className="stat-grid">
        <Stat label="Order total" value={formatMoney(order.orderTotalPaise)} />
        <Stat label="Already paid" value={formatMoney(order.paidAmountPaise)} />
        <Stat label="Pending" value={formatMoney(pending)} />
      </div>
      <Input label="Payment amount ₹" inputMode="decimal" value={amount} onChange={setAmount} />
      <label>
        <span>Payment mode</span>
        <select value={mode} onChange={(event) => setMode(event.target.value as PaymentMode | '')}>
          <option value="">Select payment mode</option>
          {paymentModes.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
      </label>
      {error && <p className="error">{error}</p>}
      {success && <p className="success">{success}</p>}
      <button
        className="primary submit"
        disabled={busy}
        onClick={async () => {
          if (busy) return;
          setSuccess('');
          setError('');
          const paise = toPaise(amount);
          if (!mode) return setError('Payment mode must be selected.');
          if (paise === null) return setError('Enter a valid payment amount.');
          setBusy(true);
          const result = await recordPayment(order.id, paise, mode);
          setError(result ?? '');
          if (!result) {
            setSuccess('Saved to ' + dataStoreLabel() + ': payment of ' + formatMoney(paise) + ' recorded by ' + mode + '.');
            setAmount('');
            setMode('');
          }
          setBusy(false);
        }}
      >
        {busy ? 'Saving payment...' : 'Submit Payment'}
      </button>
    </section>
  );
}

function orderToEditInput(order: Order): EditOrderDetailsInput {
  return {
    customerName: order.customerName,
    phoneNumber: order.phoneNumber,
    billBookNumber: order.billBookNumber,
    orderNumber: order.orderNumber,
    orderTotal: String(order.orderTotalPaise / 100),
    totalItems: String(order.totalItems),
    dueDate: order.dueDate,
    notes: order.notes
  };
}

function EditOrderScreen({ orderId }: { orderId: string }) {
  const order = useOrder(orderId);
  const currentUser = useDeusStore((state) => state.currentUser);
  const updateOrderDetails = useDeusStore((state) => state.updateOrderDetails);
  const [input, setInput] = useState<EditOrderDetailsInput | null>(() => (order ? orderToEditInput(order) : null));
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  if (!order || !input) return <MissingOrder />;
  if (currentUser?.role !== 'Admin') return <MissingOrder message="Edit Order Details is Admin-only." />;
  const editableOrder = order;
  const editInput = input;

  function update(field: keyof EditOrderDetailsInput, value: string) {
    setInput((current) => (current ? { ...current, [field]: value } : current));
  }

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError('');
    setSuccess('');
    const result = await updateOrderDetails(editableOrder.id, editInput);
    setError(result ?? '');
    if (!result) setSuccess('Order details saved.');
    setBusy(false);
  }

  return (
    <section className="panel">
      <BackButton />
      <div className="section-title">
        <h2>Edit Order Details</h2>
        <p>Admin-only. This does not edit ready, delivery or payment history.</p>
      </div>
      <div className="form-grid">
        <Input label="Customer name" value={editInput.customerName} onChange={(v) => update('customerName', v)} />
        <Input label="Phone number" inputMode="tel" value={editInput.phoneNumber} onChange={(v) => update('phoneNumber', v)} hint="Exactly 10 digits" />
        <Input label="Bill book number" value={editInput.billBookNumber} onChange={(v) => update('billBookNumber', v)} />
        <Input label="Order number" value={editInput.orderNumber} onChange={(v) => update('orderNumber', v)} hint="Numbers and symbols only" />
        <Input label="Order total ₹" inputMode="decimal" value={editInput.orderTotal} onChange={(v) => update('orderTotal', v)} hint="Cannot be less than already paid" />
        <Input label="Total number of items" inputMode="numeric" value={editInput.totalItems} onChange={(v) => update('totalItems', v)} hint="Cannot be less than already delivered" />
        <Input label="Due date" type="date" min={isoDate(new Date())} value={editInput.dueDate} onChange={(v) => update('dueDate', v)} />
        <label className="wide">
          <span>Notes</span>
          <textarea value={editInput.notes} onChange={(event) => update('notes', event.target.value)} rows={4} />
        </label>
      </div>
      <div className="warning-card">
        <strong>Not edited here</strong>
        <span>Advance/payment, ready status and delivery counts stay unchanged to preserve workflow history.</span>
      </div>
      {error && <p className="error">{error}</p>}
      {success && <p className="success">{success}</p>}
      <button className="primary submit" onClick={submit} disabled={busy}>
        {busy ? 'Saving changes...' : 'Save Order Details'}
      </button>
    </section>
  );
}

function SummaryScreen({ orderId }: { orderId: string }) {
  const order = useOrder(orderId);
  const currentUser = useDeusStore((state) => state.currentUser);
  const go = useDeusStore((state) => state.go);
  const voidOrder = useDeusStore((state) => state.voidOrder);
  const [voidMessage, setVoidMessage] = useState('');
  const [voidBusy, setVoidBusy] = useState(false);
  if (!order) return <MissingOrder />;
  const pending = order.orderTotalPaise - order.paidAmountPaise;
  return (
    <section className="panel">
      <BackButton />
      <div className="section-title">
        <h2>Order Summary</h2>
        <p>Order saved. Review the order details below.</p>
      </div>
      <div className="summary-grid">
        <Summary label="Customer name" value={order.customerName} />
        <Summary label="Phone number" value={order.phoneNumber} />
        <Summary label="Bill book number" value={order.billBookNumber} />
        <Summary label="Order number" value={order.orderNumber} />
        <Summary label="Due date" value={dateLabel(order.dueDate)} />
        <Summary label="Order total" value={formatMoney(order.orderTotalPaise)} />
        <Summary label="Paid amount" value={formatMoney(order.paidAmountPaise)} />
        <Summary label="Pending amount" value={formatMoney(pending)} />
        <Summary label="Payment methods" value={order.paymentMethods.join(', ') || '—'} />
        <Summary label="Total number of items" value={order.totalItems} />
        <Summary label="Delivered items" value={order.deliveredItems} />
        <Summary label="Remaining items" value={order.totalItems - order.deliveredItems} />
        <Summary label="Ready status" value={order.readyStatus} />
        <Summary label="Delivery status" value={order.deliveryStatus} />
        <Summary label="Notes" value={order.notes || '—'} />
      </div>
      {currentUser?.role === 'Admin' && (
        <div className="admin-action-row">
          <button type="button" className="danger-button" onClick={() => go('editOrder', order.id)}>
            Edit Order Details
          </button>
          <button
            type="button"
            className="danger-button"
            disabled={voidBusy}
            onClick={async () => {
              if (!window.confirm('Void this order? It will be hidden from active order screens but kept for audit history.')) return;
              setVoidBusy(true);
              setVoidMessage('Voiding order...');
              const result = await voidOrder(order.id);
              setVoidMessage(result || 'Order voided. Returning home.');
              setVoidBusy(false);
            }}
          >
            {voidBusy ? 'Voiding...' : 'Void Order'}
          </button>
        </div>
      )}
      {voidMessage && <p className={voidMessage.includes('voided') || voidMessage.includes('Voiding') ? 'success' : 'error'}>{voidMessage}</p>}
    </section>
  );
}

function DueOrdersScreen() {
  const orders = useDeusStore((state) => state.orders);
  const openSelectAction = useDeusStore((state) => state.openSelectAction);
  const today = new Date();
  const activeUndelivered = selectActiveOrders(orders).filter((order) => order.deliveredItems < order.totalItems);
  const sections = [
    ...[0, 1, 2, 3, 4].map((offset) => {
      const date = isoDate(addDays(today, offset));
      return {
        title: offset === 0 ? `Orders due today (${dateLabel(date)})` : offset === 1 ? `Orders due tomorrow (${dateLabel(date)})` : `Orders due today + ${offset} (${dateLabel(date)})`,
        empty: 'No orders due on this date',
        orders: activeUndelivered.filter((order) => order.dueDate === date)
      };
    }),
    {
      title: 'Orders due before today',
      empty: 'No overdue orders',
      orders: activeUndelivered.filter((order) => order.dueDate < isoDate(today))
    }
  ];
  return (
    <section className="panel">
      <BackButton />
      <div className="section-title">
        <h2>Due Orders</h2>
        <p>Overdue orders are shown last, as requested.</p>
      </div>
      {sections.map((section) => (
        <div className="due-section" key={section.title}>
          <h3>{section.title}</h3>
          {section.orders.length === 0 ? (
            <p className="empty">{section.empty}</p>
          ) : (
            <div className="card-list">
              {section.orders.map((order) => (
                <button className="card-button" key={order.id} onClick={() => openSelectAction(order.id, 'dueOrders')}>
                  <OrderCard order={order} />
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

function AllOrdersScreen() {
  const user = useDeusStore((state) => state.currentUser);
  const orders = useDeusStore((state) => state.orders);
  const go = useDeusStore((state) => state.go);
  const [search, setSearch] = useState('');
  const [ready, setReady] = useState('ALL');
  const [delivery, setDelivery] = useState('ALL');
  const [payment, setPayment] = useState('ALL');

  if (user?.role !== 'Admin') {
    return (
      <section className="panel">
        <BackButton />
        <p className="error">All Orders is Admin-only.</p>
      </section>
    );
  }
  const filtered = selectActiveOrders(orders).filter((order) => {
    const q = search.trim().toLowerCase();
    return (
      (!q || order.searchText.includes(q)) &&
      (ready === 'ALL' || order.readyStatus === ready) &&
      (delivery === 'ALL' || order.deliveryStatus === delivery) &&
      (payment === 'ALL' || order.paymentStatus === payment)
    );
  });
  return (
    <section className="panel">
      <BackButton />
      <div className="section-title">
        <h2>All Orders</h2>
        <p>Admin-only. Filters work together and do not reset each other.</p>
      </div>
      <div className="filters">
        <input placeholder="Search name or phone" value={search} onChange={(event) => setSearch(event.target.value)} />
        <select value={ready} onChange={(event) => setReady(event.target.value)}>
          <option value="ALL">All ready statuses</option>
          <option value="PENDING">Pending</option>
          <option value="READY">Ready</option>
        </select>
        <select value={delivery} onChange={(event) => setDelivery(event.target.value)}>
          <option value="ALL">All delivery statuses</option>
          <option value="NOT_DELIVERED">Not delivered</option>
          <option value="PARTIAL">Partial</option>
          <option value="DELIVERED">Delivered</option>
        </select>
        <select value={payment} onChange={(event) => setPayment(event.target.value)}>
          <option value="ALL">All payment statuses</option>
          <option value="UNPAID">Unpaid</option>
          <option value="PARTIAL">Partial</option>
          <option value="PAID">Paid</option>
        </select>
      </div>
      <div className="card-list">
        {filtered.map((order) => (
          <button className="card-button" key={order.id} onClick={() => go('summary', order.id)}>
            <OrderCard order={order} />
          </button>
        ))}
      </div>
    </section>
  );
}

function UsersScreen() {
  const users = useDeusStore((state) => state.users);
  const currentUser = useDeusStore((state) => state.currentUser);
  const upsertUserRole = useDeusStore((state) => state.upsertUserRole);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [authUid, setAuthUid] = useState('');
  const [role, setRole] = useState<Role>('Regular User');
  const [active, setActive] = useState(true);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  if (currentUser?.role !== 'Admin') return <MissingOrder message="Staff Access is Admin-only." />;

  return (
    <section className="panel">
      <BackButton />
      <div className="section-title">
        <h2>Staff Access</h2>
        <p>Sandbox model: create Auth accounts manually in Firebase Console, then approve the same email here.</p>
      </div>
      <div className="form-grid">
        <Input label="Staff email" value={email} onChange={setEmail} />
        <Input label="Display name" value={displayName} onChange={setDisplayName} />
        {!isFirebaseEmulatorMode() && <Input label="Firebase Auth UID" value={authUid} onChange={setAuthUid} hint="Paste this from Firebase Console > Authentication > Users" />}
        <label>
          <span>Role</span>
          <select value={role} onChange={(event) => setRole(event.target.value as Role)}>
            <option>Regular User</option>
            <option>Admin</option>
          </select>
        </label>
        <label className="checkbox-line">
          <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />
          Active user
        </label>
      </div>
      <button
        className="primary submit"
        disabled={busy}
        onClick={async () => {
          if (busy) return;
          setBusy(true);
          const result = await upsertUserRole(email, displayName, role, active, authUid);
          setMessage(result || 'Staff access record saved to ' + dataStoreLabel() + '.');
          setBusy(false);
        }}
      >
        {busy ? 'Saving staff access...' : 'Save Staff Access'}
      </button>
      {message && <p className={message.includes('saved') ? 'success' : 'error'}>{message}</p>}
      <div className="card-list">
        {users.map((user) => (
          <article className="customer-card" key={user.uid}>
            <h3>{user.displayName}</h3>
            <p>{user.email}</p>
            <div className="tag-row">
              <span>{user.role}</span>
              <span>{user.active ? 'Active' : 'Inactive'}</span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function OrderCard({ order, compact = false }: { order: Order; compact?: boolean }) {
  return (
    <article className={`order-card ${compact ? 'compact' : ''}`}>
      <div>
        <h3>{order.customerName}</h3>
        <p>{order.phoneNumber}</p>
      </div>
      <div className="order-meta">
        <span>Bill {order.billBookNumber} · Order {order.orderNumber}</span>
        <span>Due {dateLabel(order.dueDate)}</span>
        <span>{order.readyStatus}</span>
        <span>{order.deliveredItems}/{order.totalItems} items delivered</span>
        <span>{formatMoney(order.paidAmountPaise)} / {formatMoney(order.orderTotalPaise)}</span>
        <span>Methods: {order.paymentMethods.join(', ') || '—'}</span>
      </div>
    </article>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="stat">
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="summary-item">
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  );
}

function useOrder(orderId: string) {
  const orders = useDeusStore((state) => state.orders);
  return orders.find((order) => order.id === orderId && !order.deletedAt) ?? null;
}

function MissingOrder({ message = 'Order not found.' }: { message?: string }) {
  return (
    <section className="panel">
      <BackButton />
      <p className="error">{message}</p>
    </section>
  );
}

export default App;
