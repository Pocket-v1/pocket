import { useCallback, useEffect, useMemo, useState } from 'react';
import { PageHeading } from '../../components/ui/PageHeading.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { History, Plus, Pencil, Trash2, LogIn, RefreshCw } from '../../lib/icons.jsx';

// Your own activity: what you added, edited or deleted, and when you signed in. Only you can see it.
const FILTERS = [
  { key: '', label: 'All' }, { key: 'insert', label: 'Added' }, { key: 'update', label: 'Edited' },
  { key: 'delete', label: 'Deleted' }, { key: 'account', label: 'Sign-ins' },
];
const THING = { transaction: 'transaction', account: 'account', debt: 'debt', budget: 'budget', goal: 'goal', bill: 'bill', loan: 'loan' };
const FIELD = { amount: 'amount', description: 'name', name: 'name', person: 'person', category: 'category', subcategory: 'subcategory', transaction_date: 'date', account_id: 'account', type: 'type', original_amount: 'amount', remaining_amount: 'amount left', target_amount: 'target', saved_amount: 'amount saved', next_due_date: 'due date', month: 'month', closed_at: 'status' };
const PAGE = 50;

const dayKey = iso => { const d = new Date(iso); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
const dayLabel = iso => {
  const d = new Date(iso), t = new Date(), y = new Date(); y.setDate(t.getDate() - 1);
  if (dayKey(iso) === dayKey(t.toISOString())) return 'Today';
  if (dayKey(iso) === dayKey(y.toISOString())) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: d.getFullYear() === t.getFullYear() ? undefined : 'numeric' });
};
const timeLabel = iso => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const shortDate = v => { if (!v) return ''; const d = new Date(`${String(v).slice(0, 10)}T12:00:00`); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };

export function ActivityPage({ supabase, accounts = [], money = v => `EGP ${Number(v).toLocaleString('en-US')}` }) {
  const [op, setOp] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const accName = useMemo(() => new Map(accounts.map(a => [String(a.id), a.name])), [accounts]);

  const load = useCallback(async (append = false, before = null) => {
    if (!supabase) { setLoading(false); return; }
    setLoading(true); setError('');
    const { data, error: e } = await supabase.rpc('my_activity', { p_limit: PAGE, p_before: before, p_op: op || null });
    setLoading(false);
    if (e) { setError('Could not load your activity. Refresh and try again.'); return; }
    const list = Array.isArray(data) ? data : [];
    setRows(o => (append ? [...o, ...list] : list)); setMore(list.length === PAGE);
  }, [supabase, op]);
  useEffect(() => { load(false); }, [load]);

  const describe = r => {
    const d = r.detail || {};
    const [verb, obj] = String(r.action).split(' ');
    if (verb === 'signed') return { icon: LogIn, tone: 'muted', title: r.action === 'signed up' ? 'Created your account' : 'Signed in', bits: [] };
    const thing = THING[obj] || obj;
    const kind = obj === 'transaction' && d.type ? d.type.toLowerCase() : thing;
    const head = verb === 'insert' ? `Added ${/^[aeiou]/.test(kind) ? 'an' : 'a'} ${kind}` : verb === 'update' ? `Edited ${/^[aeiou]/.test(kind) ? 'an' : 'a'} ${kind}` : `Deleted ${/^[aeiou]/.test(kind) ? 'an' : 'a'} ${kind}`;
    const amount = d.amount != null && d.amount !== '' ? (d.old_amount != null && d.old_amount !== d.amount ? `${money(d.old_amount)} → ${money(d.amount)}` : money(d.amount)) : '';
    const bits = [amount, d.category && d.category !== d.name ? d.category : '', d.account_id ? accName.get(String(d.account_id)) || '' : '', shortDate(d.date)].filter(Boolean);
    const changed = verb === 'update' && Array.isArray(d.changed) ? [...new Set(d.changed.map(k => FIELD[k] || k))] : [];
    return { icon: verb === 'insert' ? Plus : verb === 'update' ? Pencil : Trash2, tone: verb === 'insert' ? 'on' : verb === 'delete' ? 'bad' : 'edit', title: head, name: d.name, bits, changed };
  };

  const groups = useMemo(() => {
    const out = [];
    rows.forEach(r => { const k = dayKey(r.at); const g = out[out.length - 1]; if (g && g.key === k) g.items.push(r); else out.push({ key: k, label: dayLabel(r.at), items: [r] }); });
    return out;
  }, [rows]);

  return <div className="activity-page">
    <PageHeading eyebrow="YOUR ACCOUNT" title="Recent activity" subtitle="What you added, edited or deleted, and when you signed in. Only you can see this."
      actions={<button type="button" className="btn btn-secondary" onClick={() => load(false)} disabled={loading}><RefreshCw size={16} /> Refresh</button>} />
    <Tabs label="Show" value={op} onChange={k => { setOp(k); setRows([]); }} items={FILTERS} />
    <section className="panel activity-panel">
      {error ? <div className="smi-empty"><span className="smi-empty-ic"><History size={18} /></span><p>{error}</p></div>
        : !rows.length && loading ? <p className="small-muted activity-loading">Loading…</p>
        : !rows.length ? <div className="smi-empty"><span className="smi-empty-ic"><History size={18} /></span><p>Nothing here yet. Your changes show up as you make them.</p></div>
        : groups.map(g => <div className="activity-day" key={g.key}>
          <h3 className="activity-day-label">{g.label}</h3>
          <ul className="activity-list">{g.items.map((r, i) => { const x = describe(r); const Icon = x.icon; return <li className="activity-row" key={`${r.at}-${i}`}>
            <span className={`activity-ic is-${x.tone}`}><Icon size={15} /></span>
            <div className="activity-main">
              <p className="activity-title">{x.title}{x.name && <> · <b>{x.name}</b></>}</p>
              {x.bits.length > 0 && <p className="activity-bits">{x.bits.join(' · ')}</p>}
              {x.changed?.length > 0 && <p className="activity-changed">Changed {x.changed.join(', ')}</p>}
            </div>
            <time className="activity-time" dateTime={r.at}>{timeLabel(r.at)}</time>
          </li>; })}</ul>
        </div>)}
      {more && <div className="logs-more"><button type="button" className="btn btn-secondary btn-sm" disabled={loading} onClick={() => load(true, rows[rows.length - 1]?.at)}>{loading ? 'Loading…' : 'Show older'}</button></div>}
    </section>
  </div>;
}
