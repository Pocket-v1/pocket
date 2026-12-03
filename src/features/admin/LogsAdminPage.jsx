import { useCallback, useEffect, useState } from 'react';
import { PageHeading } from '../../components/ui/PageHeading.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { History, AlertTriangle, Sparkles, MessageSquare, RefreshCw, Search, X } from '../../lib/icons.jsx';

// Admin → Logs: one list per kind, newest first, 100 at a time.
const KINDS = [
  { key: 'activity', label: 'Activity', icon: History, empty: 'Nothing yet. Adding, editing and deleting shows up here.' },
  { key: 'error', label: 'Errors', icon: AlertTriangle, empty: 'No errors. Good news.' },
  { key: 'ai', label: 'Pocket AI', icon: Sparkles, empty: 'No Pocket AI messages yet.' },
  { key: 'sms', label: 'Bank SMS', icon: MessageSquare, empty: 'No bank messages yet.' },
];
const PAGE = 100;

const when = iso => { try { const d = new Date(iso); return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

// Only what happened is shown, never money details or message text (privacy).
const WHAT = { transaction: 'a transaction', account: 'an account', debt: 'a debt', budget: 'a budget', goal: 'a goal', bill: 'a bill', loan: 'a loan' };
function line(kind, r) {
  const d = r.detail || {};
  if (kind === 'activity') {
    const [op, obj] = String(r.action).split(' ');
    const verb = op === 'insert' ? 'Added' : op === 'update' ? 'Edited' : op === 'delete' ? 'Deleted' : null;
    const title = verb ? `${verb} ${d.type ? `${d.type.toLowerCase()} ` : ''}${(WHAT[obj] || obj || '').replace(/^an? /, d.type ? '' : '$&')}`.trim() : cap(r.action);
    return { title, sub: '', tone: op === 'delete' ? 'bad' : op === 'insert' ? 'on' : 'muted', tag: verb || 'Account' };
  }
  if (kind === 'error') return { title: d.message || r.action, sub: [d.where, d.page].filter(Boolean).join(' · '), tone: 'bad', tag: 'Error' };
  if (kind === 'ai') return { title: r.action === 'record' ? 'Asked Pocket AI to record something' : 'Asked Pocket AI a question', sub: d.drafts ? `${d.drafts} draft${d.drafts === 1 ? '' : 's'} made` : '', tone: 'muted', tag: r.action === 'record' ? 'Record' : 'Question' };
  return { title: `${d.type ? `${d.type} message` : 'Message'} from ${d.sender || 'a bank'}`, sub: d.read === false ? 'Could not read the amount' : '', tone: r.action === 'approved' ? 'on' : r.action === 'dismissed' ? 'muted' : d.read === false ? 'bad' : 'warn', tag: r.action === 'pending' ? 'Waiting' : cap(r.action) };
}

export function LogsAdminPage({ supabase }) {
  const [kind, setKind] = useState('activity');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (append = false, before = null) => {
    if (!supabase) return;
    setLoading(true); setError('');
    const { data, error: e } = await supabase.rpc('admin_logs', { p_kind: kind, p_limit: PAGE, p_before: before, p_q: q.trim() || null });
    setLoading(false);
    if (e) { setError('Could not load the logs. Refresh and try again.'); return; }
    const list = Array.isArray(data) ? data : [];
    setRows(o => (append ? [...o, ...list] : list));
    setMore(list.length === PAGE);
  }, [supabase, kind, q]);

  useEffect(() => { const t = setTimeout(() => load(false), q ? 300 : 0); return () => clearTimeout(t); }, [load, q]);

  const meta = KINDS.find(k => k.key === kind);
  const Icon = meta.icon;
  return <div className="logs-admin">
    <PageHeading eyebrow="ADMIN" title="Logs" subtitle="What happens in Pocket, without anyone\u2019s money details or messages. Kept for 90 days."
      actions={<button type="button" className="btn btn-secondary" onClick={() => load(false)} disabled={loading}><RefreshCw size={16} className={loading ? 'spin' : ''} /> Refresh</button>} />
    <Tabs label="Log type" value={kind} onChange={k => { setKind(k); setRows([]); }} items={KINDS.map(k => ({ key: k.key, label: k.label }))} />
    <section className="panel logs-panel">
      <div className="logs-toolbar"><div className="search-field"><Search size={17} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name" aria-label="Search logs" />{q && <button type="button" className="icon-btn" onClick={() => setQ('')} aria-label="Clear search"><X size={14} /></button>}</div></div>
      {error ? <div className="smi-empty"><span className="smi-empty-ic"><AlertTriangle size={18} /></span><p>{error}</p></div>
        : !rows.length && loading ? <p className="small-muted logs-loading">Loading…</p>
        : !rows.length ? <div className="smi-empty"><span className="smi-empty-ic"><Icon size={18} /></span><p>{q ? 'Nothing matches your search.' : meta.empty}</p></div>
        : <ul className="logs-list">{rows.map((r, i) => { const l = line(kind, r); return <li className="logs-row" key={`${r.at}-${i}`}>
            <span className={`sms-pill ${l.tone}`}>{l.tag}</span>
            <div className="logs-main"><b title={l.title}>{l.title || '—'}</b>{l.sub && <small>{l.sub}</small>}</div>
            <div className="logs-meta"><b>{r.who || 'Unknown user'}</b><small>{when(r.at)}</small></div>
          </li>; })}</ul>}
      {more && <div className="logs-more"><button type="button" className="btn btn-secondary btn-sm" disabled={loading} onClick={() => load(true, rows[rows.length - 1]?.at)}>{loading ? 'Loading…' : 'Show older'}</button></div>}
    </section>
  </div>;
}
