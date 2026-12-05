import type { DeliveryStatus, Order, PaymentMode, PaymentStatus } from './types';

export const paymentModes: PaymentMode[] = ['Cash', 'Card', 'UPI'];

export function nowIso() {
  return new Date().toISOString();
}

export function uid(prefix: string) {
  return `${prefix}_${crypto.randomUUID()}`;
}

export function toPaise(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [rupees, paise = ''] = trimmed.split('.');
  return Number(rupees) * 100 + Number(paise.padEnd(2, '0'));
}

export function formatMoney(paise: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2
  }).format(paise / 100);
}

export function isPositiveWholeNumber(value: string) {
  return /^[1-9]\d*$/.test(value.trim());
}

export function hasAlphabet(value: string) {
  return /[a-z]/i.test(value);
}

export function computeDeliveryStatus(deliveredItems: number, totalItems: number): DeliveryStatus {
  if (deliveredItems <= 0) return 'NOT_DELIVERED';
  if (deliveredItems >= totalItems) return 'DELIVERED';
  return 'PARTIAL';
}

export function computePaymentStatus(paidAmountPaise: number, orderTotalPaise: number): PaymentStatus {
  if (paidAmountPaise <= 0) return 'UNPAID';
  if (paidAmountPaise >= orderTotalPaise) return 'PAID';
  return 'PARTIAL';
}

export function orderSearchText(order: Pick<Order, 'customerName' | 'phoneNumber' | 'billBookNumber' | 'orderNumber'>) {
  return `${order.customerName} ${order.phoneNumber} ${order.billBookNumber} ${order.orderNumber}`.toLowerCase();
}

export function addDays(date: Date, days: number) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function dateLabel(dateIso: string) {
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(new Date(`${dateIso}T00:00:00`));
}

export function uniquePaymentModes(existing: PaymentMode[], next: PaymentMode) {
  return existing.includes(next) ? existing : [...existing, next];
}
