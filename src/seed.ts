import type { Order, DeusUser, Payment } from './types';
import { addDays, computeDeliveryStatus, computePaymentStatus, isoDate, nowIso, orderSearchText } from './utils';

const createdAt = nowIso();
const today = new Date();

export const sandboxUsers: DeusUser[] = [
  {
    uid: 'admin-sandbox',
    displayName: 'Sandbox Admin',
    email: 'admin@deus.local',
    role: 'Admin',
    active: true
  },
  {
    uid: 'regular-sandbox',
    displayName: 'Sandbox Staff',
    email: 'staff@deus.local',
    role: 'Regular User',
    active: true
  }
];

export const seedOrders: Order[] = ([
  {
    id: 'ord_001',
    customerName: 'Anita Sharma',
    phoneNumber: '9876543210',
    billBookNumber: 'BB-104',
    orderNumber: '24/104',
    orderTotalPaise: 185000,
    totalItems: 5,
    deliveredItems: 2,
    readyStatus: 'PENDING',
    deliveryStatus: 'PARTIAL',
    paidAmountPaise: 50000,
    paymentStatus: 'PARTIAL',
    dueDate: isoDate(today),
    notes: 'Customer prefers evening delivery.',
    paymentMethods: ['UPI'],
    createdBy: 'admin-sandbox',
    createdByName: 'Sandbox Admin',
    createdAt,
    updatedAt: createdAt,
    deletedAt: null,
    searchText: ''
  },
  {
    id: 'ord_002',
    customerName: 'Ravi Kumar',
    phoneNumber: '9123456780',
    billBookNumber: 'BB-105',
    orderNumber: '#105',
    orderTotalPaise: 72000,
    totalItems: 2,
    deliveredItems: 0,
    readyStatus: 'READY',
    deliveryStatus: 'NOT_DELIVERED',
    paidAmountPaise: 72000,
    paymentStatus: 'PAID',
    dueDate: isoDate(addDays(today, 1)),
    notes: '',
    paymentMethods: ['Cash'],
    createdBy: 'regular-sandbox',
    createdByName: 'Sandbox Staff',
    createdAt,
    updatedAt: createdAt,
    deletedAt: null,
    searchText: ''
  },
  {
    id: 'ord_003',
    customerName: 'Meera Textiles',
    phoneNumber: '9988776655',
    billBookNumber: 'BB-099',
    orderNumber: '99/24',
    orderTotalPaise: 240000,
    totalItems: 8,
    deliveredItems: 8,
    readyStatus: 'READY',
    deliveryStatus: 'DELIVERED',
    paidAmountPaise: 180000,
    paymentStatus: 'PARTIAL',
    dueDate: isoDate(addDays(today, -2)),
    notes: 'Completed delivery, balance pending.',
    paymentMethods: ['Card'],
    createdBy: 'admin-sandbox',
    createdByName: 'Sandbox Admin',
    createdAt,
    updatedAt: createdAt,
    deletedAt: null,
    searchText: ''
  },
  {
    id: 'ord_004',
    customerName: 'Anita Sharma',
    phoneNumber: '9876543210',
    billBookNumber: 'BB-111',
    orderNumber: '111/24',
    orderTotalPaise: 95000,
    totalItems: 3,
    deliveredItems: 0,
    readyStatus: 'PENDING',
    deliveryStatus: 'NOT_DELIVERED',
    paidAmountPaise: 0,
    paymentStatus: 'UNPAID',
    dueDate: isoDate(addDays(today, 3)),
    notes: '',
    paymentMethods: [],
    createdBy: 'admin-sandbox',
    createdByName: 'Sandbox Admin',
    createdAt,
    updatedAt: createdAt,
    deletedAt: null,
    searchText: ''
  }
] satisfies Order[]).map((order) => ({
  ...order,
  deliveryStatus: computeDeliveryStatus(order.deliveredItems, order.totalItems),
  paymentStatus: computePaymentStatus(order.paidAmountPaise, order.orderTotalPaise),
  searchText: orderSearchText(order)
}));

export const seedPayments: Payment[] = [
  {
    id: 'pay_001',
    orderId: 'ord_001',
    amountPaise: 50000,
    mode: 'UPI',
    collectedBy: 'admin-sandbox',
    collectorName: 'Sandbox Admin',
    createdAt
  },
  {
    id: 'pay_002',
    orderId: 'ord_002',
    amountPaise: 72000,
    mode: 'Cash',
    collectedBy: 'regular-sandbox',
    collectorName: 'Sandbox Staff',
    createdAt
  },
  {
    id: 'pay_003',
    orderId: 'ord_003',
    amountPaise: 180000,
    mode: 'Card',
    collectedBy: 'admin-sandbox',
    collectorName: 'Sandbox Admin',
    createdAt
  }
];
