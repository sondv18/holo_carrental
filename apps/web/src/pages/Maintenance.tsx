// SPDX-License-Identifier: GPL-3.0-or-later
// Bảo dưỡng / sửa chữa: lên lịch (giữ lịch xe), bắt đầu (khóa xe), hoàn tất (chi phí, km, hạn kế tiếp) — BR-18.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { Plus } from 'lucide-react';
import { DAY_MS } from '@carrental/shared';
import { api, errMsg } from '../lib/api.ts';
import { dt, km, money } from '../lib/format.ts';
import { toast, useApp } from '../lib/store.ts';
import { t } from '../lib/i18n.ts';
import { Alert, Badge, Button, Field, Input, Modal, MoneyInput, PageHeader, Select, Table } from '../components/ui.tsx';
import { DateInput, DateTimeInput, nextHalfHour } from '../components/DateTime.tsx';

const STATUS: Record<string, [string, 'slate' | 'amber' | 'green' | 'red' | 'blue']> = {
  planned: ['Đã lên lịch', 'blue'],
  in_progress: ['Đang làm', 'amber'],
  done: ['Hoàn tất', 'green'],
  cancelled: ['Đã hủy', 'red'],
};
const KINDS: Record<string, string> = { scheduled: 'Bảo dưỡng định kỳ', repair: 'Sửa chữa', inspection: 'Đăng kiểm', other: 'Khác' };

export default function Maintenance() {
  const can = useApp((s) => s.can);
  const qc = useQueryClient();
  const [sp, setSp] = useSearchParams();
  const [status, setStatus] = useState('planned,in_progress');
  const [creating, setCreating] = useState(false);
  const [completing, setCompleting] = useState<any | null>(null);
  const list = useQuery({ queryKey: ['maintenance', status], queryFn: () => api.get<any[]>(`/maintenance?status=${status}`) });
  const openId = sp.get('id');
  const sel = list.data?.find((m) => m.id === openId);
  const refresh = () => {
    for (const k of ['maintenance', 'assets', 'calendar', 'dashboard']) void qc.invalidateQueries({ queryKey: [k] });
  };
  const act = async (m: any, action: 'start' | 'cancel') => {
    try {
      if (action === 'cancel') {
        const reason = window.prompt(t('Lý do hủy phiếu bảo dưỡng'));
        if (!reason || reason.trim().length < 3) return;
        await api.post(`/maintenance/${m.id}/cancel`, { reason });
      } else await api.post(`/maintenance/${m.id}/start`);
      toast(t('Đã cập nhật phiếu bảo dưỡng'));
      refresh();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  return (
    <div className="space-y-4">
      <PageHeader
        title={t('Bảo dưỡng')}
        actions={
          can('maintenance.write') && (
            <Button data-tour="maint-add" onClick={() => setCreating(true)}>
              <Plus size={16} /> {t('Lên lịch bảo dưỡng')}
            </Button>
          )
        }
      >
        {t('Xe đang bảo dưỡng bị khóa, không đặt hay giao được cho khách.')}
      </PageHeader>
      <div className="w-60" data-tour="maint-filter">
        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="planned,in_progress">{t('Chưa xong')}</option>
          <option value="done">{t('Hoàn tất')}</option>
          <option value="cancelled">{t('Đã hủy')}</option>
          <option value="">{t('Tất cả')}</option>
        </Select>
      </div>
      {sel && <Alert kind="info">{t('Đang xem phiếu {code}', { code: sel.code })}</Alert>}
      <Table
        tour="maint-list"
        rows={list.data ?? []}
        rowKey={(r) => r.id}
        onRow={(r) => setSp({ id: r.id })}
        columns={[
          { key: 'c', header: t('Mã phiếu'), render: (r) => <span className={r.id === openId ? 'font-mono font-bold text-brand-700' : 'font-mono'}>{r.code}</span> },
          {
            key: 'x',
            header: t('Xe'),
            render: (r) => (
              <div>
                <div className="font-mono font-semibold">{r.plate}</div>
                <div className="text-xs text-slate-500">{r.typeName}</div>
              </div>
            ),
          },
          {
            key: 't',
            header: t('Nội dung'),
            render: (r) => (
              <div>
                <div>{r.title}</div>
                <div className="text-xs text-slate-500">
                  {t(KINDS[r.kind] ?? r.kind)}
                  {r.vendor ? ` · ${r.vendor}` : ''}
                </div>
              </div>
            ),
          },
          { key: 's', header: t('Thời gian'), render: (r) => `${dt(r.startAt)} → ${dt(r.endAt)}` },
          { key: 'm', header: t('Chi phí'), align: 'right', render: (r) => (r.status === 'done' ? money(r.costMinor) : `~${money(r.estimatedCostMinor)}`) },
          { key: 'st', header: t('Trạng thái'), render: (r) => <Badge color={STATUS[r.status]?.[1] ?? 'slate'}>{t(STATUS[r.status]?.[0] ?? r.status)}</Badge> },
          {
            key: 'a',
            header: '',
            render: (r) =>
              can('maintenance.write') && ['planned', 'in_progress'].includes(r.status) ? (
                <span className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                  {r.status === 'planned' && (
                    <Button size="sm" variant="outline" onClick={() => void act(r, 'start')}>
                      {t('Bắt đầu')}
                    </Button>
                  )}
                  <Button size="sm" onClick={() => setCompleting(r)}>
                    {t('Hoàn tất')}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void act(r, 'cancel')}>
                    {t('Hủy')}
                  </Button>
                </span>
              ) : null,
          },
        ]}
      />
      {creating && <CreateForm onClose={() => setCreating(false)} onDone={refresh} />}
      {completing && <CompleteForm m={completing} onClose={() => setCompleting(null)} onDone={refresh} />}
    </div>
  );
}

function CreateForm({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const assets = useQuery({ queryKey: ['assets', 'maint-pick'], queryFn: () => api.get<any[]>('/assets') });
  const [assetId, setAssetId] = useState('');
  const [kind, setKind] = useState('scheduled');
  const [title, setTitle] = useState('');
  const [startAt, setStartAt] = useState<number | null>(nextHalfHour());
  const [endAt, setEndAt] = useState<number | null>(nextHalfHour() + DAY_MS);
  const [vendor, setVendor] = useState('');
  const [est, setEst] = useState<number | null>(0);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    try {
      await api.post('/maintenance', { assetId, kind, title: title || t(KINDS[kind]!), startAt, endAt, vendor: vendor || null, estimatedCostMinor: est ?? 0 });
      toast(t('Đã lên lịch bảo dưỡng'));
      onDone();
      onClose();
    } catch (e) {
      setErr(errMsg(e));
    }
  };
  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={t('Lên lịch bảo dưỡng')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('Đóng')}
          </Button>
          <Button disabled={!assetId} onClick={() => void save()}>
            {t('Lưu')}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Xe')}>
          <Select value={assetId} onChange={(e) => setAssetId(e.target.value)}>
            <option value="">{t('Chọn xe…')}</option>
            {assets.data
              ?.filter((a) => a.state !== 'retired')
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.plate} · {a.typeName} · {km(a.odometerKm)}
                </option>
              ))}
          </Select>
        </Field>
        <Field label={t('Loại công việc')}>
          <Select value={kind} onChange={(e) => setKind(e.target.value)}>
            {Object.entries(KINDS).map(([k, l]) => (
              <option key={k} value={k}>
                {t(l)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Nội dung')} className="sm:col-span-2">
          <Input value={title} placeholder={t('Thay dầu, kiểm tra phanh…')} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={t('Bắt đầu')}>
          <DateTimeInput value={startAt} onChange={setStartAt} />
        </Field>
        <Field label={t('Dự kiến xong')}>
          <DateTimeInput value={endAt} onChange={setEndAt} />
        </Field>
        <Field label={t('Gara / đơn vị làm')}>
          <Input value={vendor} onChange={(e) => setVendor(e.target.value)} />
        </Field>
        <Field label={t('Chi phí dự kiến')}>
          <MoneyInput value={est} onChange={setEst} />
        </Field>
      </div>
      {err && (
        <div className="mt-3">
          <Alert kind="error">{err}</Alert>
        </div>
      )}
    </Modal>
  );
}

function CompleteForm({ m, onClose, onDone }: { m: any; onClose: () => void; onDone: () => void }) {
  const [cost, setCost] = useState<number | null>(m.estimatedCostMinor);
  const [odo, setOdo] = useState('');
  const [nextKm, setNextKm] = useState('');
  const [nextAt, setNextAt] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const num = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.floor(Number(v))));
  const save = async () => {
    try {
      await api.post(`/maintenance/${m.id}/complete`, { costMinor: cost ?? 0, odometerKm: num(odo), nextServiceKm: num(nextKm), nextServiceAt: nextAt, note: note || null });
      toast(t('Đã hoàn tất bảo dưỡng, xe sẵn sàng cho thuê'));
      onDone();
      onClose();
    } catch (e) {
      setErr(errMsg(e));
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={t('Hoàn tất {code} · {plate}', { code: m.code, plate: m.plate })}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('Đóng')}
          </Button>
          <Button onClick={() => void save()}>{t('Hoàn tất')}</Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Chi phí thực tế')}>
          <MoneyInput value={cost} onChange={setCost} />
        </Field>
        <Field label={t('Số km lúc xong')}>
          <Input inputMode="numeric" value={odo} onChange={(e) => setOdo(e.target.value)} />
        </Field>
        <Field label={t('Bảo dưỡng tiếp theo ở km')}>
          <Input inputMode="numeric" value={nextKm} onChange={(e) => setNextKm(e.target.value)} />
        </Field>
        <Field label={t('Bảo dưỡng tiếp theo vào ngày')}>
          <DateInput value={nextAt} onChange={setNextAt} />
        </Field>
        <Field label={t('Ghi chú')} className="sm:col-span-2">
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      {err && (
        <div className="mt-3">
          <Alert kind="error">{err}</Alert>
        </div>
      )}
    </Modal>
  );
}
