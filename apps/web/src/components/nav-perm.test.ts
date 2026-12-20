// SPDX-License-Identifier: GPL-3.0-or-later
// Quyền của mục menu phải khớp quyền máy chủ đòi khi mở màn đó: không hiện màn mà bấm vào chỉ gặp lỗi 403.
import { describe, expect, it } from 'vitest';
import { ROLE_PERMISSIONS } from '@carrental/shared';
import { MOBILE_TABS, NAV } from './Layout.tsx';

// Quyền máy chủ đòi cho thao tác chính của từng màn (apps/server/src/http/routes.ts)
const SERVER_PERM: Record<string, string> = {
  '/calendar': 'rentals.read',
  '/rentals': 'rentals.read',
  '/rentals/new': 'rentals.create',
  '/customers': 'customers.read',
  '/shifts': 'shifts.open_close',
  '/assets': 'assets.read',
  '/asset-types': 'assets.read',
  '/maintenance': 'maintenance.read',
  '/reports': 'reports.view',
  '/branches': 'settings.manage',
  '/users': 'users.manage',
  '/backup': 'backup.create',
};

describe('quyền menu khớp quyền máy chủ', () => {
  const items = [...NAV.flatMap((g) => g.items), ...MOBILE_TABS];
  it.each(items.filter((i) => SERVER_PERM[i.to]).map((i) => [i.to, i.perm] as const))('%s', (to, perm) => {
    expect(perm).toBe(SERVER_PERM[to]);
  });
  it('kỹ thuật viên không thấy màn Ca làm việc', () => {
    const shifts = items.find((i) => i.to === '/shifts')!;
    expect(ROLE_PERMISSIONS.technician).not.toContain(shifts.perm);
    expect(ROLE_PERMISSIONS.agent).toContain(shifts.perm);
  });
});
