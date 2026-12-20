// SPDX-License-Identifier: GPL-3.0-or-later
// Tiền / số lượng bằng 0 mang dấu âm (vd. 0 * -1) không được hiện "-0 ₫".
import { describe, expect, it } from 'vitest';
import { formatMoney, formatNumber, formatQty } from './money.ts';

describe('định dạng số 0 không có dấu âm', () => {
  it('-0 hiện là 0', () => {
    expect(formatMoney(-0)).toBe('0 ₫');
    expect(formatMoney(0 * -1)).toBe('0 ₫');
    expect(formatNumber(-0)).toBe('0');
    expect(formatQty(-0)).toBe('0');
  });
  it('số âm thật vẫn giữ dấu', () => {
    expect(formatMoney(-150000)).toBe('-150.000 ₫');
  });
});
