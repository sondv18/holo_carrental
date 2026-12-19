// SPDX-License-Identifier: GPL-3.0-or-later
// Loại xe & bảng giá: giá giờ / ngày / tuần, cọc, km miễn phí, phí vượt km, phí trễ, phí xăng (BR-04..07).
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { ASSET_KINDS } from '@carrental/shared';
import { api, errMsg } from '../lib/api.ts';
import { kindLabel, money } from '../lib/format.ts';
import { toast, useApp } from '../lib/store.ts';
import { t } from '../lib/i18n.ts';
import { Alert, Badge, Button, Checkbox, Field, Input, Modal, MoneyInput, PageHeader, Select, Table } from '../components/ui.tsx';

export default function AssetTypes() {
  const can = useApp((s) => s.can);
  const list = useQuery({ queryKey: ['asset-types'], queryFn: () => api.get<any[]>('/asset-types') });
  const [edit, setEdit] = useState<any | null>(null);
  return (
    <div className="space-y-4">
      <PageHeader
        title={t('Loại xe & bảng giá')}
        actions={
          can('assets.write') && (
            <Button data-tour="asset-types-add" onClick={() => setEdit({})}>
              <Plus size={16} /> {t('Thêm loại xe')}
            </Button>
          )
        }
      >
        {t('Giá thuê tính theo tuần → ngày → giờ, làm tròn lên theo giờ. Giờ lẻ không vượt giá một ngày.')}
      </PageHeader>
      <Table
        tour="asset-types-list"
        rows={list.data ?? []}
        rowKey={(r) => r.id}
        onRow={can('assets.write') ? (r) => setEdit(r) : undefined}
        columns={[
          {
            key: 'n',
            header: t('Loại xe'),
            render: (r) => (
              <span>
                <span className="font-semibold">{r.name}</span> {!r.active && <Badge color="red">{t('Ngừng cho thuê')}</Badge>}
              </span>
            ),
          },
          { key: 'k', header: t('Phân loại'), render: (r) => `${kindLabel(r.kind)}${r.seats ? ` · ${t('{n} chỗ', { n: r.seats })}` : ''}` },
          { key: 'h', header: t('Giá giờ'), align: 'right', render: (r) => (r.rateHourMinor === null ? '—' : money(r.rateHourMinor)) },
          { key: 'd', header: t('Giá ngày'), align: 'right', render: (r) => money(r.rateDayMinor) },
          { key: 'w', header: t('Giá tuần'), align: 'right', render: (r) => (r.rateWeekMinor === null ? '—' : money(r.rateWeekMinor)) },
          { key: 'c', header: t('Cọc'), align: 'right', render: (r) => money(r.depositMinor) },
          { key: 'km', header: t('Km / ngày'), align: 'right', render: (r) => (r.kmPerDay === null ? t('Không giới hạn') : r.kmPerDay) },
          { key: 'a', header: t('Số xe'), align: 'right', render: (r) => r.assetCount },
        ]}
      />
      {edit && <TypeForm type={edit.id ? edit : null} onClose={() => setEdit(null)} />}
    </div>
  );
}

function TypeForm({ type, onClose }: { type: any | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(type?.name ?? '');
  const [kind, setKind] = useState(type?.kind ?? 'car');
  const [seats, setSeats] = useState(type?.seats ? String(type.seats) : '');
  const [transmission, setTransmission] = useState(type?.transmission ?? '');
  const [fuel, setFuel] = useState(type?.fuel ?? 'gasoline');
  const [licenseClass, setLicenseClass] = useState(type?.licenseClass ?? '');
  const [rateHour, setRateHour] = useState<number | null>(type?.rateHourMinor ?? null);
  const [rateDay, setRateDay] = useState<number | null>(type?.rateDayMinor ?? null);
  const [rateWeek, setRateWeek] = useState<number | null>(type?.rateWeekMinor ?? null);
  const [deposit, setDeposit] = useState<number | null>(type?.depositMinor ?? 0);
  const [kmPerDay, setKmPerDay] = useState(type ? (type.kmPerDay === null ? '' : String(type.kmPerDay)) : '300');
  const [extraKm, setExtraKm] = useState<number | null>(type?.extraKmFeeMinor ?? 0);
  const [lateHour, setLateHour] = useState<number | null>(type?.lateHourFeeMinor ?? null);
  const [fuelPct, setFuelPct] = useState<number | null>(type?.fuelFeePerPctMinor ?? 0);
  const [accessories, setAccessories] = useState((type?.accessories ?? []).join(', '));
  const [active, setActive] = useState(type?.active ?? true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const body = {
        name,
        kind,
        seats: seats ? Number(seats) : null,
        transmission: transmission || null,
        fuel: fuel || null,
        licenseClass: licenseClass || null,
        rateHourMinor: rateHour || null,
        rateDayMinor: rateDay ?? 0,
        rateWeekMinor: rateWeek || null,
        depositMinor: deposit ?? 0,
        kmPerDay: kmPerDay.trim() === '' ? null : Math.max(0, Math.floor(Number(kmPerDay))),
        extraKmFeeMinor: extraKm ?? 0,
        lateHourFeeMinor: lateHour || null,
        fuelFeePerPctMinor: fuelPct ?? 0,
        accessories: accessories
          .split(',')
          .map((s: string) => s.trim())
          .filter(Boolean),
        active,
      };
      if (type) await api.put(`/asset-types/${type.id}`, body);
      else await api.post('/asset-types', body);
      toast(t('Đã lưu loại xe'));
      void qc.invalidateQueries({ queryKey: ['asset-types'] });
      onClose();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      tour="asset-type-form"
      open
      size="lg"
      onClose={onClose}
      title={type ? t('Sửa loại xe') : t('Thêm loại xe')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('Đóng')}
          </Button>
          <Button loading={busy} onClick={() => void save()}>
            {t('Lưu')}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label={t('Tên loại xe')} className="sm:col-span-2">
          <Input autoFocus value={name} placeholder="Toyota Vios 2022 số tự động" onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t('Phân loại')}>
          <Select value={kind} onChange={(e) => setKind(e.target.value)}>
            {ASSET_KINDS.map((k) => (
              <option key={k} value={k}>
                {kindLabel(k)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Số chỗ')}>
          <Input inputMode="numeric" value={seats} onChange={(e) => setSeats(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field label={t('Hộp số')}>
          <Select value={transmission} onChange={(e) => setTransmission(e.target.value)}>
            <option value="">—</option>
            <option value="auto">{t('Số tự động')}</option>
            <option value="manual">{t('Số sàn')}</option>
          </Select>
        </Field>
        <Field label={t('Nhiên liệu')}>
          <Select value={fuel} onChange={(e) => setFuel(e.target.value)}>
            <option value="gasoline">{t('Xăng')}</option>
            <option value="diesel">{t('Dầu')}</option>
            <option value="electric">{t('Điện')}</option>
            <option value="hybrid">{t('Hybrid')}</option>
          </Select>
        </Field>
        <Field label={t('Hạng GPLX yêu cầu')}>
          <Input value={licenseClass} placeholder="B, A1…" onChange={(e) => setLicenseClass(e.target.value)} />
        </Field>
        <Field label={t('Giá giờ (để trống = không thuê giờ)')}>
          <MoneyInput value={rateHour} onChange={setRateHour} />
        </Field>
        <Field label={t('Giá ngày (24 giờ)')}>
          <MoneyInput value={rateDay} onChange={setRateDay} />
        </Field>
        <Field label={t('Giá tuần (để trống = không có)')}>
          <MoneyInput value={rateWeek} onChange={setRateWeek} />
        </Field>
        <Field label={t('Tiền cọc mặc định')}>
          <MoneyInput value={deposit} onChange={setDeposit} />
        </Field>
        <Field label={t('Km miễn phí mỗi ngày (trống = không giới hạn)')}>
          <Input inputMode="numeric" value={kmPerDay} onChange={(e) => setKmPerDay(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field label={t('Phí mỗi km vượt')}>
          <MoneyInput value={extraKm} onChange={setExtraKm} />
        </Field>
        <Field label={t('Phí trễ mỗi giờ (trống = theo giá giờ)')}>
          <MoneyInput value={lateHour} onChange={setLateHour} />
        </Field>
        <Field label={t('Phí xăng thiếu mỗi 1%')}>
          <MoneyInput value={fuelPct} onChange={setFuelPct} />
        </Field>
        <Field label={t('Phụ kiện kèm xe (cách nhau dấu phẩy)')} className="sm:col-span-2 lg:col-span-3">
          <Input value={accessories} placeholder="Lốp dự phòng, Bộ đồ nghề, Mũ bảo hiểm" onChange={(e) => setAccessories(e.target.value)} />
        </Field>
        <div className="sm:col-span-2 lg:col-span-3">
          <Checkbox checked={active} onChange={setActive} label={t('Đang cho thuê')} />
        </div>
      </div>
      {err && (
        <div className="mt-3">
          <Alert kind="error">{err}</Alert>
        </div>
      )}
    </Modal>
  );
}
