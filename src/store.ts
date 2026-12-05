import { create } from 'zustand';
import {
  createOrderInDb,
  markReadyInDb,
  recordDeliveryInDb,
  recordPaymentInDb,
  resetSandboxDataInDb,
  restoreProductionSession,
  signInProduction,
  signInSandbox,
  signOutSandbox,
  subscribeSandboxData,
  updateOrderDetailsInDb,
  upsertUserRoleInDb,
  voidOrderInDb,
  type SandboxLoginKind
} from './emulatorDb';
import { isFirebaseEmulatorMode } from './firebase';
import type { AuditLog, DeusUser, EditOrderDetailsInput, NewOrderInput, Order, Payment, PaymentMode } from './types';
import { sandboxUsers } from './seed';

export type Screen =
  | 'home'
  | 'newOrder'
  | 'editOrder'
  | 'rdpSearch'
  | 'selectAction'
  | 'ready'
  | 'delivery'
  | 'payment'
  | 'summary'
  | 'dueOrders'
  | 'allOrders'
  | 'users';

interface NavigationState {
  screen: Screen;
  previousScreen: Screen | null;
  selectedOrderId: string | null;
}

interface AppState {
  users: DeusUser[];
  currentUser: DeusUser | null;
  orders: Order[];
  payments: Payment[];
  auditLogs: AuditLog[];
  navigation: NavigationState;
  syncState: 'Online' | 'Offline' | 'Syncing';
  authStatus: string;
  authChecking: boolean;
  isSandbox: boolean;
  signIn: (uid: string) => Promise<string | null>;
  signInWithEmail: (email: string, password: string) => Promise<string | null>;
  restoreSession: () => Promise<void>;
  signOut: () => Promise<void>;
  startSubscriptions: () => void;
  go: (screen: Screen, selectedOrderId?: string | null) => void;
  replaceScreen: (screen: Screen, selectedOrderId?: string | null, previousScreen?: Screen | null) => void;
  backHome: () => void;
  openSelectAction: (orderId: string, previousScreen: Screen) => void;
  createOrder: (input: NewOrderInput) => Promise<string | null>;
  updateOrderDetails: (orderId: string, input: EditOrderDetailsInput) => Promise<string | null>;
  voidOrder: (orderId: string) => Promise<string | null>;
  markReady: (orderId: string) => Promise<string | null>;
  recordDelivery: (orderId: string, quantity: number, markReadyIfComplete: boolean) => Promise<string | null>;
  recordPayment: (orderId: string, amountPaise: number, mode: PaymentMode) => Promise<string | null>;
  resetSandboxData: () => Promise<string | null>;
  setSyncState: (syncState: AppState['syncState']) => void;
  upsertUserRole: (email: string, displayName: string, role: DeusUser['role'], active: boolean, authUid?: string) => Promise<string | null>;
}

function activeOrders(orders: Order[]) {
  return orders.filter((order) => !order.deletedAt);
}

let unsubscribeSandbox: (() => void) | null = null;

function mergeOrder(orders: Order[], updatedOrder: Order) {
  return orders.some((order) => order.id === updatedOrder.id)
    ? orders.map((order) => (order.id === updatedOrder.id ? updatedOrder : order))
    : [updatedOrder, ...orders];
}

export const useDeusStore = create<AppState>((set, get) => ({
  users: sandboxUsers,
  currentUser: null,
  orders: [],
  payments: [],
  auditLogs: [],
  navigation: { screen: 'home', previousScreen: null, selectedOrderId: null },
  syncState: navigator.onLine ? 'Online' : 'Offline',
  authStatus: isFirebaseEmulatorMode() ? 'Choose a sandbox user to connect to Firebase Emulator.' : 'Checking saved Deus login...',
  authChecking: !isFirebaseEmulatorMode(),
  isSandbox: isFirebaseEmulatorMode(),
  startSubscriptions: () => {
    if (unsubscribeSandbox) {
      unsubscribeSandbox();
      unsubscribeSandbox = null;
    }
    unsubscribeSandbox = subscribeSandboxData((data) =>
      set((state) => ({
        ...data,
        currentUser: state.currentUser ? data.users.find((user) => user.email === state.currentUser?.email) ?? state.currentUser : null
      }))
    );
  },
  signIn: async (uidValue) => {
    const kind = uidValue as SandboxLoginKind;
    set({ authStatus: 'Connecting to Firebase Emulator...' });
    try {
      const user = await signInSandbox(kind);
      get().startSubscriptions();
      set({ currentUser: user, authStatus: 'Connected to Firebase Emulator sandbox.' });
      return null;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not connect to Firebase Emulator.';
      set({ authStatus: message });
      return message;
    }
  },
  signInWithEmail: async (email, password) => {
    if (isFirebaseEmulatorMode()) return 'Email/password login is only used for production mode.';
    if (!email.trim()) return 'Email is required.';
    if (!password) return 'Password is required.';
    set({ authStatus: 'Signing in to Deus...' });
    try {
      const user = await signInProduction(email, password);
      get().startSubscriptions();
      set({ currentUser: user, authStatus: 'Connected to Deus production Firebase.' });
      return null;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not sign in.';
      set({ authStatus: message });
      return message;
    }
  },
  restoreSession: async () => {
    if (isFirebaseEmulatorMode()) return;
    try {
      const user = await restoreProductionSession();
      if (!user) {
        set({ authChecking: false, authStatus: 'Sign in with a Firebase Auth account approved in Deus.' });
        return;
      }
      get().startSubscriptions();
      set({ currentUser: user, authChecking: false, authStatus: 'Connected to Deus production Firebase.' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not restore saved Deus login.';
      set({ currentUser: null, authChecking: false, authStatus: message });
    }
  },
  signOut: async () => {
    if (unsubscribeSandbox) {
      unsubscribeSandbox();
      unsubscribeSandbox = null;
    }
    await signOutSandbox();
    set({ currentUser: null, orders: [], payments: [], auditLogs: [], navigation: { screen: 'home', previousScreen: null, selectedOrderId: null }, authChecking: false, authStatus: isFirebaseEmulatorMode() ? 'Signed out of sandbox.' : 'Signed out of Deus.' });
  },
  go: (screen, selectedOrderId = null) =>
    set((state) => ({
      navigation: { screen, previousScreen: state.navigation.screen, selectedOrderId }
    })),
  replaceScreen: (screen, selectedOrderId = null, previousScreen = null) =>
    set({ navigation: { screen, previousScreen, selectedOrderId } }),
  backHome: () => set({ navigation: { screen: 'home', previousScreen: null, selectedOrderId: null } }),
  openSelectAction: (orderId, previousScreen) =>
    set({ navigation: { screen: 'selectAction', previousScreen, selectedOrderId: orderId } }),
  createOrder: async (input) => {
    const actor = get().currentUser;
    if (!actor) return 'Please sign in again.';
    try {
      const result = await createOrderInDb(input, actor);
      if ('error' in result) return result.error ?? 'Could not save order to emulator.';
      set((state) => ({
        orders: state.orders.some((order) => order.id === result.orderId) ? state.orders : [result.order, ...state.orders],
        navigation: { screen: 'summary', previousScreen: 'newOrder', selectedOrderId: result.orderId }
      }));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Could not save order to emulator.';
    }
  },
  updateOrderDetails: async (orderId, input) => {
    const actor = get().currentUser;
    if (!actor) return 'Please sign in again.';
    if (actor.role !== 'Admin') return 'Only Admin users can edit order details.';
    try {
      const result = await updateOrderDetailsInDb(orderId, input, actor);
      if (typeof result === 'string') return result;
      if (result?.order) set((state) => ({ orders: mergeOrder(state.orders, result.order), navigation: { screen: 'summary', previousScreen: 'selectAction', selectedOrderId: orderId } }));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Could not edit order details.';
    }
  },
  voidOrder: async (orderId) => {
    const actor = get().currentUser;
    if (!actor) return 'Please sign in again.';
    if (actor.role !== 'Admin') return 'Only Admin users can void orders.';
    try {
      const result = await voidOrderInDb(orderId, actor);
      if (typeof result === 'string') return result;
      if (result?.order) set((state) => ({ orders: mergeOrder(state.orders, result.order), navigation: { screen: 'home', previousScreen: null, selectedOrderId: null } }));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Could not void order.';
    }
  },
  markReady: async (orderId) => {
    const actor = get().currentUser;
    if (!actor) return 'Please sign in again.';
    try {
      const result = await markReadyInDb(orderId, actor);
      if (typeof result === 'string') return result;
      if (result?.order) set((state) => ({ orders: mergeOrder(state.orders, result.order) }));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Could not mark ready in emulator.';
    }
  },
  recordDelivery: async (orderId, quantity, markReadyIfComplete) => {
    const actor = get().currentUser;
    if (!actor) return 'Please sign in again.';
    try {
      const result = await recordDeliveryInDb(orderId, quantity, markReadyIfComplete, actor);
      if (typeof result === 'string') return result;
      if (result?.order) set((state) => ({ orders: mergeOrder(state.orders, result.order) }));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Could not save delivery to emulator.';
    }
  },
  recordPayment: async (orderId, amountPaise, mode) => {
    const actor = get().currentUser;
    if (!actor) return 'Please sign in again.';
    try {
      const result = await recordPaymentInDb(orderId, amountPaise, mode, actor);
      if (typeof result === 'string') return result;
      if (result?.order) set((state) => ({ orders: mergeOrder(state.orders, result.order) }));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Could not save payment to emulator.';
    }
  },
  resetSandboxData: async () => {
    const actor = get().currentUser;
    if (!actor) return 'Please sign in again.';
    if (actor.role !== 'Admin') return 'Only Admin users can reset sandbox data.';
    try {
      await resetSandboxDataInDb(actor);
      set({ navigation: { screen: 'home', previousScreen: null, selectedOrderId: null } });
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Could not reset sandbox data.';
    }
  },
  setSyncState: (syncState) => set({ syncState }),
  upsertUserRole: async (email, displayName, role, active, authUid = '') => {
    const state = get();
    if (state.currentUser?.role !== 'Admin') return 'Only Admin users can manage staff access.';
    if (!email.trim()) return 'Email is required.';
    try {
      const result = await upsertUserRoleInDb(email, displayName, role, active, authUid);
      if (result) return result;
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Could not save staff access to emulator.';
    }
  }
}));

export const selectActiveOrders = (orders: Order[]) => activeOrders(orders);
