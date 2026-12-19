// SPDX-License-Identifier: GPL-3.0-or-later
// Tạo đơn thuê: chọn thời gian → xem xe trống kèm báo giá (BR-02, BR-04) → chọn khách → báo giá hoặc đặt xe (BR-03).
import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router';
import { Plus, Search } from 'lucide-react';
import { ASSET_KINDS, DAY_MS } from '@carrental/shared';
import { api, errMsg, newIdemKey } from '../lib/api.ts';
import { dt, duration, kindLabel, km, money } from '../lib/format.ts';
import { toast } from '../lib/store.ts';
import { t, tMsg } from '../lib/i18n.ts';
import { Alert, Badge, Button, Card, Field, Input, MoneyInput, PageHeader, Select, Textarea, cx } from '../components/ui.tsx';
import { DateTimeInput, nextHalfHour } from '../components/DateTime.tsx';
import { BranchSelect } from './Rentals.tsx';
import { CustomerForm } from './Customers.tsx';

export default function RentalNew() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [sp] = useSearchParams();
  const initStart = Number(sp.get('startAt')) || nextHalfHour();
  const [startAt, setStartAt] = useState<number | null>(initStart);
  const [endAt, setEndAt] = useState<number | null>(Number(sp.get('endAt')) || initStart + DAY_MS);
  const [kind, setKind] = useState('');
  const [branchId, setBranchId] = useState('');
  const [assetId, setAssetId] = useState<string | null>(sp.get('assetId'));
  const [customer, setCustomer] = useState<any | null>(null);
  const [cq, setCq] = useState('');
  const [newCustomer, setNewCustomer] = useState(false);
  const [deposit, setDeposit] = useState<number | null>(null);
  const [discount, setDiscount] = useState<number | null>(0);
  const [discountReason, setDiscountReason] = useState('');
  const [pickupPlace, setPickupPlace] = useState('');
  const [returnPlace, setReturnPlace] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Một khóa cho một lần tạo: bấm hai lần không sinh hai đơn (BR-15)
  const [clientKey] = useState(newIdemKey);

  const validRange = !!startAt && !!endAt && endAt > startAt;
  const avail = useQuery({
    queryKey: ['availability', startAt, endAt, kind, branchId],
    queryFn: () => api.get<any[]>(`/availability?startAt=${startAt}&endAt=${endAt}${kind ? `&kind=${kind}` : ''}${branchId ? `&branchId=${branchId}` : ''}`),
    enabled: validRange,
  });
  const customers = useQuery({
    queryKey: ['customers', cq, 'pick'],
    queryFn: () => api.get<{ items: any[] }>(`/customers?q=${encodeURIComponent(cq)}&limit=8`),
    enabled: !customer,
  });
  const chosen = useMemo(() => avail.data?.find((a) => a.asset.id === assetId) ?? null, [avail.data, assetId]);
  const total = chosen ? chosen.quote.totalMinor - (discount ?? 0) : 0;

  const submit = async (quoteOnly: boolean) => {
    if (!chosen || !customer || !startAt || !endAt) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await api.post<{ id: string; code: string }>('/rentals', {
        assetId: chosen.asset.id,
        customerId: customer.id,
        startAt,
        endAt,
        quoteOnly,
        depositRequiredMinor: deposit ?? chosen.quote.depositMinor,
        discountMinor: discount ?? 0,
        discountReason: discountReason || null,
        pickupPlace: pickupPlace || null,
        returnPlace: returnPlace || null,
        note: note || null,
        clientKey,
      });
      toast(quoteOnly ? t('Đã lưu báo giá {code}', { code: r.code }) : t('Đã đặt xe, hợp đồng {code}', { code: r.code }));
      for (const k of ['rentals', 'calendar', 'dashboard', 'availability']) void qc.invalidateQueries({ queryKey: [k] });
      nav(`/rentals/${r.id}`);
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader title={t('Tạo đơn thuê')}>{t('Chọn thời gian thuê, hệ thống chỉ cho chọn xe còn trống trong khoảng đó.')}</PageHeader>
      <Card tour="rental-new-time" title={t('1. Thời gian thuê')}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t('Nhận xe lúc')}>
            <DateTimeInput value={startAt} onChange={(v) => (setStartAt(v), v && endAt && endAt <= v && setEndAt(v + DAY_MS))} />
          </Field>
          <Field label={t('Trả xe lúc')} hint={validRange ? duration(endAt! - startAt!) : undefined} error={startAt && endAt && endAt <= startAt ? t('Thời gian trả phải sau thời gian nhận') : null}>
            <DateTimeInput value={endAt} min={startAt ?? undefined} onChange={setEndAt} />
          </Field>
          <Field label={t('Loại phương tiện')}>
            <Select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">{t('Tất cả')}</option>
              {ASSET_KINDS.map((k) => (
                <option key={k} value={k}>
                  {kindLabel(k)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('Chi nhánh')}>
            <BranchSelect value={branchId} onChange={setBranchId} />
          </Field>
        </div>
      </Card>

      <Card tour="rental-new-assets" title={t('2. Chọn xe')}>
        {avail.isError && <Alert kind="error">{errMsg(avail.error)}</Alert>}
        {avail.data?.length === 0 && <div className="py-6 text-center text-slate-500">{t('Chưa có xe nào. Vào Xe & giấy tờ để thêm xe.')}</div>}
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {avail.data?.map((a) => {
            const sel = a.asset.id === assetId;
            return (
              <button
                key={a.asset.id}
                type="button"
                disabled={!a.available}
                onClick={() => (setAssetId(a.asset.id), setDeposit(null))}
                className={cx(
                  'rounded-lg border p-3 text-left text-sm transition',
                  sel ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-500' : 'border-slate-200 bg-white hover:border-brand-400',
                  !a.available && 'cursor-not-allowed opacity-60',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-base font-bold">{a.asset.plate}</div>
                    <div className="text-slate-600">
                      {a.asset.typeName} · {kindLabel(a.asset.kind)}
                      {a.asset.color ? ` · ${a.asset.color}` : ''}
                    </div>
                  </div>
                  {a.available ? <Badge color="green">{t('Trống')}</Badge> : <Badge color="red">{t('Đã kín lịch')}</Badge>}
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-lg font-bold text-brand-700">{money(a.quote.totalMinor)}</span>
                  <span className="text-xs text-slate-500">
                    {t('Cọc')} {money(a.quote.depositMinor)}
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  {priceText(a.quote)}
                  {a.quote.kmAllowance ? ` · ${t('miễn phí {km}', { km: km(a.quote.kmAllowance) })}` : ''}
                </div>
                {!a.available &&
                  a.conflicts.slice(0, 2).map((c: any) => (
                    <div key={c.holdId} className="mt-1 text-xs text-red-600">
                      {t('Trùng lịch')}: {c.label ?? ''} {dt(c.startAt)} → {dt(c.endAt)}
                    </div>
                  ))}
                {a.docProblems.length > 0 && (
                  <div className="mt-1 text-xs text-amber-700">
                    {a.docProblems.map((p: string) => (
                      <div key={p}>⚠ {tMsg(p)}</div>
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      <Card tour="rental-new-customer" title={t('3. Khách hàng')}>
        {customer ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-semibold">
                {customer.name} {customer.blacklisted && <Badge color="red">{t('Hạn chế')}</Badge>}
              </div>
              <div className="text-sm text-slate-500">
                {[customer.phone, customer.idNo && `${t('CCCD')} ${customer.idNo}`, customer.licenseNo && `${t('GPLX')} ${customer.licenseNo}${customer.licenseClass ? ` (${customer.licenseClass})` : ''}`].filter(Boolean).join(' · ')}
              </div>
              {customer.debtBalanceMinor > 0 && <div className="text-sm text-red-600">{t('Đang nợ {amount}', { amount: money(customer.debtBalanceMinor) })}</div>}
              {customer.licenseExpiry && startAt && customer.licenseExpiry < (endAt ?? startAt) && <div className="text-sm text-amber-700">{t('GPLX hết hạn trước khi trả xe')}</div>}
              {chosen?.asset.kind === 'car' && !customer.licenseNo && <div className="text-sm text-amber-700">{t('Khách chưa có số giấy phép lái xe')}</div>}
            </div>
            <Button variant="outline" onClick={() => setCustomer(null)}>
              {t('Đổi khách')}
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input className="pl-9" placeholder={t('Tìm theo tên, SĐT, CCCD, GPLX…')} value={cq} onChange={(e) => setCq(e.target.value)} />
              </div>
              <Button variant="outline" onClick={() => setNewCustomer(true)}>
                <Plus size={16} /> {t('Khách mới')}
              </Button>
            </div>
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {customers.data?.items.map((c) => (
                <button key={c.id} type="button" className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => setCustomer(c)}>
                  <span>
                    <span className="font-semibold">{c.name}</span> <span className="text-slate-500">{c.phone}</span>
                  </span>
                  <span className="text-xs text-slate-500">{c.idNo}</span>
                </button>
              ))}
              {customers.data?.items.length === 0 && <div className="px-3 py-4 text-center text-sm text-slate-500">{t('Không tìm thấy khách hàng')}</div>}
            </div>
          </div>
        )}
      </Card>

      <Card tour="rental-new-terms" title={t('4. Tiền cọc, giảm giá, giao nhận')}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t('Tiền cọc yêu cầu')}>
            <MoneyInput value={deposit ?? chosen?.quote.depositMinor ?? 0} onChange={setDeposit} />
          </Field>
          <Field label={t('Giảm giá')}>
            <MoneyInput value={discount} onChange={setDiscount} />
          </Field>
          <Field label={t('Lý do giảm giá')} className="lg:col-span-2">
            <Input value={discountReason} disabled={!discount} onChange={(e) => setDiscountReason(e.target.value)} />
          </Field>
          <Field label={t('Nơi giao xe')} className="sm:col-span-2">
            <Input value={pickupPlace} placeholder={t('Tại cửa hàng')} onChange={(e) => setPickupPlace(e.target.value)} />
          </Field>
          <Field label={t('Nơi nhận lại xe')} className="sm:col-span-2">
            <Input value={returnPlace} placeholder={t('Tại cửa hàng')} onChange={(e) => setReturnPlace(e.target.value)} />
          </Field>
          <Field label={t('Ghi chú')} className="sm:col-span-2 lg:col-span-4">
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      </Card>

      <Card tour="rental-new-submit">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            {chosen ? (
              <>
                <div className="text-sm text-slate-500">
                  {chosen.asset.plate} · {dt(startAt)} → {dt(endAt)}
                </div>
                <div className="text-2xl font-bold">{money(total)}</div>
                <div className="text-sm text-slate-500">
                  {t('Cọc')} {money(deposit ?? chosen.quote.depositMinor)}
                </div>
              </>
            ) : (
              <div className="text-slate-500">{t('Chọn xe và khách hàng để tạo đơn.')}</div>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" disabled={!chosen || !customer} loading={busy} onClick={() => void submit(true)}>
              {t('Lưu báo giá')}
            </Button>
            <Button disabled={!chosen || !customer || !chosen.available} loading={busy} onClick={() => void submit(false)}>
              {t('Đặt xe (giữ lịch)')}
            </Button>
          </div>
        </div>
        {err && (
          <div className="mt-3">
            <Alert kind="error">{err}</Alert>
          </div>
        )}
      </Card>
      {newCustomer && <CustomerForm customer={null} onClose={() => setNewCustomer(false)} onSaved={(c) => setCustomer(c)} />}
    </div>
  );
}

export function priceText(p: { weeks: number; days: number; extraHours: number }): string {
  const parts: string[] = [];
  if (p.weeks) parts.push(t('{n} tuần', { n: p.weeks }));
  if (p.days) parts.push(t('{n} ngày', { n: p.days }));
  if (p.extraHours) parts.push(t('{n} giờ', { n: p.extraHours }));
  return parts.join(' + ');
}
