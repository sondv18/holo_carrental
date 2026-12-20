// SPDX-License-Identifier: GPL-3.0-or-later
// Bộ cài, launcher (menu khay, thông báo) và tài liệu cài máy chủ không mang chữ bán hàng của khuôn HOLO POS.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');
const inDir = (d: string, ext: string) => fs.readdirSync(path.join(root, d)).filter((f) => f.endsWith(ext)).map((f) => `${d}/${f}`);

describe('chữ ngành trong bộ cài, launcher, tài liệu', () => {
  it.each(inDir('installer', '.nsi'))('%s: hộp thoại xóa dữ liệu nêu đúng dữ liệu cho thuê xe', (f) => {
    const src = read(f);
    expect(src).toMatch(/DỮ LIỆU \([^)]*đơn thuê[^)]*\)/);
    expect(src).not.toMatch(/bán hàng/i);
  });
  it.each([...inDir('launcher', '.cs'), 'docs/user-guide/cai-dat-may-chu-vps.md'])('%s không nhắc bán hàng / hóa đơn / thu ngân', (f) => {
    expect(read(f)).not.toMatch(/bán hàng|hóa đơn|thu ngân/i);
  });
});
