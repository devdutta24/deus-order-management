import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  Unsubscribe,
  orderBy
} from 'firebase/firestore';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut
} from 'firebase/auth';
import { auth, connectFirebaseSandbox, db, enableOfflinePersistence, isFirebaseEmulatorMode } from './firebase';
import { seedOrders, seedPayments, sandboxUsers } from './seed';
import type { AuditLog, DeusUser, EditOrderDetailsInput, NewOrderInput, Order, Payment, PaymentMode, ReadyStatus } from './types';
import {
  computeDeliveryStatus,
  computePaymentStatus,
  hasAlphabet,
  isPositiveWholeNumber,
  nowIso,
  orderSearchText,
  toPaise,
  uniquePaymentModes,
  isoDate
} from './utils';

const sandboxPasswords: Record<string, string> = {
  'admin@deus.local': 'deus-admin-123456',
  'staff@deus.local': 'deus-staff-123456'
};

const sandboxByEmail = new Map(sandboxUsers.map((user) => [user.email, user]));

export type SandboxLoginKind = 'admin-sandbox' | 'regular-sandbox';

function cleanForFirestore<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

function orderDocumentId(billBookNumber: string, orderNumber: string) {
  const normalize = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return 'order_' + normalize(billBookNumber) + '__' + normalize(orderNumber);
}

function sameOrderIdentity(order: Order, billBookNumber: string, orderNumber: string) {
  return order.billBookNumber.trim().toLowerCase() === billBookNumber.trim().toLowerCase()
    && order.orderNumber.trim().toLowerCase() === orderNumber.trim().toLowerCase()
    && !order.deletedAt;
}

function userForAuth(email: string, uid: string): DeusUser {
  const template = sandboxByEmail.get(email) ?? sandboxUsers[0];
  return { ...template, uid, email };
}

async function signInOrCreate(email: string) {
  const password = sandboxPasswords[email];
  try {
    return await signInWithEmailAndPassword(auth, email, password);
  } catch {
    return createUserWithEmailAndPassword(auth, email, password);
  }
}

async function ensureCurrentUserDoc(email: string) {
  const current = auth.currentUser;
  if (!current) throw new Error('Sandbox auth failed.');
  const user = userForAuth(email, current.uid);
  await setDoc(doc(db, 'users', current.uid), cleanForFirestore(user), { merge: true });
  return user;
}

async function ensureSandboxAuthAndUsers(targetEmail: string) {
  await firebaseSignOut(auth).catch(() => undefined);
  await signInOrCreate(targetEmail);
  return ensureCurrentUserDoc(targetEmail);
}

async function seedSandboxData(actor: DeusUser) {
  const now = nowIso();
  for (const original of seedOrders) {
    const orderRef = doc(db, 'orders', original.id);
    const order: Order = {
      ...original,
      createdBy: actor.uid,
      createdByName: actor.displayName,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      deletedBy: null,
      searchText: orderSearchText(original)
    };
    await setDoc(orderRef, cleanForFirestore(order));
  }
  for (const original of seedPayments) {
    const payment: Payment = {
      ...original,
      collectedBy: actor.uid,
      collectorName: actor.displayName,
      createdAt: now
    };
    await setDoc(doc(db, 'payments', original.id), cleanForFirestore(payment));
  }
}

async function seedOrdersIfEmpty(actor: DeusUser) {
  const existing = await getDocs(collection(db, 'orders'));
  if (!existing.empty) return;
  await seedSandboxData(actor);
}

export async function resetSandboxDataInDb(actor: DeusUser) {
  connectFirebaseSandbox();
  for (const collectionName of ['orders', 'payments', 'auditLogs'] as const) {
    const snap = await getDocs(collection(db, collectionName));
    await Promise.all(snap.docs.map((item) => deleteDoc(doc(db, collectionName, item.id))));
  }
  await seedSandboxData(actor);
  await addDoc(collection(db, 'auditLogs'), cleanForFirestore(buildAudit(actor, 'sandbox', 'SANDBOX_RESET', {}, { seededOrders: seedOrders.length })));
}

export async function signInSandbox(kind: SandboxLoginKind) {
  connectFirebaseSandbox();
  await enableOfflinePersistence();
  const targetEmail = kind === 'admin-sandbox' ? 'admin@deus.local' : 'staff@deus.local';
  const user = await ensureSandboxAuthAndUsers(targetEmail);
  await seedOrdersIfEmpty(user);
  return user;
}

async function approvedUserForAuthUid(uid: string, email: string | null) {
  const userSnap = await getDoc(doc(db, 'users', uid));
  if (!userSnap.exists()) throw new Error('This login exists in Firebase Auth, but Deus access has not been approved by Admin.');
  const user = userSnap.data() as DeusUser;
  if (!user.active) throw new Error('This Deus user is inactive. Ask Admin to reactivate access.');
  if (email && user.email.toLowerCase() !== email.toLowerCase()) throw new Error('Auth email and Deus user record do not match.');
  return { ...user, uid };
}

export async function restoreProductionSession() {
  await enableOfflinePersistence();
  const firebaseUser = await new Promise<typeof auth.currentUser>((resolve) => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      unsubscribe();
      resolve(user);
    });
  });
  if (!firebaseUser) return null;
  try {
    return await approvedUserForAuthUid(firebaseUser.uid, firebaseUser.email);
  } catch (error) {
    await firebaseSignOut(auth).catch(() => undefined);
    throw error;
  }
}

export async function signInProduction(email: string, password: string) {
  await enableOfflinePersistence();
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  try {
    return await approvedUserForAuthUid(credential.user.uid, credential.user.email);
  } catch (error) {
    await firebaseSignOut(auth).catch(() => undefined);
    throw error;
  }
}

export async function signOutSandbox() {
  await firebaseSignOut(auth);
}

export function subscribeSandboxData(onData: (data: { users: DeusUser[]; orders: Order[]; payments: Payment[]; auditLogs: AuditLog[] }) => void) {
  const state = {
    users: [] as DeusUser[],
    orders: [] as Order[],
    payments: [] as Payment[],
    auditLogs: [] as AuditLog[]
  };
  const emit = () => onData({ ...state });
  const unsubs: Unsubscribe[] = [
    onSnapshot(collection(db, 'users'), (snap) => {
      state.users = snap.docs.map((item) => item.data() as DeusUser).sort((a, b) => a.displayName.localeCompare(b.displayName));
      emit();
    }),
    onSnapshot(query(collection(db, 'orders'), orderBy('createdAt', 'desc')), (snap) => {
      state.orders = snap.docs.map((item) => ({ ...(item.data() as Order), id: item.id }));
      emit();
    }),
    onSnapshot(query(collection(db, 'payments'), orderBy('createdAt', 'desc')), (snap) => {
      state.payments = snap.docs.map((item) => ({ ...(item.data() as Payment), id: item.id }));
      emit();
    }),
    onSnapshot(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc')), (snap) => {
      state.auditLogs = snap.docs.map((item) => ({ ...(item.data() as AuditLog), id: item.id }));
      emit();
    })
  ];
  return () => unsubs.forEach((unsub) => unsub());
}

function buildAudit(actor: DeusUser, orderId: string, action: AuditLog['action'], previousValues: Record<string, unknown>, newValues: Record<string, unknown>): AuditLog {
  return {
    id: '',
    actorUid: actor.uid,
    actorName: actor.displayName,
    orderId,
    action,
    previousValues,
    newValues,
    createdAt: nowIso()
  };
}

export async function createOrderInDb(input: NewOrderInput, actor: DeusUser) {
  const orderTotalPaise = toPaise(input.orderTotal);
  const advancePaise = toPaise(input.advancePayment);
  if (!input.customerName.trim()) return { error: 'Customer name is required.' };
  if (!input.phoneNumber.trim()) return { error: 'Phone number is required.' };
  if (!/^\d{10}$/.test(input.phoneNumber.trim())) return { error: 'Phone number must be exactly 10 digits.' };
  if (!input.billBookNumber.trim()) return { error: 'Bill book number is required.' };
  if (!input.orderNumber.trim()) return { error: 'Order number is required.' };
  if (hasAlphabet(input.orderNumber)) return { error: 'Order number cannot contain alphabetic characters.' };
  if (orderTotalPaise === null || orderTotalPaise <= 0) return { error: 'Order total must be greater than zero.' };
  if (!isPositiveWholeNumber(input.totalItems)) return { error: 'Total number of items must be a positive whole number.' };
  if (!input.dueDate) return { error: 'Due date is required.' };
  if (input.dueDate < isoDate(new Date())) return { error: 'Due date cannot be before today.' };
  if (advancePaise === null || advancePaise < 0) return { error: 'Advance payment cannot be negative.' };
  if (advancePaise > orderTotalPaise) return { error: 'Advance payment cannot exceed order total.' };
  if (advancePaise > 0 && !input.advanceMode) return { error: 'Payment mode is required for advance payment.' };

  const time = nowIso();
  const billBookNumber = input.billBookNumber.trim();
  const orderNumber = input.orderNumber.trim();
  const orderRef = doc(db, 'orders', orderDocumentId(billBookNumber, orderNumber));
  const totalItems = Number(input.totalItems);
  const duplicateSnap = await getDocs(collection(db, 'orders'));
  const duplicateExists = duplicateSnap.docs.some((item) => sameOrderIdentity(item.data() as Order, billBookNumber, orderNumber));
  if (duplicateExists) return { error: 'An order with this bill book number and order number already exists.' };

  const order: Order = {
    id: orderRef.id,
    customerName: input.customerName.trim(),
    phoneNumber: input.phoneNumber.trim(),
    billBookNumber,
    orderNumber,
    orderTotalPaise,
    totalItems,
    deliveredItems: 0,
    readyStatus: 'PENDING',
    deliveryStatus: 'NOT_DELIVERED',
    paidAmountPaise: advancePaise,
    paymentStatus: computePaymentStatus(advancePaise, orderTotalPaise),
    dueDate: input.dueDate,
    notes: input.notes.trim(),
    paymentMethods: advancePaise > 0 && input.advanceMode ? [input.advanceMode] : [],
    createdBy: actor.uid,
    createdByName: actor.displayName,
    createdAt: time,
    updatedAt: time,
    deletedAt: null,
    deletedBy: null,
    searchText: ''
  };
  order.searchText = orderSearchText(order);

  const createResult = await runTransaction(db, async (tx) => {
    const existing = await tx.get(orderRef);
    if (existing.exists() && !(existing.data() as Order).deletedAt) {
      return 'An order with this bill book number and order number already exists.';
    }
    tx.set(orderRef, cleanForFirestore(order));
    return null;
  });
  if (createResult) return { error: createResult };

  await addDoc(collection(db, 'auditLogs'), cleanForFirestore(buildAudit(actor, order.id, 'CREATE_ORDER', {}, { ...order })));
  if (advancePaise > 0 && input.advanceMode) {
    const payment: Payment = {
      id: '',
      orderId: order.id,
      amountPaise: advancePaise,
      mode: input.advanceMode,
      collectedBy: actor.uid,
      collectorName: actor.displayName,
      createdAt: time
    };
    await addDoc(collection(db, 'payments'), cleanForFirestore(payment));
    await addDoc(collection(db, 'auditLogs'), cleanForFirestore(buildAudit(actor, order.id, 'PAYMENT_RECEIVED', { paidAmountPaise: 0 }, { paidAmountPaise: advancePaise, mode: input.advanceMode })));
  }
  return { orderId: order.id, order };
}

function validateOrderDetailsInput(input: EditOrderDetailsInput, currentOrder?: Order) {
  const orderTotalPaise = toPaise(input.orderTotal);
  if (!input.customerName.trim()) return { error: 'Customer name is required.' };
  if (!input.phoneNumber.trim()) return { error: 'Phone number is required.' };
  if (!/^\d{10}$/.test(input.phoneNumber.trim())) return { error: 'Phone number must be exactly 10 digits.' };
  if (!input.billBookNumber.trim()) return { error: 'Bill book number is required.' };
  if (!input.orderNumber.trim()) return { error: 'Order number is required.' };
  if (hasAlphabet(input.orderNumber)) return { error: 'Order number cannot contain alphabetic characters.' };
  if (orderTotalPaise === null || orderTotalPaise <= 0) return { error: 'Order total must be greater than zero.' };
  if (!isPositiveWholeNumber(input.totalItems)) return { error: 'Total number of items must be a positive whole number.' };
  if (!input.dueDate) return { error: 'Due date is required.' };
  if (input.dueDate < isoDate(new Date())) return { error: 'Due date cannot be before today.' };
  if (currentOrder && orderTotalPaise < currentOrder.paidAmountPaise) return { error: 'Order total cannot be less than the amount already paid.' };
  if (currentOrder && Number(input.totalItems) < currentOrder.deliveredItems) return { error: 'Total items cannot be less than already delivered items.' };
  return { orderTotalPaise, totalItems: Number(input.totalItems) };
}

export async function updateOrderDetailsInDb(orderId: string, input: EditOrderDetailsInput, actor: DeusUser) {
  if (actor.role !== 'Admin') return 'Only Admin users can edit order details.';
  const orderRef = doc(db, 'orders', orderId);
  const billBookNumber = input.billBookNumber.trim();
  const orderNumber = input.orderNumber.trim();
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(orderRef);
    if (!snap.exists()) return 'Order not found.';
    const order = { ...(snap.data() as Order), id: orderId };
    if (order.deletedAt) return 'Voided orders cannot be edited.';
    const validated = validateOrderDetailsInput(input, order);
    if ('error' in validated) return validated.error;
    const duplicateSnap = await getDocs(collection(db, 'orders'));
    const duplicateExists = duplicateSnap.docs.some((item) => item.id !== orderId && sameOrderIdentity(item.data() as Order, billBookNumber, orderNumber));
    if (duplicateExists) return 'An order with this bill book number and order number already exists.';
    const updatedOrder: Order = {
      ...order,
      customerName: input.customerName.trim(),
      phoneNumber: input.phoneNumber.trim(),
      billBookNumber,
      orderNumber,
      orderTotalPaise: validated.orderTotalPaise,
      totalItems: validated.totalItems,
      deliveryStatus: computeDeliveryStatus(order.deliveredItems, validated.totalItems),
      paymentStatus: computePaymentStatus(order.paidAmountPaise, validated.orderTotalPaise),
      dueDate: input.dueDate,
      notes: input.notes.trim(),
      searchText: '',
      updatedAt: nowIso()
    };
    updatedOrder.searchText = orderSearchText(updatedOrder);
    const patch = {
      customerName: updatedOrder.customerName,
      phoneNumber: updatedOrder.phoneNumber,
      billBookNumber: updatedOrder.billBookNumber,
      orderNumber: updatedOrder.orderNumber,
      orderTotalPaise: updatedOrder.orderTotalPaise,
      totalItems: updatedOrder.totalItems,
      deliveryStatus: updatedOrder.deliveryStatus,
      paymentStatus: updatedOrder.paymentStatus,
      dueDate: updatedOrder.dueDate,
      notes: updatedOrder.notes,
      searchText: updatedOrder.searchText,
      updatedAt: updatedOrder.updatedAt
    };
    tx.update(orderRef, patch);
    tx.set(doc(collection(db, 'auditLogs')), cleanForFirestore(buildAudit(actor, orderId, 'EDIT_ORDER_DETAILS', {
      customerName: order.customerName,
      phoneNumber: order.phoneNumber,
      billBookNumber: order.billBookNumber,
      orderNumber: order.orderNumber,
      orderTotalPaise: order.orderTotalPaise,
      totalItems: order.totalItems,
      dueDate: order.dueDate,
      notes: order.notes
    }, patch)));
    return { order: updatedOrder };
  });
}

export async function voidOrderInDb(orderId: string, actor: DeusUser) {
  if (actor.role !== 'Admin') return 'Only Admin users can void orders.';
  const orderRef = doc(db, 'orders', orderId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(orderRef);
    if (!snap.exists()) return 'Order not found.';
    const order = snap.data() as Order;
    if (order.deletedAt) return { order: { ...order, id: orderId } };
    const time = nowIso();
    const updatedOrder: Order = { ...order, id: orderId, deletedAt: time, deletedBy: actor.uid, updatedAt: time };
    tx.update(orderRef, { deletedAt: time, deletedBy: actor.uid, updatedAt: time });
    tx.set(doc(collection(db, 'auditLogs')), cleanForFirestore(buildAudit(actor, orderId, 'SOFT_DELETE_ORDER', { deletedAt: order.deletedAt, deletedBy: order.deletedBy ?? null }, { deletedAt: time, deletedBy: actor.uid })));
    return { order: updatedOrder };
  });
}

export async function markReadyInDb(orderId: string, actor: DeusUser) {
  const orderRef = doc(db, 'orders', orderId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(orderRef);
    if (!snap.exists()) return 'Order not found.';
    const order = snap.data() as Order;
    if (order.readyStatus === 'READY') return { order: { ...order, id: orderId } };
    const next: ReadyStatus = 'READY';
    const updatedOrder: Order = { ...order, id: orderId, readyStatus: next, updatedAt: nowIso() };
    tx.update(orderRef, { readyStatus: next, updatedAt: updatedOrder.updatedAt });
    tx.set(doc(collection(db, 'auditLogs')), cleanForFirestore(buildAudit(actor, orderId, 'MARK_ORDER_READY', { readyStatus: order.readyStatus }, { readyStatus: next })));
    return { order: updatedOrder };
  });
}

export async function recordDeliveryInDb(orderId: string, quantity: number, markReadyIfComplete: boolean, actor: DeusUser) {
  const orderRef = doc(db, 'orders', orderId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(orderRef);
    if (!snap.exists()) return 'Order not found.';
    const order = snap.data() as Order;
    const remaining = order.totalItems - order.deliveredItems;
    if (!Number.isInteger(quantity) || quantity <= 0) return 'Delivery quantity must be a positive whole number.';
    if (quantity > remaining) return 'Delivery quantity cannot exceed remaining items.';
    const deliveredItems = order.deliveredItems + quantity;
    const completes = deliveredItems === order.totalItems;
    const readyStatus = completes && markReadyIfComplete ? 'READY' : order.readyStatus;
    const deliveryStatus = computeDeliveryStatus(deliveredItems, order.totalItems);
    const updatedOrder: Order = { ...order, id: orderId, deliveredItems, deliveryStatus, readyStatus, updatedAt: nowIso() };
    tx.update(orderRef, { deliveredItems, deliveryStatus, readyStatus, updatedAt: updatedOrder.updatedAt });
    tx.set(doc(collection(db, 'auditLogs')), cleanForFirestore(buildAudit(actor, orderId, completes ? 'MARK_ORDER_DELIVERED' : 'DELIVERY_RECORDED', { deliveredItems: order.deliveredItems, deliveryStatus: order.deliveryStatus, readyStatus: order.readyStatus }, { deliveredItems, deliveryStatus, readyStatus })));
    return { order: updatedOrder };
  });
}

export async function recordPaymentInDb(orderId: string, amountPaise: number, mode: PaymentMode, actor: DeusUser) {
  const orderRef = doc(db, 'orders', orderId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(orderRef);
    if (!snap.exists()) return 'Order not found.';
    const order = snap.data() as Order;
    const pending = order.orderTotalPaise - order.paidAmountPaise;
    if (!Number.isInteger(amountPaise) || amountPaise <= 0) return 'Payment amount must be greater than zero.';
    if (amountPaise > pending) return 'Payment cannot exceed pending amount.';
    const paidAmountPaise = order.paidAmountPaise + amountPaise;
    const paymentStatus = computePaymentStatus(paidAmountPaise, order.orderTotalPaise);
    const paymentMethods = uniquePaymentModes(order.paymentMethods, mode);
    const updatedOrder: Order = { ...order, id: orderId, paidAmountPaise, paymentStatus, paymentMethods, updatedAt: nowIso() };
    tx.update(orderRef, {
      paidAmountPaise,
      paymentStatus,
      paymentMethods,
      updatedAt: updatedOrder.updatedAt
    });
    tx.set(doc(collection(db, 'payments')), cleanForFirestore({ orderId, amountPaise, mode, collectedBy: actor.uid, collectorName: actor.displayName, createdAt: nowIso() }));
    tx.set(doc(collection(db, 'auditLogs')), cleanForFirestore(buildAudit(actor, orderId, 'PAYMENT_RECEIVED', { paidAmountPaise: order.paidAmountPaise, paymentStatus: order.paymentStatus }, { paidAmountPaise, paymentStatus, mode })));
    return { order: updatedOrder };
  });
}

export async function upsertUserRoleInDb(email: string, displayName: string, role: DeusUser['role'], active: boolean, authUid = '') {
  const cleanEmail = email.trim().toLowerCase();
  const id = isFirebaseEmulatorMode() ? 'manual-' + cleanEmail.replace(/[^a-z0-9]/g, '-') : authUid.trim();
  if (!id) return 'Firebase Auth UID is required for production staff access.';
  const user: DeusUser = {
    uid: id,
    email: cleanEmail,
    displayName: displayName.trim() || email.trim(),
    role,
    active
  };
  await setDoc(doc(db, 'users', id), cleanForFirestore(user), { merge: true });
  return null;
}
