// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { useDeusStore } from './store';
import { seedOrders, seedPayments, sandboxUsers } from './seed';
import type { Order, PaymentMode } from './types';
import { computeDeliveryStatus, computePaymentStatus, uniquePaymentModes } from './utils';

function cloneOrders(): Order[] {
  return seedOrders.map((order) => ({ ...order, paymentMethods: [...order.paymentMethods] }));
}

function installLocalWorkflowActions() {
  useDeusStore.setState({
    users: sandboxUsers,
    currentUser: sandboxUsers[0],
    orders: cloneOrders(),
    payments: seedPayments,
    auditLogs: [],
    navigation: { screen: 'home', previousScreen: null, selectedOrderId: null },
    markReady: async (orderId: string) => {
      useDeusStore.setState((state) => ({
        orders: state.orders.map((order) => (order.id === orderId ? { ...order, readyStatus: 'READY', updatedAt: new Date().toISOString() } : order))
      }));
      return null;
    },
    recordDelivery: async (orderId: string, quantity: number, markReadyIfComplete: boolean) => {
      const order = useDeusStore.getState().orders.find((item) => item.id === orderId);
      if (!order) return 'Order not found.';
      const remaining = order.totalItems - order.deliveredItems;
      if (!Number.isInteger(quantity) || quantity <= 0) return 'Delivery quantity must be a positive whole number.';
      if (quantity > remaining) return 'Delivery quantity cannot exceed remaining items.';
      const deliveredItems = order.deliveredItems + quantity;
      useDeusStore.setState((state) => ({
        orders: state.orders.map((item) =>
          item.id === orderId
            ? {
                ...item,
                deliveredItems,
                deliveryStatus: computeDeliveryStatus(deliveredItems, item.totalItems),
                readyStatus: deliveredItems === item.totalItems && markReadyIfComplete ? 'READY' : item.readyStatus,
                updatedAt: new Date().toISOString()
              }
            : item
        )
      }));
      return null;
    },
    recordPayment: async (orderId: string, amountPaise: number, mode: PaymentMode) => {
      const order = useDeusStore.getState().orders.find((item) => item.id === orderId);
      if (!order) return 'Order not found.';
      const pending = order.orderTotalPaise - order.paidAmountPaise;
      if (amountPaise > pending) return 'Payment cannot exceed pending amount.';
      const paidAmountPaise = order.paidAmountPaise + amountPaise;
      useDeusStore.setState((state) => ({
        orders: state.orders.map((item) =>
          item.id === orderId
            ? {
                ...item,
                paidAmountPaise,
                paymentStatus: computePaymentStatus(paidAmountPaise, item.orderTotalPaise),
                paymentMethods: uniquePaymentModes(item.paymentMethods, mode),
                updatedAt: new Date().toISOString()
              }
            : item
        )
      }));
      return null;
    }
  });
}

describe('Delivery UI', () => {
  beforeEach(() => {
    installLocalWorkflowActions();
  });

  afterEach(() => {
    cleanup();
  });

  it('submits a valid partial delivery quantity and updates counts', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Ready, Delivery and Payment/i }));
    await user.click(screen.getByRole('button', { name: /Bill BB-104/i }));
    await user.click(screen.getByRole('button', { name: /^Delivery$/i }));

    expect(screen.getByText('Already delivered').nextElementSibling).toHaveTextContent('2');
    expect(screen.getByText('Remaining').nextElementSibling).toHaveTextContent('3');

    await user.type(screen.getByLabelText(/Quantity being delivered/i), '1');
    await user.click(screen.getByRole('button', { name: /Submit Delivery/i }));

    expect(await screen.findByText(/Saved to emulator DB: delivery of 1 item recorded/i)).toBeInTheDocument();
    expect(screen.getByText('Already delivered').nextElementSibling).toHaveTextContent('3');
    expect(screen.getByText('Remaining').nextElementSibling).toHaveTextContent('2');
  });

  it('submits a final pending delivery and marks ready in one click', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Ready, Delivery and Payment/i }));
    await user.click(screen.getByRole('button', { name: /Bill BB-111/i }));
    await user.click(screen.getByRole('button', { name: /^Delivery$/i }));

    expect(screen.getByText('Already delivered').nextElementSibling).toHaveTextContent('0');
    expect(screen.getByText('Remaining').nextElementSibling).toHaveTextContent('3');

    await user.type(screen.getByLabelText(/Quantity being delivered/i), '3');
    await user.click(screen.getByRole('button', { name: /Submit Delivery/i }));

    expect(await screen.findByText(/Saved to emulator DB: delivery of 3 items recorded/i)).toBeInTheDocument();
    expect(screen.getByText('Already delivered').nextElementSibling).toHaveTextContent('3');
    expect(screen.getByText('Remaining').nextElementSibling).toHaveTextContent('0');
    expect(useDeusStore.getState().orders.find((order) => order.id === 'ord_004')?.readyStatus).toBe('READY');
  });

  it('marks an order ready with visible feedback', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Ready, Delivery and Payment/i }));
    await user.click(screen.getByRole('button', { name: /Bill BB-104/i }));
    await user.click(screen.getByRole('button', { name: /Mark Ready/i }));
    await user.click(screen.getByRole('button', { name: /Mark Order Ready/i }));

    expect(await screen.findByText(/Saved to emulator DB: order is now READY/i)).toBeInTheDocument();
    expect(useDeusStore.getState().orders.find((order) => order.id === 'ord_001')?.readyStatus).toBe('READY');
  });

  it('records a payment with visible feedback and updated totals', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Ready, Delivery and Payment/i }));
    await user.click(screen.getByRole('button', { name: /Bill BB-104/i }));
    await user.click(screen.getByRole('button', { name: /^Payment$/i }));

    expect(screen.getByText('Already paid').nextElementSibling).toHaveTextContent('₹500.00');
    await user.type(screen.getByLabelText(/Payment amount/i), '100');
    await user.selectOptions(screen.getByLabelText(/Payment mode/i), 'Cash');
    await user.click(screen.getByRole('button', { name: /Submit Payment/i }));

    expect(await screen.findByText(/Saved to emulator DB: payment of ₹100.00 recorded by Cash/i)).toBeInTheDocument();
    expect(screen.getByText('Already paid').nextElementSibling).toHaveTextContent('₹600.00');
  });
});
