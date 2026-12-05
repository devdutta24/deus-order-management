export type Role = 'Admin' | 'Regular User';
export type ReadyStatus = 'PENDING' | 'READY';
export type DeliveryStatus = 'NOT_DELIVERED' | 'PARTIAL' | 'DELIVERED';
export type PaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID';
export type PaymentMode = 'Cash' | 'Card' | 'UPI';
export type AuditAction =
  | 'CREATE_ORDER'
  | 'MARK_ORDER_READY'
  | 'DELIVERY_RECORDED'
  | 'MARK_ORDER_DELIVERED'
  | 'PAYMENT_RECEIVED'
  | 'EDIT_ORDER_DETAILS'
  | 'SOFT_DELETE_ORDER'
  | 'SANDBOX_RESET';

export interface DeusUser {
  uid: string;
  displayName: string;
  email: string;
  role: Role;
  active: boolean;
}

export interface Order {
  id: string;
  customerName: string;
  phoneNumber: string;
  billBookNumber: string;
  orderNumber: string;
  orderTotalPaise: number;
  totalItems: number;
  deliveredItems: number;
  readyStatus: ReadyStatus;
  deliveryStatus: DeliveryStatus;
  paidAmountPaise: number;
  paymentStatus: PaymentStatus;
  dueDate: string;
  notes: string;
  paymentMethods: PaymentMode[];
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  deletedBy?: string | null;
  searchText: string;
}

export interface Payment {
  id: string;
  orderId: string;
  amountPaise: number;
  mode: PaymentMode;
  collectedBy: string;
  collectorName: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorName: string;
  orderId: string;
  action: AuditAction;
  previousValues: Record<string, unknown>;
  newValues: Record<string, unknown>;
  createdAt: string;
}

export interface EditOrderDetailsInput {
  customerName: string;
  phoneNumber: string;
  billBookNumber: string;
  orderNumber: string;
  orderTotal: string;
  totalItems: string;
  dueDate: string;
  notes: string;
}

export interface NewOrderInput {
  customerName: string;
  phoneNumber: string;
  billBookNumber: string;
  orderNumber: string;
  orderTotal: string;
  totalItems: string;
  dueDate: string;
  notes: string;
  advancePayment: string;
  advanceMode: PaymentMode | '';
}
