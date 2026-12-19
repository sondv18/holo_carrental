// SPDX-License-Identifier: GPL-3.0-or-later
// Chi tiết đơn thuê: vòng đời báo giá → đặt xe → giao xe → nhận lại → quyết toán, cùng tiền cọc, giấy tờ giữ, phụ phí, nhật ký.
import { useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { ArrowLeft, Printer } from 'lucide-react';
import { COLLATERAL_KINDS, extraKm, fuelFee, lateFee, rentalPrice } from '@carrental/shared';
import { api, errMsg, newIdemKey } from '../lib/api.ts';
import { chargeLabel, collateralLabel, dt, duration, km, methodLabel, money, paymentKindLabel } from '../lib/format.ts';
import { printRental } from '../lib/print.ts';
import { toast, useApp } from '../lib/store.ts';
import { t, tMsg } from '../lib/i18n.ts';
import { Alert, Badge, Button, Card, Checkbox, Field, Input, Loading, Modal, MoneyInput, Select, Table, Tabs } from '../components/ui.tsx';
import { DateTimeInput } from '../components/DateTime.tsx';
import { InspectionForm, inspectionBody, newInspection, type InspectionValue } from '../components/Inspection.tsx';
import { QrImage } from '../components/QrImage.tsx';
import { confirmDialog } from '../components/dialogs.tsx';
import { StatusBadge } from './Rentals.tsx';
import { priceText } from './RentalNew.tsx';

type Dlg = null | 'edit' | 'cancel' | 'handover' | 'return' | 'extend' | 'swap' | 'incident' | 'charge' | 'payment' | 'settle' | 'collateral';

export default function RentalDetail() {
  const { id } = useParams();
  const qc = useQueryClient();
  const can = useApp((s) => s.can);
  const q = useQuery({ queryKey: ['rental', id], queryFn: () => api.get<any>(`/rentals/${id}`) });
  const [dlg, setDlg] = useState<Dlg>(null);
  const [payKind, setPayKind] = useState<'deposit' | 'payment' | 'deposit_refund' | 'refund'>('deposit');
  const [tab, setTab] = useState<'money' | 'inspections' | 'events'>('money');
  const r = q.data;
  const refresh = () => {
    for (const k of ['rental', 'rentals', 'calendar', 'dashboard', 'availability', 'assets', 'shift-current']) void qc.invalidateQueries({ queryKey: [k] });
  };
  const done = (msg: string) => {
    toast(msg);
    setDlg(null);
    refresh();
  };
  if (q.isLoading) return <Loading />;
  if (q.isError || !r) return <Alert kind="error">{errMsg(q.error)}</Alert>;

  const m = r.money;
  const st = r.status as string;
  const openCollaterals = r.collaterals.filter((c: any) => !c.returnedAt);
  const pay = (k: typeof payKind) => (setPayKind(k), setDlg('payment'));
  const confirmQuote = async () => {
    try {
      await api.post(`/rentals/${r.id}/confirm`);
      done(t('Đã xác nhận đặt xe'));
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const returnCollateral = async (c: any) => {
    if (!(await confirmDialog(t('Trả giấy tờ cho khách'), `${collateralLabel(c.kind)}: ${c.description}`))) return;
    try {
      await api.post(`/rentals/${r.id}/collaterals/${c.id}/return`);
      done(t('Đã ghi nhận trả giấy tờ'));
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const voidCharge = async (c: any) => {
    const reason = window.prompt(t('Lý do hủy phụ phí'));
    if (!reason || reason.trim().length < 3) return;
    try {
      await api.post(`/rentals/${r.id}/charges/${c.id}/void`, { reason });
      done(t('Đã hủy phụ phí'));
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Link to="/rentals" className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label={t('Quay lại')}>
            <ArrowLeft size={20} />
          </Link>
          <h1 className="font-mono text-xl font-bold">{r.code}</h1>
          <StatusBadge status={st} overdue={r.overdue} />
          {r.overdue && <span className="text-sm text-red-600">{t('Quá hạn {d}', { d: duration(Date.now() - r.endAt) })}</span>}
        </div>
        <div data-tour="rental-actions" className="flex flex-wrap gap-2">
          {st === 'quote' && can('rentals.create') && <Button onClick={() => void confirmQuote()}>{t('Xác nhận đặt xe')}</Button>}
          {st === 'reserved' && can('rentals.handover') && <Button onClick={() => setDlg('handover')}>{t('Giao xe')}</Button>}
          {st === 'active' && can('rentals.return') && <Button onClick={() => setDlg('return')}>{t('Nhận lại xe')}</Button>}
          {st === 'returned' && can('rentals.return') && <Button onClick={() => setDlg('settle')}>{t('Quyết toán & đóng đơn')}</Button>}
          {['quote', 'reserved'].includes(st) && can('rentals.create') && (
            <Button variant="outline" onClick={() => setDlg('edit')}>
              {t('Sửa đơn')}
            </Button>
          )}
          {st === 'active' && can('rentals.create') && (
            <Button variant="outline" onClick={() => setDlg('extend')}>
              {t('Gia hạn')}
            </Button>
          )}
          {st === 'active' && can('rentals.handover') && (
            <>
              <Button variant="outline" onClick={() => setDlg('swap')}>
                {t('Đổi xe')}
              </Button>
              <Button variant="outline" onClick={() => setDlg('incident')}>
                {t('Báo sự cố')}
              </Button>
            </>
          )}
          {['quote', 'reserved'].includes(st) && can('rentals.create') && (
            <Button variant="danger" onClick={() => setDlg('cancel')}>
              {t('Hủy đơn')}
            </Button>
          )}
          <Button variant="outline" onClick={() => void printRental(r.id, 'contract')}>
            <Printer size={16} /> {st === 'quote' ? t('In báo giá') : t('In hợp đồng')}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title={t('Khách hàng')}>
          <Info label={t('Họ tên')}>
            <span className="font-semibold">{r.customer.name}</span> {r.customer.blacklisted && <Badge color="red">{t('Hạn chế')}</Badge>}
          </Info>
          <Info label={t('Điện thoại')}>{r.customer.phone ?? '—'}</Info>
          <Info label={t('CCCD / hộ chiếu')}>{r.customer.idNo ?? '—'}</Info>
          <Info label={t('GPLX')}>{r.customer.licenseNo ? `${r.customer.licenseNo}${r.customer.licenseClass ? ` (${r.customer.licenseClass})` : ''}` : '—'}</Info>
          {r.customer.debtBalanceMinor > 0 && (
            <Info label={t('Công nợ')}>
              <span className="text-red-600">{money(r.customer.debtBalanceMinor)}</span>
            </Info>
          )}
        </Card>
        <Card title={t('Xe')}>
          <Info label={t('Biển số')}>
            <Link to={`/assets?id=${r.asset.id}`} className="font-mono font-semibold text-brand-700 hover:underline">
              {r.asset.plate}
            </Link>
          </Info>
          <Info label={t('Loại xe')}>{r.asset.typeName}</Info>
          <Info label={t('Km hiện tại')}>{km(r.asset.odometerKm)}</Info>
          <Info label={t('Chi nhánh')}>{r.branch.name}</Info>
          {r.segments.length > 1 && <Info label={t('Đã đổi xe')}>{r.segments.map((s: any) => s.plate).join(' → ')}</Info>}
        </Card>
        <Card title={t('Thời gian')}>
          <Info label={t('Nhận xe (hợp đồng)')}>{dt(r.startAt)}</Info>
          <Info label={t('Trả xe (hợp đồng)')}>{dt(r.endAt)}</Info>
          <Info label={t('Thời lượng')}>
            {duration(r.endAt - r.startAt)} · {priceText(r.price)}
          </Info>
          {r.actualStartAt && <Info label={t('Giao xe thực tế')}>{dt(r.actualStartAt)}</Info>}
          {r.actualEndAt && <Info label={t('Nhận lại thực tế')}>{dt(r.actualEndAt)}</Info>}
          {r.pickupPlace && <Info label={t('Nơi giao')}>{r.pickupPlace}</Info>}
          {r.returnPlace && <Info label={t('Nơi nhận lại')}>{r.returnPlace}</Info>}
        </Card>
      </div>

      {st === 'cancelled' && <Alert kind="warn">{t('Đơn đã hủy. Lý do: {reason}', { reason: r.cancelReason ?? '' })}</Alert>}
      {r.note && <Alert kind="info">{r.note}</Alert>}

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        <MoneyBox label={t('Tiền thuê')} value={m.baseMinor} />
        <MoneyBox label={t('Phụ phí')} value={m.chargesMinor} />
        <MoneyBox label={t('Giảm giá')} value={m.discountMinor ? -m.discountMinor : 0} sub={r.discountReason} />
        <MoneyBox label={t('Đã thanh toán')} value={m.paidMinor} />
        <MoneyBox label={t('Còn phải thu')} value={m.balanceMinor} strong={m.balanceMinor > 0} bold />
      </div>
      <div data-tour="rental-payments" className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        <MoneyBox label={t('Cọc yêu cầu')} value={r.depositRequiredMinor} />
        <MoneyBox label={t('Cọc đang giữ')} value={m.depositHeldMinor} strong={m.depositHeldMinor < r.depositRequiredMinor && ['reserved', 'active'].includes(st)} />
        <div className="col-span-2 flex flex-wrap items-center gap-2 lg:col-span-3">
          {!['cancelled', 'closed'].includes(st) && can('payments.collect') && (
            <>
              <Button size="sm" variant="outline" onClick={() => pay('deposit')}>
                {t('Thu cọc')}
              </Button>
              <Button size="sm" variant="outline" onClick={() => pay('payment')}>
                {t('Thu tiền')}
              </Button>
            </>
          )}
          {m.depositHeldMinor > 0 && can('payments.refund') && st !== 'active' && (
            <Button size="sm" variant="outline" onClick={() => pay('deposit_refund')}>
              {t('Hoàn cọc')}
            </Button>
          )}
          {m.balanceMinor < 0 && can('payments.refund') && (
            <Button size="sm" variant="outline" onClick={() => pay('refund')}>
              {t('Hoàn tiền thừa')}
            </Button>
          )}
          {['reserved', 'active', 'returned'].includes(st) && can('rentals.create') && (
            <Button size="sm" variant="outline" onClick={() => setDlg('collateral')}>
              {t('Nhận giấy tờ giữ')}
            </Button>
          )}
          {['active', 'returned'].includes(st) && can('rentals.return') && (
            <Button size="sm" variant="outline" onClick={() => setDlg('charge')}>
              {t('Thêm phụ phí')}
            </Button>
          )}
          {st === 'closed' && can('rentals.adjust') && (
            <Button size="sm" variant="outline" onClick={() => setDlg('charge')}>
              {t('Điều chỉnh sau quyết toán')}
            </Button>
          )}
        </div>
      </div>

      {openCollaterals.length > 0 && (
        <Alert kind="warn">
          <div className="font-semibold">{t('Đang giữ giấy tờ của khách')}</div>
          {openCollaterals.map((c: any) => (
            <div key={c.id} className="flex items-center justify-between gap-2">
              <span>
                {collateralLabel(c.kind)}: {c.description} ({dt(c.receivedAt)})
              </span>
              {can('rentals.return') && (
                <Button size="sm" variant="outline" onClick={() => void returnCollateral(c)}>
                  {t('Trả cho khách')}
                </Button>
              )}
            </div>
          ))}
        </Alert>
      )}

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: 'money', label: t('Tiền & phụ phí') },
          { value: 'inspections', label: t('Biên bản giao / nhận ({n})', { n: r.inspections.length }) },
          { value: 'events', label: t('Nhật ký ({n})', { n: r.events.length }) },
        ]}
      />
      {tab === 'money' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title={t('Phụ phí')}>
            <Table
              rows={r.charges}
              rowKey={(c: any) => c.id}
              empty={t('Chưa có phụ phí')}
              columns={[
                {
                  key: 'k',
                  header: t('Khoản'),
                  render: (c: any) => (
                    <div className={c.voidedAt ? 'text-slate-400 line-through' : ''}>
                      <div className="font-semibold">{chargeLabel(c.kind)}</div>
                      <div className="text-xs">{c.description}</div>
                      {c.reason && <div className="text-xs text-slate-500">{t('Lý do')}: {c.reason}</div>}
                      {c.voidedAt && <div className="text-xs text-red-600 no-underline">{t('Đã hủy: {reason}', { reason: c.voidReason ?? '' })}</div>}
                    </div>
                  ),
                },
                { key: 'a', header: t('Số tiền'), align: 'right', render: (c: any) => money(c.amountMinor) },
                {
                  key: 'x',
                  header: '',
                  render: (c: any) =>
                    !c.voidedAt && ['active', 'returned'].includes(st) && can('rentals.return') ? (
                      <Button size="sm" variant="ghost" onClick={() => void voidCharge(c)}>
                        {t('Hủy')}
                      </Button>
                    ) : null,
                },
              ]}
            />
          </Card>
          <Card title={t('Phiếu thu / chi')}>
            <Table
              rows={r.payments}
              rowKey={(p: any) => p.id}
              empty={t('Chưa có phiếu thu chi')}
              columns={[
                {
                  key: 'k',
                  header: t('Phiếu'),
                  render: (p: any) => (
                    <div>
                      <div className="font-semibold">{paymentKindLabel(p.kind)}</div>
                      <div className="text-xs text-slate-500">
                        {p.docNo} · {dt(p.createdAt)} · {p.createdBy}
                      </div>
                    </div>
                  ),
                },
                { key: 'm', header: t('Hình thức'), render: (p: any) => (p.method === 'internal' ? t('Nội bộ') : methodLabel(p.method)) },
                { key: 'a', header: t('Số tiền'), align: 'right', render: (p: any) => <span className={['deposit_refund', 'refund'].includes(p.kind) ? 'text-red-600' : ''}>{money(p.amountMinor)}</span> },
              ]}
            />
          </Card>
        </div>
      )}
      {tab === 'inspections' && (
        <div className="space-y-3">
          {r.inspections.length === 0 && <div className="py-6 text-center text-slate-500">{t('Chưa có biên bản giao / nhận xe')}</div>}
          {r.inspections.map((i: any) => (
            <Card
              key={i.id}
              title={`${i.kind === 'handover' ? t('Biên bản giao xe') : t('Biên bản nhận lại xe')} · ${i.plate} · ${dt(i.at)}`}
              actions={
                <Button size="sm" variant="outline" onClick={() => void printRental(r.id, i.kind)}>
                  <Printer size={14} /> {t('In')}
                </Button>
              }
            >
              <div className="grid gap-x-6 sm:grid-cols-2">
                <Info label={t('Số km')}>{km(i.odometerKm)}</Info>
                <Info label={t('Xăng / pin')}>{i.fuelPct}%</Info>
                <Info label={t('Phụ kiện')}>{i.accessories.join(', ') || '—'}</Info>
                <Info label={t('Tình trạng')}>{i.damageNote ?? t('Bình thường')}</Info>
                <Info label={t('Khách ký')}>{i.signedBy ?? '—'}</Info>
                <Info label={t('Nhân viên')}>{i.createdBy ?? '—'}</Info>
              </div>
              {i.note && <div className="mt-2 text-sm text-slate-600">{i.note}</div>}
              {i.photoIds.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {i.photoIds.map((p: string) => (
                    <a key={p} href={`/api/v1/photos/${p}`} target="_blank" rel="noreferrer">
                      <img src={`/api/v1/photos/${p}`} alt="" className="h-24 w-32 rounded object-cover" loading="lazy" />
                    </a>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
      {tab === 'events' && (
        <Card>
          <ol className="space-y-2 text-sm">
            {r.events.map((e: any) => (
              <li key={e.id} className="flex gap-3">
                <span className="w-36 shrink-0 text-slate-500">{dt(e.createdAt)}</span>
                <span className="flex-1">{tMsg(e.message)}</span>
                <span className="shrink-0 text-slate-500">{e.createdBy ?? ''}</span>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {dlg === 'edit' && <EditDialog r={r} onClose={() => setDlg(null)} onDone={() => done(t('Đã cập nhật đơn'))} />}
      {dlg === 'cancel' && <CancelDialog r={r} onClose={() => setDlg(null)} onDone={() => done(t('Đã hủy đơn'))} />}
      {dlg === 'handover' && <HandoverDialog r={r} onClose={() => setDlg(null)} onDone={() => done(t('Đã giao xe'))} />}
      {dlg === 'return' && <ReturnDialog r={r} onClose={() => setDlg(null)} onDone={() => done(t('Đã nhận lại xe'))} />}
      {dlg === 'extend' && <ExtendDialog r={r} onClose={() => setDlg(null)} onDone={() => done(t('Đã gia hạn'))} />}
      {dlg === 'swap' && <SwapDialog r={r} onClose={() => setDlg(null)} onDone={() => done(t('Đã đổi xe'))} />}
      {dlg === 'incident' && <IncidentDialog r={r} onClose={() => setDlg(null)} onDone={() => done(t('Đã ghi nhận sự cố'))} />}
      {dlg === 'charge' && <ChargeDialog r={r} onClose={() => setDlg(null)} onDone={() => done(t('Đã thêm phụ phí'))} />}
      {dlg === 'payment' && <PaymentDialog r={r} kind={payKind} onClose={() => setDlg(null)} onDone={() => done(t('Đã lập phiếu'))} />}
      {dlg === 'settle' && <SettleDialog r={r} onClose={() => setDlg(null)} onDone={() => done(t('Đã quyết toán, đơn đã đóng'))} />}
      {dlg === 'collateral' && <CollateralDialog r={r} onClose={() => setDlg(null)} onDone={() => done(t('Đã ghi nhận giấy tờ giữ'))} />}
    </div>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 py-0.5 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-right">{children}</span>
    </div>
  );
}

function MoneyBox({ label, value, sub, strong, bold }: { label: string; value: number; sub?: string | null; strong?: boolean; bold?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={strong ? 'text-lg font-bold text-red-600' : bold ? 'text-lg font-bold' : 'text-lg font-semibold'}>{money(value)}</div>
      {sub && <div className="truncate text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

/** Khung hộp thoại thao tác: nút xác nhận + hiển thị lỗi. */
function ActionModal({ title, onClose, onSubmit, okText, children, size = 'md', disabled }: { title: string; onClose: () => void; onSubmit: () => Promise<void>; okText: string; children: ReactNode; size?: 'md' | 'lg' | 'xl'; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setErr(null);
    try {
      await onSubmit();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      size={size}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('Đóng')}
          </Button>
          <Button loading={busy} disabled={disabled} onClick={() => void run()}>
            {okText}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {children}
        {err && <Alert kind="error">{err}</Alert>}
      </div>
    </Modal>
  );
}

type DlgProps = { r: any; onClose: () => void; onDone: () => void };

function EditDialog({ r, onClose, onDone }: DlgProps) {
  const [startAt, setStartAt] = useState<number | null>(r.startAt);
  const [endAt, setEndAt] = useState<number | null>(r.endAt);
  const [deposit, setDeposit] = useState<number | null>(r.depositRequiredMinor);
  const [discount, setDiscount] = useState<number | null>(r.money.discountMinor);
  const [discountReason, setDiscountReason] = useState(r.discountReason ?? '');
  const [pickupPlace, setPickupPlace] = useState(r.pickupPlace ?? '');
  const [returnPlace, setReturnPlace] = useState(r.returnPlace ?? '');
  const [note, setNote] = useState(r.note ?? '');
  const [reason, setReason] = useState('');
  return (
    <ActionModal
      title={t('Sửa đơn {code}', { code: r.code })}
      okText={t('Lưu')}
      onClose={onClose}
      size="lg"
      onSubmit={async () => {
        await api.patch(`/rentals/${r.id}`, {
          startAt: startAt ?? undefined,
          endAt: endAt ?? undefined,
          depositRequiredMinor: deposit ?? 0,
          discountMinor: discount ?? 0,
          discountReason: discountReason || null,
          pickupPlace: pickupPlace || null,
          returnPlace: returnPlace || null,
          note: note || null,
          reason: reason || null,
        });
        onDone();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Nhận xe lúc')}>
          <DateTimeInput value={startAt} onChange={setStartAt} />
        </Field>
        <Field label={t('Trả xe lúc')}>
          <DateTimeInput value={endAt} onChange={setEndAt} />
        </Field>
        <Field label={t('Tiền cọc yêu cầu')}>
          <MoneyInput value={deposit} onChange={setDeposit} />
        </Field>
        <Field label={t('Giảm giá')}>
          <MoneyInput value={discount} onChange={setDiscount} />
        </Field>
        <Field label={t('Lý do giảm giá')} className="sm:col-span-2">
          <Input value={discountReason} onChange={(e) => setDiscountReason(e.target.value)} />
        </Field>
        <Field label={t('Nơi giao xe')}>
          <Input value={pickupPlace} onChange={(e) => setPickupPlace(e.target.value)} />
        </Field>
        <Field label={t('Nơi nhận lại xe')}>
          <Input value={returnPlace} onChange={(e) => setReturnPlace(e.target.value)} />
        </Field>
        <Field label={t('Ghi chú')} className="sm:col-span-2">
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {r.status !== 'quote' && (
          <Field label={t('Lý do sửa đơn (bắt buộc)')} className="sm:col-span-2">
            <Input value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        )}
      </div>
    </ActionModal>
  );
}

function CancelDialog({ r, onClose, onDone }: DlgProps) {
  const [reason, setReason] = useState('');
  return (
    <ActionModal
      title={t('Hủy đơn {code}', { code: r.code })}
      okText={t('Hủy đơn')}
      onClose={onClose}
      disabled={reason.trim().length < 3}
      onSubmit={async () => {
        await api.post(`/rentals/${r.id}/cancel`, { reason });
        onDone();
      }}
    >
      {r.money.depositHeldMinor > 0 && <Alert kind="warn">{t('Đơn đang giữ cọc {amount}. Hãy hoàn cọc trước khi hủy.', { amount: money(r.money.depositHeldMinor) })}</Alert>}
      <Field label={t('Lý do hủy')}>
        <Input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </ActionModal>
  );
}

function HandoverDialog({ r, onClose, onDone }: DlgProps) {
  const checks = useQuery({ queryKey: ['handover-checks', r.id], queryFn: () => api.get<{ problems: string[]; depositShortMinor: number }>(`/rentals/${r.id}/handover-checks`) });
  const [v, setV] = useState<InspectionValue>(() => newInspection(r.asset.odometerKm, r.asset.fuelPct, r.asset.accessories, r.customer.name));
  const [docsVerified, setDocsVerified] = useState(false);
  const [clientKey] = useState(newIdemKey);
  return (
    <ActionModal
      title={t('Giao xe {plate} cho khách', { plate: r.asset.plate })}
      okText={t('Xác nhận giao xe')}
      size="lg"
      onClose={onClose}
      disabled={!docsVerified || v.odometerKm === null}
      onSubmit={async () => {
        await api.post(`/rentals/${r.id}/handover`, { ...inspectionBody(v), docsVerified, clientKey });
        onDone();
      }}
    >
      {checks.data && checks.data.problems.length > 0 && (
        <Alert kind="warn">
          <div className="font-semibold">{t('Chưa đủ điều kiện giao xe (cần quản lý duyệt nếu vẫn giao):')}</div>
          <ul className="ml-4 list-disc">
            {checks.data.problems.map((p) => (
              <li key={p}>{tMsg(p)}</li>
            ))}
          </ul>
        </Alert>
      )}
      <Checkbox checked={docsVerified} onChange={setDocsVerified} label={t('Đã kiểm tra bản gốc CCCD / hộ chiếu và giấy phép lái xe của khách')} />
      <InspectionForm value={v} onChange={setV} allAccessories={r.asset.accessories} />
    </ActionModal>
  );
}

function ReturnDialog({ r, onClose, onDone }: DlgProps) {
  const seg = r.segments.find((s: any) => s.endAt === null) ?? r.segments[r.segments.length - 1];
  const [v, setV] = useState<InspectionValue>(() => newInspection(r.asset.odometerKm, r.asset.fuelPct, r.asset.accessories, r.customer.name));
  const [damage, setDamage] = useState<number | null>(0);
  const [cleaning, setCleaning] = useState<number | null>(0);
  const [needsMaintenance, setNeedsMaintenance] = useState(false);
  const [clientKey] = useState(newIdemKey);
  // Ước tính phụ phí tự động (máy chủ tính lại khi xác nhận)
  const now = Date.now();
  const rate = { rateHourMinor: r.rates.rateHourMinor, rateDayMinor: r.rates.rateDayMinor, rateWeekMinor: r.rates.rateWeekMinor };
  const late = lateFee(r.endAt, now, rate, r.rates.lateHourFeeMinor, r.rates.graceMinutes);
  const prevKm = r.segments.filter((s: any) => s !== seg).reduce((a: number, s: any) => a + ((s.endKm ?? s.startKm) - s.startKm), 0);
  const driven = prevKm + Math.max(0, (v.odometerKm ?? seg.startKm) - seg.startKm);
  const billedDays = rentalPrice(Math.max(r.endAt, now) - r.startAt, rate).billedDays;
  const ek = extraKm(driven, r.rates.kmPerDay, billedDays);
  const fuel = fuelFee(seg.startFuelPct, v.fuelPct, r.rates.fuelFeePerPctMinor);
  const est = late.feeMinor + ek.extraKm * r.rates.extraKmFeeMinor + fuel + (damage ?? 0) + (cleaning ?? 0);
  return (
    <ActionModal
      title={t('Nhận lại xe {plate}', { plate: r.asset.plate })}
      okText={t('Xác nhận nhận lại xe')}
      size="lg"
      onClose={onClose}
      disabled={v.odometerKm === null || v.odometerKm < seg.startKm}
      onSubmit={async () => {
        await api.post(`/rentals/${r.id}/return`, { ...inspectionBody(v), damageFeeMinor: damage ?? 0, cleaningFeeMinor: cleaning ?? 0, needsMaintenance, clientKey });
        onDone();
      }}
    >
      <div className="rounded-lg bg-slate-50 p-3 text-sm">
        <div>
          {t('Lúc giao')}: {km(seg.startKm)} · {t('xăng')} {seg.startFuelPct}%
        </div>
        <div>
          {t('Đã chạy')}: {km(driven)}
          {ek.allowanceKm !== null && ` / ${t('cho phép')} ${km(ek.allowanceKm)}`}
        </div>
      </div>
      <InspectionForm value={v} onChange={setV} allAccessories={r.asset.accessories} minKm={seg.startKm} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Phí hư hỏng')}>
          <MoneyInput value={damage} onChange={setDamage} />
        </Field>
        <Field label={t('Phí vệ sinh')}>
          <MoneyInput value={cleaning} onChange={setCleaning} />
        </Field>
      </div>
      <Checkbox checked={needsMaintenance} onChange={setNeedsMaintenance} label={t('Xe cần bảo dưỡng / sửa chữa (khóa xe, không cho thuê tiếp)')} />
      <div className="rounded-lg border border-slate-200 p-3 text-sm">
        <div className="mb-1 font-semibold">{t('Phụ phí dự kiến')}</div>
        {late.feeMinor > 0 && <Row label={t('Trả trễ {d}', { d: duration(late.lateMs) })} value={late.feeMinor} />}
        {ek.extraKm > 0 && <Row label={t('Vượt {km}', { km: km(ek.extraKm) })} value={ek.extraKm * r.rates.extraKmFeeMinor} />}
        {fuel > 0 && <Row label={t('Xăng thiếu {n}%', { n: seg.startFuelPct - v.fuelPct })} value={fuel} />}
        {(damage ?? 0) > 0 && <Row label={t('Hư hỏng')} value={damage ?? 0} />}
        {(cleaning ?? 0) > 0 && <Row label={t('Vệ sinh')} value={cleaning ?? 0} />}
        <Row label={t('Tổng phụ phí')} value={est} bold />
      </div>
    </ActionModal>
  );
}

function Row({ label, value, bold }: { label: string; value: number; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? 'mt-1 border-t border-slate-200 pt-1 font-semibold' : ''}`}>
      <span>{label}</span>
      <span>{money(value)}</span>
    </div>
  );
}

function ExtendDialog({ r, onClose, onDone }: DlgProps) {
  const [endAt, setEndAt] = useState<number | null>(r.endAt + 86_400_000);
  const [reason, setReason] = useState('');
  const rate = { rateHourMinor: r.rates.rateHourMinor, rateDayMinor: r.rates.rateDayMinor, rateWeekMinor: r.rates.rateWeekMinor };
  const newPrice = endAt && endAt > r.startAt ? rentalPrice(endAt - r.startAt, rate).totalMinor : 0;
  return (
    <ActionModal
      title={t('Gia hạn đơn {code}', { code: r.code })}
      okText={t('Gia hạn')}
      onClose={onClose}
      disabled={!endAt || endAt <= r.endAt}
      onSubmit={async () => {
        await api.post(`/rentals/${r.id}/extend`, { endAt, reason: reason || null });
        onDone();
      }}
    >
      <Field label={t('Trả xe mới lúc')} hint={t('Hạn hiện tại: {at}', { at: dt(r.endAt) })}>
        <DateTimeInput value={endAt} min={r.endAt} onChange={setEndAt} />
      </Field>
      <Field label={t('Ghi chú')}>
        <Input value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <div className="text-sm">
        {t('Tiền thuê mới')}: <b>{money(newPrice)}</b> ({t('chênh')} {money(newPrice - r.money.baseMinor)})
      </div>
    </ActionModal>
  );
}

function SwapDialog({ r, onClose, onDone }: DlgProps) {
  const seg = r.segments.find((s: any) => s.endAt === null) ?? r.segments[r.segments.length - 1];
  const avail = useQuery({ queryKey: ['availability', 'swap', r.id], queryFn: () => api.get<any[]>(`/availability?startAt=${Date.now()}&endAt=${Math.max(r.endAt, Date.now() + 3_600_000)}&branchId=${r.branchId}`) });
  const [newAssetId, setNewAssetId] = useState('');
  const [reason, setReason] = useState('');
  const [oldV, setOldV] = useState<InspectionValue>(() => newInspection(r.asset.odometerKm, r.asset.fuelPct, r.asset.accessories, r.customer.name));
  const target = avail.data?.find((a) => a.asset.id === newAssetId);
  const [newV, setNewV] = useState<InspectionValue | null>(null);
  const nv = newV ?? (target ? newInspection(target.asset.odometerKm, target.asset.fuelPct, r.asset.accessories, r.customer.name) : null);
  return (
    <ActionModal
      title={t('Đổi xe giữa chừng')}
      okText={t('Xác nhận đổi xe')}
      size="xl"
      onClose={onClose}
      disabled={!newAssetId || reason.trim().length < 3 || !nv}
      onSubmit={async () => {
        await api.post(`/rentals/${r.id}/swap`, { newAssetId, reason, oldReturn: inspectionBody(oldV), newHandover: inspectionBody(nv!) });
        onDone();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Xe thay thế')}>
          <Select value={newAssetId} onChange={(e) => (setNewAssetId(e.target.value), setNewV(null))}>
            <option value="">{t('Chọn xe còn trống…')}</option>
            {avail.data
              ?.filter((a) => a.available && a.asset.id !== r.asset.id)
              .map((a) => (
                <option key={a.asset.id} value={a.asset.id}>
                  {a.asset.plate} · {a.asset.typeName}
                </option>
              ))}
          </Select>
        </Field>
        <Field label={t('Lý do đổi xe')}>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <div className="mb-2 font-semibold">{t('Nhận lại xe cũ {plate}', { plate: r.asset.plate })}</div>
          <InspectionForm value={oldV} onChange={setOldV} allAccessories={r.asset.accessories} minKm={seg.startKm} />
        </div>
        {nv && target && (
          <div>
            <div className="mb-2 font-semibold">{t('Giao xe mới {plate}', { plate: target.asset.plate })}</div>
            <InspectionForm value={nv} onChange={setNewV} allAccessories={r.asset.accessories} />
          </div>
        )}
      </div>
    </ActionModal>
  );
}

function IncidentDialog({ r, onClose, onDone }: DlgProps) {
  const [kind, setKind] = useState('accident');
  const [description, setDescription] = useState('');
  const [charge, setCharge] = useState<number | null>(0);
  const KINDS: Record<string, string> = { accident: 'Tai nạn / va chạm', breakdown: 'Hỏng xe dọc đường', traffic_fine: 'Phạt nguội / vi phạm giao thông', other: 'Khác' };
  return (
    <ActionModal
      title={t('Báo sự cố')}
      okText={t('Ghi nhận')}
      onClose={onClose}
      disabled={description.trim().length < 3}
      onSubmit={async () => {
        await api.post(`/rentals/${r.id}/incidents`, { kind, description, chargeMinor: charge ?? 0 });
        onDone();
      }}
    >
      <Field label={t('Loại sự cố')}>
        <Select value={kind} onChange={(e) => setKind(e.target.value)}>
          {Object.entries(KINDS).map(([k, l]) => (
            <option key={k} value={k}>
              {t(l)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t('Mô tả')}>
        <Input value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <Field label={t('Tiền thu khách (nếu có)')}>
        <MoneyInput value={charge} onChange={setCharge} />
      </Field>
    </ActionModal>
  );
}

function ChargeDialog({ r, onClose, onDone }: DlgProps) {
  const closed = r.status === 'closed';
  const [kind, setKind] = useState(closed ? 'adjust' : 'damage');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  const [negative, setNegative] = useState(false);
  const [reason, setReason] = useState('');
  const kinds = closed ? ['adjust'] : ['damage', 'cleaning', 'delivery', 'incident', 'other'];
  return (
    <ActionModal
      title={closed ? t('Điều chỉnh sau quyết toán') : t('Thêm phụ phí')}
      okText={t('Lưu')}
      onClose={onClose}
      disabled={!amount || !description.trim() || (closed && reason.trim().length < 3)}
      onSubmit={async () => {
        await api.post(`/rentals/${r.id}/charges`, { kind, description, amountMinor: negative ? -(amount ?? 0) : (amount ?? 0), reason: reason || null });
        onDone();
      }}
    >
      {closed && <Alert kind="info">{t('Đơn đã đóng: chỉ điều chỉnh qua chứng từ liên kết. Đơn sẽ mở lại ở trạng thái Đã nhận lại xe để thu / hoàn phần chênh.')}</Alert>}
      <Field label={t('Loại')}>
        <Select value={kind} onChange={(e) => setKind(e.target.value)}>
          {kinds.map((k) => (
            <option key={k} value={k}>
              {chargeLabel(k)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t('Nội dung')}>
        <Input value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <Field label={t('Số tiền')}>
        <MoneyInput value={amount} onChange={setAmount} />
      </Field>
      {closed && <Checkbox checked={negative} onChange={setNegative} label={t('Giảm trừ cho khách (số âm)')} />}
      <Field label={closed ? t('Lý do (bắt buộc)') : t('Lý do')}>
        <Input value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </ActionModal>
  );
}

function PaymentDialog({ r, kind, onClose, onDone }: DlgProps & { kind: 'deposit' | 'payment' | 'deposit_refund' | 'refund' }) {
  const m = r.money;
  const suggested = kind === 'deposit' ? Math.max(0, r.depositRequiredMinor - m.depositHeldMinor) : kind === 'payment' ? Math.max(0, m.balanceMinor) : kind === 'deposit_refund' ? m.depositHeldMinor : Math.max(0, -m.balanceMinor);
  const [amount, setAmount] = useState<number | null>(suggested || null);
  const [method, setMethod] = useState('cash');
  const [note, setNote] = useState('');
  const [key] = useState(newIdemKey);
  const qr = useQuery({
    queryKey: ['vietqr', r.id, amount],
    queryFn: () => api.get<{ payload: string }>(`/rentals/${r.id}/vietqr?amount=${amount}`),
    enabled: method === 'bank_transfer' && ['deposit', 'payment'].includes(kind) && !!amount && amount > 0,
    retry: false,
  });
  const title = { deposit: t('Thu tiền cọc'), payment: t('Thu tiền thuê'), deposit_refund: t('Hoàn cọc cho khách'), refund: t('Hoàn tiền thừa') }[kind];
  return (
    <ActionModal
      title={title}
      okText={t('Lập phiếu')}
      onClose={onClose}
      disabled={!amount || amount <= 0}
      onSubmit={async () => {
        await api.post(`/rentals/${r.id}/payments`, { kind, method, amountMinor: amount, note: note || null, idempotencyKey: key });
        onDone();
      }}
    >
      <Field label={t('Số tiền')}>
        <MoneyInput autoFocus value={amount} onChange={setAmount} />
      </Field>
      <Field label={t('Hình thức')}>
        <Select value={method} onChange={(e) => setMethod(e.target.value)}>
          <option value="cash">{methodLabel('cash')}</option>
          <option value="bank_transfer">{methodLabel('bank_transfer')}</option>
          <option value="card">{methodLabel('card')}</option>
        </Select>
      </Field>
      {qr.data && (
        <div className="flex justify-center">
          <QrImage text={qr.data.payload} size={200} />
        </div>
      )}
      <Field label={t('Ghi chú')}>
        <Input value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </ActionModal>
  );
}

function SettleDialog({ r, onClose, onDone }: DlgProps) {
  const can = useApp((s) => s.can);
  const m = r.money;
  const apply = Math.min(m.depositHeldMinor, Math.max(0, m.balanceMinor));
  const refundDeposit = m.depositHeldMinor - apply;
  const collect = m.balanceMinor - apply;
  const [collectMethod, setCollectMethod] = useState('cash');
  const [refundMethod, setRefundMethod] = useState('cash');
  const [key] = useState(newIdemKey);
  const open = r.collaterals.filter((c: any) => !c.returnedAt);
  return (
    <ActionModal
      title={t('Quyết toán đơn {code}', { code: r.code })}
      okText={t('Quyết toán & đóng đơn')}
      onClose={onClose}
      disabled={open.length > 0}
      onSubmit={async () => {
        await api.post(`/rentals/${r.id}/settle`, { collectMethod, refundMethod, idempotencyKey: key });
        onDone();
      }}
    >
      {open.length > 0 && <Alert kind="error">{t('Còn giữ giấy tờ của khách. Trả giấy tờ trước khi đóng đơn.')}</Alert>}
      <div className="rounded-lg border border-slate-200 p-3 text-sm">
        <Row label={t('Tổng tiền đơn')} value={m.totalMinor} />
        <Row label={t('Đã thanh toán')} value={m.paidMinor} />
        <Row label={t('Cọc đang giữ')} value={m.depositHeldMinor} />
        <Row label={t('Cấn trừ từ cọc')} value={apply} />
        {refundDeposit > 0 && <Row label={t('Hoàn cọc cho khách')} value={refundDeposit} bold />}
        {collect > 0 && <Row label={t('Khách cần trả thêm')} value={collect} bold />}
        {collect < 0 && <Row label={t('Hoàn tiền thừa cho khách')} value={-collect} bold />}
      </div>
      {collect > 0 && (
        <Field label={t('Thu phần còn thiếu bằng')}>
          <Select value={collectMethod} onChange={(e) => setCollectMethod(e.target.value)}>
            <option value="cash">{methodLabel('cash')}</option>
            <option value="bank_transfer">{methodLabel('bank_transfer')}</option>
            <option value="card">{methodLabel('card')}</option>
            {can('debt.sell') && <option value="debt">{t('Ghi công nợ khách')}</option>}
          </Select>
        </Field>
      )}
      {(refundDeposit > 0 || collect < 0) && (
        <Field label={t('Hoàn tiền bằng')}>
          <Select value={refundMethod} onChange={(e) => setRefundMethod(e.target.value)}>
            <option value="cash">{methodLabel('cash')}</option>
            <option value="bank_transfer">{methodLabel('bank_transfer')}</option>
          </Select>
        </Field>
      )}
    </ActionModal>
  );
}

function CollateralDialog({ r, onClose, onDone }: DlgProps) {
  const [kind, setKind] = useState('id_card');
  const [description, setDescription] = useState('');
  return (
    <ActionModal
      title={t('Nhận giấy tờ / tài sản giữ của khách')}
      okText={t('Ghi nhận')}
      onClose={onClose}
      disabled={!description.trim()}
      onSubmit={async () => {
        await api.post(`/rentals/${r.id}/collaterals`, { kind, description });
        onDone();
      }}
    >
      <Field label={t('Loại')}>
        <Select value={kind} onChange={(e) => setKind(e.target.value)}>
          {COLLATERAL_KINDS.map((k) => (
            <option key={k} value={k}>
              {collateralLabel(k)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t('Mô tả (số giấy tờ, biển số xe…)')}>
        <Input autoFocus value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
    </ActionModal>
  );
}
