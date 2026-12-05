import { describe, expect, it } from 'vitest';
import {
  computeDeliveryStatus,
  computePaymentStatus,
  hasAlphabet,
  isPositiveWholeNumber,
  toPaise
} from './utils';

describe('Deus business helpers', () => {
  it('stores INR values as paise without floating point math', () => {
    expect(toPaise('100')).toBe(10000);
    expect(toPaise('1250.50')).toBe(125050);
    expect(toPaise('')).toBe(0);
    expect(toPaise('-1')).toBeNull();
    expect(toPaise('10.999')).toBeNull();
  });

  it('rejects alphabetic order numbers but allows numbers and symbols', () => {
    expect(hasAlphabet('24/104')).toBe(false);
    expect(hasAlphabet('#105-24')).toBe(false);
    expect(hasAlphabet('99-A')).toBe(true);
  });

  it('requires positive whole item quantities', () => {
    expect(isPositiveWholeNumber('1')).toBe(true);
    expect(isPositiveWholeNumber('10')).toBe(true);
    expect(isPositiveWholeNumber('0')).toBe(false);
    expect(isPositiveWholeNumber('2.5')).toBe(false);
  });

  it('computes order-wide delivery and payment statuses', () => {
    expect(computeDeliveryStatus(0, 5)).toBe('NOT_DELIVERED');
    expect(computeDeliveryStatus(2, 5)).toBe('PARTIAL');
    expect(computeDeliveryStatus(5, 5)).toBe('DELIVERED');
    expect(computePaymentStatus(0, 10000)).toBe('UNPAID');
    expect(computePaymentStatus(5000, 10000)).toBe('PARTIAL');
    expect(computePaymentStatus(10000, 10000)).toBe('PAID');
  });
});
