// SPDX-License-Identifier: GPL-3.0-or-later
// Biên bản kiểm tra xe khi giao / nhận (BR-09): km, xăng, phụ kiện, hư hỏng, ảnh.
import { useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';
import { t } from '../lib/i18n.ts';
import { Checkbox, Field, Input, Textarea } from './ui.tsx';

export interface InspectionValue {
  odometerKm: number | null;
  fuelPct: number;
  accessories: string[];
  damageNote: string;
  note: string;
  photos: string[];
  signedBy: string;
}

export const newInspection = (km: number, fuelPct: number, accessories: string[], signedBy = ''): InspectionValue => ({
  odometerKm: km,
  fuelPct,
  accessories: [...accessories],
  damageNote: '',
  note: '',
  photos: [],
  signedBy,
});

export const inspectionBody = (v: InspectionValue) => ({
  odometerKm: v.odometerKm ?? 0,
  fuelPct: v.fuelPct,
  accessories: v.accessories,
  damageNote: v.damageNote || null,
  note: v.note || null,
  photos: v.photos,
  signedBy: v.signedBy || null,
});

/** Thu nhỏ ảnh về JPEG cạnh dài tối đa 1280px để lưu gọn trong cơ sở dữ liệu. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = fail;
      i.src = url;
    });
    const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function InspectionForm({ value, onChange, allAccessories, minKm }: { value: InspectionValue; onChange: (v: InspectionValue) => void; allAccessories: string[]; minKm?: number }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<InspectionValue>) => onChange({ ...value, ...p });
  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    setBusy(true);
    try {
      const out = [...value.photos];
      for (const f of Array.from(files)) {
        if (out.length >= 8) break;
        out.push(await shrink(f));
      }
      set({ photos: out });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t('Số km trên đồng hồ')} error={minKm !== undefined && value.odometerKm !== null && value.odometerKm < minKm ? t('Không được nhỏ hơn {km} km', { km: minKm }) : null}>
        <Input type="number" min={0} value={value.odometerKm ?? ''} onChange={(e) => set({ odometerKm: e.target.value === '' ? null : Math.max(0, Math.floor(Number(e.target.value))) })} />
      </Field>
      <Field label={t('Mức xăng / pin: {n}%', { n: value.fuelPct })}>
        <input type="range" min={0} max={100} step={5} className="mt-2 w-full accent-brand-600" value={value.fuelPct} onChange={(e) => set({ fuelPct: Number(e.target.value) })} />
      </Field>
      {allAccessories.length > 0 && (
        <Field label={t('Phụ kiện kèm xe')} className="sm:col-span-2">
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {allAccessories.map((a) => (
              <Checkbox key={a} checked={value.accessories.includes(a)} label={a} onChange={(v) => set({ accessories: v ? [...value.accessories, a] : value.accessories.filter((x) => x !== a) })} />
            ))}
          </div>
        </Field>
      )}
      <Field label={t('Tình trạng / vết trầy xước, hư hỏng')} className="sm:col-span-2">
        <Textarea rows={2} value={value.damageNote} placeholder={t('Ví dụ: trầy cản sau bên trái 5cm')} onChange={(e) => set({ damageNote: e.target.value })} />
      </Field>
      <Field label={t('Ảnh xe (tối đa 8 ảnh)')} className="sm:col-span-2">
        <div className="flex flex-wrap gap-2">
          {value.photos.map((p, i) => (
            <div key={i} className="relative">
              <img src={p} alt="" className="h-20 w-28 rounded object-cover" />
              <button type="button" className="absolute right-1 top-1 rounded bg-black/60 p-0.5 text-white" onClick={() => set({ photos: value.photos.filter((_, j) => j !== i) })} aria-label={t('Xóa ảnh')}>
                <X size={14} />
              </button>
            </div>
          ))}
          {value.photos.length < 8 && (
            <button type="button" disabled={busy} className="flex h-20 w-28 flex-col items-center justify-center rounded border-2 border-dashed border-slate-300 text-xs text-slate-500 hover:border-brand-500" onClick={() => fileRef.current?.click()}>
              <Camera size={20} />
              {busy ? t('Đang xử lý…') : t('Thêm ảnh')}
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={(e) => (void addPhotos(e.target.files), (e.target.value = ''))} />
        </div>
      </Field>
      <Field label={t('Người ký biên bản (khách)')}>
        <Input value={value.signedBy} onChange={(e) => set({ signedBy: e.target.value })} />
      </Field>
      <Field label={t('Ghi chú')}>
        <Input value={value.note} onChange={(e) => set({ note: e.target.value })} />
      </Field>
    </div>
  );
}
