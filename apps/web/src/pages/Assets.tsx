// SPDX-License-Identifier: GPL-3.0-or-later
// Xe & giấy tờ: từng chiếc xe riêng (biển số không trùng, BR-01), trạng thái, km, giấy tờ có hạn (BR-08).
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router';
import { Download, Plus } from 'lucide-react';
import { ASSET_KINDS, ASSET_STATES, DOC_TYPES } from '@carrental/shared';
import { api, download, errMsg } from '../lib/api.ts';
import { assetStateLabel, d, docTypeLabel, dt, kindLabel, km, money } from '../lib/format.ts';
import { toast, useApp } from '../lib/store.ts';
import { t } from '../lib/i18n.ts';
import { Alert, Badge, Button, Field, Input, Modal, MoneyInput, PageHeader, Select, Table, Tabs } from '../components/ui.tsx';
import { DateInput } from '../components/DateTime.tsx';
import { confirmDialog } from '../components/dialogs.tsx';
import { BranchSelect, StatusBadge } from './Rentals.tsx';

const STATE_COLOR: Record<string, 'green' | 'blue' | 'amber' | 'slate'> = { ready: 'green', on_rent: 'blue', maintenance: 'amber', retired: 'slate' };
export function AssetStateBadge({ state }: { state: string }) {
  return <Badge color={STATE_COLOR[state] ?? 'slate'}>{assetStateLabel(state)}</Badge>;
}
export function DocBadge({ status }: { status: string }) {
  if (status === 'expired') return <Badge color="red">{t('Hết hạn')}</Badge>;
  if (status === 'expiring') return <Badge color="amber">{t('Sắp hết hạn')}</Badge>;
  if (status === 'missing') return <Badge color="red">{t('Thiếu giấy tờ')}</Badge>;
  return null;
}

export default function Assets() {
  const can = useApp((s) => s.can);
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState('');
  const [state, setState] = useState('');
  const [kind, setKind] = useState('');
  const [branchId, setBranchId] = useState('');
  const [edit, setEdit] = useState<any | null>(null);
  const openId = sp.get('id');
  const list = useQuery({
    queryKey: ['assets', q, state, kind, branchId],
    queryFn: () => api.get<any[]>(`/assets?q=${encodeURIComponent(q)}&state=${state}&kind=${kind}&branchId=${branchId}`),
  });
  const exportXlsx = async () => {
    try {
      await download(`/assets?format=xlsx&state=${state}&kind=${kind}&branchId=${branchId}`, 'danh-sach-xe.xlsx');
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  return (
    <div className="space-y-4">
      <PageHeader
        title={t('Xe & giấy tờ')}
        actions={
          <>
            <Button variant="outline" onClick={() => void exportXlsx()}>
              <Download size={16} /> {t('Xuất Excel')}
            </Button>
            {can('assets.write') && (
              <Button data-tour="assets-add" onClick={() => setEdit({})}>
                <Plus size={16} /> {t('Thêm xe')}
              </Button>
            )}
          </>
        }
      />
      <div data-tour="assets-filter" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Input placeholder={t('Biển số, mã xe, số khung…')} value={q} onChange={(e) => setQ(e.target.value)} />
        <Select value={state} onChange={(e) => setState(e.target.value)}>
          <option value="">{t('Mọi trạng thái')}</option>
          {ASSET_STATES.map((s) => (
            <option key={s} value={s}>
              {assetStateLabel(s)}
            </option>
          ))}
        </Select>
        <Select value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">{t('Mọi loại xe')}</option>
          {ASSET_KINDS.map((k) => (
            <option key={k} value={k}>
              {kindLabel(k)}
            </option>
          ))}
        </Select>
        <BranchSelect value={branchId} onChange={setBranchId} />
      </div>
      <Table
        tour="assets-list"
        rows={list.data ?? []}
        rowKey={(r) => r.id}
        onRow={(r) => setSp({ id: r.id })}
        columns={[
          { key: 'p', header: t('Biển số'), render: (r) => <span className="font-mono font-semibold">{r.plate}</span> },
          { key: 'c', header: t('Mã xe'), render: (r) => r.code },
          { key: 't', header: t('Loại xe'), render: (r) => `${r.typeName} · ${kindLabel(r.kind)}` },
          { key: 'b', header: t('Chi nhánh'), render: (r) => r.branchName },
          { key: 'k', header: t('Km'), align: 'right', render: (r) => km(r.odometerKm) },
          {
            key: 'w',
            header: t('Cảnh báo'),
            render: (r) => (
              <span className="flex flex-wrap gap-1">
                <DocBadge status={r.docStatus} />
                {r.serviceDue && <Badge color="amber">{t('Đến hạn bảo dưỡng')}</Badge>}
              </span>
            ),
          },
          { key: 's', header: t('Trạng thái'), render: (r) => <AssetStateBadge state={r.state} /> },
        ]}
      />
      {openId && <AssetDetail id={openId} onClose={() => setSp({})} onEdit={(a) => setEdit(a)} />}
      {edit && <AssetForm asset={edit.id ? edit : null} onClose={() => setEdit(null)} />}
    </div>
  );
}

function AssetForm({ asset, onClose }: { asset: any | null; onClose: () => void }) {
  const qc = useQueryClient();
  const me = useApp((s) => s.me)!;
  const types = useQuery({ queryKey: ['asset-types'], queryFn: () => api.get<any[]>('/asset-types') });
  const branches = useQuery({ queryKey: ['branches'], queryFn: () => api.get<any[]>('/branches') });
  const [f, setF] = useState({
    typeId: asset?.typeId ?? '',
    branchId: asset?.branchId ?? me.user.branchId ?? '',
    code: asset?.code ?? '',
    plate: asset?.plate ?? '',
    vin: asset?.vin ?? '',
    engineNo: asset?.engineNo ?? '',
    color: asset?.color ?? '',
    year: asset?.year ? String(asset.year) : '',
    odometerKm: String(asset?.odometerKm ?? 0),
    fuelPct: String(asset?.fuelPct ?? 100),
    nextServiceKm: asset?.nextServiceKm ? String(asset.nextServiceKm) : '',
    note: asset?.note ?? '',
  });
  const [purchase, setPurchase] = useState<number | null>(asset?.purchaseCostMinor ?? null);
  const [nextServiceAt, setNextServiceAt] = useState<number | null>(asset?.nextServiceAt ?? null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!f.typeId && types.data?.[0]) setF((x) => ({ ...x, typeId: types.data![0].id }));
    if (!f.branchId && branches.data?.[0]) setF((x) => ({ ...x, branchId: branches.data![0].id }));
  }, [types.data, branches.data, f.typeId, f.branchId]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const intOrNull = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.floor(Number(v))));
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const body = {
        typeId: f.typeId,
        branchId: f.branchId,
        code: f.code || null,
        plate: f.plate,
        vin: f.vin || null,
        engineNo: f.engineNo || null,
        color: f.color || null,
        year: intOrNull(f.year),
        odometerKm: intOrNull(f.odometerKm) ?? 0,
        fuelPct: Math.min(100, intOrNull(f.fuelPct) ?? 100),
        purchaseCostMinor: purchase,
        nextServiceKm: intOrNull(f.nextServiceKm),
        nextServiceAt,
        note: f.note || null,
      };
      if (asset) await api.put(`/assets/${asset.id}`, body);
      else await api.post('/assets', body);
      toast(t('Đã lưu xe'));
      void qc.invalidateQueries({ queryKey: ['assets'] });
      void qc.invalidateQueries({ queryKey: ['asset'] });
      onClose();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      tour="asset-form"
      open
      size="lg"
      onClose={onClose}
      title={asset ? t('Sửa xe {plate}', { plate: asset.plate }) : t('Thêm xe')}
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
      {types.data?.length === 0 && <Alert kind="warn">{t('Chưa có loại xe. Vào Loại xe & bảng giá để tạo trước.')}</Alert>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Biển số')}>
          <Input autoFocus value={f.plate} placeholder="51A-123.45" onChange={set('plate')} />
        </Field>
        <Field label={t('Mã xe (để trống tự sinh)')}>
          <Input value={f.code} onChange={set('code')} />
        </Field>
        <Field label={t('Loại xe & bảng giá')}>
          <Select value={f.typeId} onChange={set('typeId')}>
            {types.data?.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Chi nhánh')}>
          <Select value={f.branchId} disabled={!!me.user.branchId} onChange={set('branchId')}>
            {branches.data?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Số khung')}>
          <Input value={f.vin} onChange={set('vin')} />
        </Field>
        <Field label={t('Số máy')}>
          <Input value={f.engineNo} onChange={set('engineNo')} />
        </Field>
        <Field label={t('Màu')}>
          <Input value={f.color} onChange={set('color')} />
        </Field>
        <Field label={t('Năm sản xuất')}>
          <Input inputMode="numeric" value={f.year} onChange={set('year')} />
        </Field>
        <Field label={t('Số km hiện tại')}>
          <Input inputMode="numeric" value={f.odometerKm} onChange={set('odometerKm')} />
        </Field>
        <Field label={t('Mức xăng / pin (%)')}>
          <Input inputMode="numeric" value={f.fuelPct} onChange={set('fuelPct')} />
        </Field>
        <Field label={t('Bảo dưỡng tiếp theo ở km')}>
          <Input inputMode="numeric" value={f.nextServiceKm} onChange={set('nextServiceKm')} />
        </Field>
        <Field label={t('Bảo dưỡng tiếp theo vào ngày')}>
          <DateInput value={nextServiceAt} onChange={setNextServiceAt} />
        </Field>
        <Field label={t('Giá mua (tính lợi nhuận)')}>
          <MoneyInput value={purchase} onChange={setPurchase} />
        </Field>
        <Field label={t('Ghi chú')}>
          <Input value={f.note} onChange={set('note')} />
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

function AssetDetail({ id, onClose, onEdit }: { id: string; onClose: () => void; onEdit: (a: any) => void }) {
  const can = useApp((s) => s.can);
  const qc = useQueryClient();
  const nav = useNavigate();
  const [tab, setTab] = useState<'docs' | 'rentals' | 'maintenance'>('docs');
  const [doc, setDoc] = useState<any | null>(null);
  const a = useQuery({ queryKey: ['asset', id], queryFn: () => api.get<any>(`/assets/${id}`) });
  const rentals = useQuery({ queryKey: ['rentals', 'asset', id], queryFn: () => api.get<{ items: any[] }>(`/rentals?assetId=${id}&limit=100`), enabled: tab === 'rentals' });
  const maint = useQuery({ queryKey: ['maintenance', 'asset', id], queryFn: () => api.get<any[]>(`/maintenance?assetId=${id}`), enabled: tab === 'maintenance' && can('maintenance.read') });
  const x = a.data;
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['asset', id] });
    void qc.invalidateQueries({ queryKey: ['assets'] });
  };
  const setState = async (state: 'ready' | 'retired') => {
    const reason = window.prompt(state === 'retired' ? t('Lý do ngừng khai thác xe') : t('Lý do đưa xe trở lại cho thuê'));
    if (!reason || reason.trim().length < 3) return;
    try {
      await api.post(`/assets/${id}/state`, { state, reason });
      toast(t('Đã cập nhật trạng thái xe'));
      refresh();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  const delDoc = async (dd: any) => {
    if (!(await confirmDialog(t('Xóa giấy tờ'), docTypeLabel(dd.docType), t('Xóa'), true))) return;
    try {
      await api.del(`/assets/${id}/documents/${dd.id}`);
      refresh();
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  return (
    <Modal
      open
      size="xl"
      onClose={onClose}
      title={x ? `${x.plate} · ${x.typeName}` : t('Xe')}
      footer={
        x &&
        can('assets.write') && (
          <>
            {x.state === 'ready' && (
              <Button variant="danger" onClick={() => void setState('retired')}>
                {t('Ngừng khai thác')}
              </Button>
            )}
            {x.state === 'retired' && (
              <Button variant="outline" onClick={() => void setState('ready')}>
                {t('Cho thuê lại')}
              </Button>
            )}
            <Button variant="outline" onClick={() => onEdit(x)}>
              {t('Sửa thông tin')}
            </Button>
          </>
        )
      }
    >
      {x && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 text-sm lg:grid-cols-4">
            <div>
              <div className="text-slate-500">{t('Trạng thái')}</div>
              <AssetStateBadge state={x.state} />
            </div>
            <div>
              <div className="text-slate-500">{t('Số km')}</div>
              <div className="font-semibold">{km(x.odometerKm)}</div>
            </div>
            <div>
              <div className="text-slate-500">{t('Xăng / pin')}</div>
              <div className="font-semibold">{x.fuelPct}%</div>
            </div>
            <div>
              <div className="text-slate-500">{t('Bảo dưỡng tiếp theo')}</div>
              <div className={x.serviceDue ? 'font-semibold text-amber-700' : 'font-semibold'}>
                {[x.nextServiceKm ? km(x.nextServiceKm) : null, x.nextServiceAt ? d(x.nextServiceAt) : null].filter(Boolean).join(' / ') || '—'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">{t('Mã xe')}</div>
              <div>{x.code}</div>
            </div>
            <div>
              <div className="text-slate-500">{t('Số khung / số máy')}</div>
              <div>{[x.vin, x.engineNo].filter(Boolean).join(' / ') || '—'}</div>
            </div>
            <div>
              <div className="text-slate-500">{t('Màu / năm')}</div>
              <div>{[x.color, x.year].filter(Boolean).join(' / ') || '—'}</div>
            </div>
            <div>
              <div className="text-slate-500">{t('Chi nhánh')}</div>
              <div>{x.branchName}</div>
            </div>
          </div>
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: 'docs', label: t('Giấy tờ xe') },
              { value: 'rentals', label: t('Lịch sử cho thuê') },
              { value: 'maintenance', label: t('Bảo dưỡng') },
            ]}
          />
          {tab === 'docs' && (
            <>
              <Table
                rows={x.documents}
                rowKey={(r: any) => r.id}
                onRow={can('assets.write') ? (r: any) => setDoc(r) : undefined}
                empty={t('Chưa có giấy tờ')}
                columns={[
                  { key: 't', header: t('Loại giấy tờ'), render: (r: any) => docTypeLabel(r.docType) },
                  { key: 'n', header: t('Số'), render: (r: any) => r.number ?? '' },
                  { key: 'e', header: t('Hết hạn'), render: (r: any) => (r.expiresAt ? d(r.expiresAt) : t('Không thời hạn')) },
                  { key: 's', header: '', render: (r: any) => <DocBadge status={r.status} /> },
                  {
                    key: 'x',
                    header: '',
                    render: (r: any) =>
                      can('assets.write') ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            void delDoc(r);
                          }}
                        >
                          {t('Xóa')}
                        </Button>
                      ) : null,
                  },
                ]}
              />
              {can('assets.write') && (
                <Button size="sm" variant="outline" onClick={() => setDoc({})}>
                  <Plus size={14} /> {t('Thêm giấy tờ')}
                </Button>
              )}
            </>
          )}
          {tab === 'rentals' && (
            <Table
              rows={rentals.data?.items ?? []}
              rowKey={(r) => r.id}
              onRow={(r) => nav(`/rentals/${r.id}`)}
              columns={[
                { key: 'c', header: t('Số hợp đồng'), render: (r) => <span className="font-mono">{r.code}</span> },
                { key: 'k', header: t('Khách hàng'), render: (r) => r.customerName },
                { key: 's', header: t('Nhận xe'), render: (r) => dt(r.actualStartAt ?? r.startAt) },
                { key: 'e', header: t('Trả xe'), render: (r) => dt(r.actualEndAt ?? r.endAt) },
                { key: 't', header: t('Tổng tiền'), align: 'right', render: (r) => money(r.totalMinor) },
                { key: 'st', header: '', render: (r) => <StatusBadge status={r.status} overdue={r.overdue} /> },
              ]}
            />
          )}
          {tab === 'maintenance' && (
            <Table
              rows={maint.data ?? []}
              rowKey={(r) => r.id}
              onRow={(r) => nav(`/maintenance?id=${r.id}`)}
              columns={[
                { key: 'c', header: t('Mã phiếu'), render: (r) => <span className="font-mono">{r.code}</span> },
                { key: 't', header: t('Nội dung'), render: (r) => r.title },
                { key: 's', header: t('Thời gian'), render: (r) => dt(r.doneAt ?? r.startAt) },
                { key: 'm', header: t('Chi phí'), align: 'right', render: (r) => money(r.costMinor || r.estimatedCostMinor) },
              ]}
            />
          )}
        </div>
      )}
      {doc && <DocForm assetId={id} doc={doc.id ? doc : null} onClose={() => setDoc(null)} onSaved={refresh} />}
    </Modal>
  );
}

function DocForm({ assetId, doc, onClose, onSaved }: { assetId: string; doc: any | null; onClose: () => void; onSaved: () => void }) {
  const [docType, setDocType] = useState(doc?.docType ?? 'inspection');
  const [number, setNumber] = useState(doc?.number ?? '');
  const [issuedAt, setIssuedAt] = useState<number | null>(doc?.issuedAt ?? null);
  const [expiresAt, setExpiresAt] = useState<number | null>(doc?.expiresAt ?? null);
  const [note, setNote] = useState(doc?.note ?? '');
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    try {
      const body = { docType, number: number || null, issuedAt, expiresAt, note: note || null };
      if (doc) await api.put(`/assets/${assetId}/documents/${doc.id}`, body);
      else await api.post(`/assets/${assetId}/documents`, body);
      onSaved();
      onClose();
    } catch (e) {
      setErr(errMsg(e));
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={doc ? t('Sửa giấy tờ') : t('Thêm giấy tờ')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('Đóng')}
          </Button>
          <Button onClick={() => void save()}>{t('Lưu')}</Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Loại giấy tờ')}>
          <Select value={docType} onChange={(e) => setDocType(e.target.value)}>
            {DOC_TYPES.map((x) => (
              <option key={x} value={x}>
                {docTypeLabel(x)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('Số giấy tờ')}>
          <Input value={number} onChange={(e) => setNumber(e.target.value)} />
        </Field>
        <Field label={t('Ngày cấp')}>
          <DateInput value={issuedAt} onChange={setIssuedAt} />
        </Field>
        <Field label={t('Ngày hết hạn (để trống nếu không thời hạn)')}>
          <DateInput value={expiresAt} onChange={setExpiresAt} />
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
