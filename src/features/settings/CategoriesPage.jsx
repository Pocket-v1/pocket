import { useEffect, useState } from 'react';
import { PageHeading } from '../../components/ui/PageHeading.jsx';
import { MetricCard } from '../../components/ui/MetricCard.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { ModalShell } from '../../components/modals/ModalShell.jsx';
import { Field } from '../../components/ui/Field.jsx';
import { Layers, Pencil, Plus, Tags, Trash2, X } from '../../lib/icons.jsx';
import { ExpenseCategoriesPage } from './ExpenseCategoriesPage.jsx';
import { CategoryIcon } from '../../components/ui/CategoryIcon.jsx';
import { EmojiPicker } from '../../components/ui/EmojiPicker.jsx';
import { getCategoryIcon, hasCustomIcon, renameCategoryIconKeys, saveCategoryIcon } from '../../lib/categoryIcons.js';
import { defaultIncomeCategories, incomeCategories, incomeSubcategories, setIncomeCategoriesOverride } from '../../lib/categories.js';

// Category page: one heading, two tabs. Expense keeps its own editor; Income is a simple list saved in user settings.
export function CategoriesPage({ session, supabase }) {
  const [tab, setTab] = useState('expense');
  const tabs = <Tabs label="Category type" value={tab} onChange={setTab} items={[{ key: 'expense', label: 'Expense' }, { key: 'income', label: 'Income' }]} />;
  if (tab === 'expense') return <ExpenseCategoriesPage session={session} supabase={supabase} title="Category" tabs={tabs} />;
  return <IncomeCategories session={session} supabase={supabase} tabs={tabs} />;
}

function IncomeCategories({ session, supabase, tabs }) {
  const uid = session?.user?.id;
  const snapshot = () => incomeCategories.map(name => ({ name, subs: [...(incomeSubcategories[name] || [])] }));
  const [items, setItems] = useState(snapshot);
  const list = items.map(x => x.name);
  const [subDraft, setSubDraft] = useState({});
  const [iconEdit, setIconEdit] = useState(null); // {name, parent}
  const [iconDraft, setIconDraft] = useState('');
  const iconKeyOf = x => (x.parent ? `${x.parent}::${x.name}` : x.name);
  const saveIcon = async value => { if (supabase && uid) await saveCategoryIcon(supabase, uid, iconKeyOf(iconEdit), value); setIconEdit(null); };
  const [modal, setModal] = useState(null); // {mode:'add'} | {mode:'edit', name} | {mode:'delete', name}
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    if (!supabase || !uid) return;
    supabase.from('user_settings').select('settings').eq('user_id', uid).maybeSingle().then(({ data }) => {
      const saved = data?.settings?.incomeCategories;
      if (alive && Array.isArray(saved) && saved.length) { setIncomeCategoriesOverride(saved); setItems(snapshot()); }
    }, () => {});
    return () => { alive = false; };
  }, [supabase, uid]);

  const save = async next => {
    if (!supabase || !uid) { setError('Sign in to save categories.'); return false; }
    setBusy(true); setError('');
    const { data: row, error: readErr } = await supabase.from('user_settings').select('settings').eq('user_id', uid).maybeSingle();
    if (readErr) { setBusy(false); setError('Could not save. Check your connection and try again.'); return false; }
    const settings = { ...(row?.settings && typeof row.settings === 'object' ? row.settings : {}), incomeCategories: next };
    const { error: e } = await supabase.from('user_settings').upsert({ user_id: uid, settings, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    setBusy(false);
    if (e) { setError('Could not save. Check your connection and try again.'); return false; }
    setIncomeCategoriesOverride(next); setItems(snapshot()); return true;
  };

  const v = name.trim();
  const taken = v && list.some(c => c.toLowerCase() === v.toLowerCase() && !(modal?.mode === 'edit' && modal.name.toLowerCase() === v.toLowerCase()));
  const submit = async e => {
    e.preventDefault();
    if (!v || taken) return;
    const next = modal.mode === 'add' ? [...items, { name: v, subs: [] }] : items.map(c => (c.name === modal.name ? { ...c, name: v } : c));
    if (await save(next)) { if (modal.mode === 'edit' && modal.name !== v && supabase && uid) await renameCategoryIconKeys(supabase, uid, modal.name, v); setModal(null); }
  };
  const remove = async () => { if (await save(items.filter(c => c.name !== modal.name))) setModal(null); };
  const addSub = async cat => {
    const v2 = String(subDraft[cat] || '').trim(); if (!v2) return;
    const cur = items.find(c => c.name === cat);
    if (cur.subs.some(x => x.toLowerCase() === v2.toLowerCase())) { setError(`“${v2}” is already under ${cat}.`); return; }
    if (await save(items.map(c => (c.name === cat ? { ...c, subs: [...c.subs, v2] } : c)))) setSubDraft(o => ({ ...o, [cat]: '' }));
  };
  const removeSub = (cat, sub) => save(items.map(c => (c.name === cat ? { ...c, subs: c.subs.filter(x => x !== sub) } : c)));
  const isDefault = c => defaultIncomeCategories.some(d => d.toLowerCase() === c.toLowerCase());

  return <div className="category-admin-page">
    <PageHeading eyebrow="ADMINISTRATION" title="Category" subtitle="Manage the income categories used across Pocket."
      actions={<button className="btn btn-primary" onClick={() => { setModal({ mode: 'add' }); setName(''); setError(''); }}><Plus size={16} /> Add category</button>} />
    {tabs}
    {error && !modal && <div className="workspace-error" role="alert">{error}</div>}
    <div className="metric-grid metric-grid-2">
      <MetricCard label="Categories" value={list.length} icon={Layers} note="Used for income transactions" />
      <MetricCard label="Subcategories" value={items.reduce((n, c) => n + c.subs.length, 0)} icon={Tags} tone="purple" note="Across all categories" />
    </div>
    <div className="category-admin-list">
      {items.map(({ name: c, subs }) => <section className="category-admin-card" key={c}>
        <div className="category-admin-card-head">
          <div className="category-enabled"><button type="button" className="category-icon-tile cat-icon-btn" title="Change icon" aria-label={`Change icon for ${c}`} onClick={() => { setIconEdit({ name: c, parent: null }); setIconDraft(getCategoryIcon(c)); }}><CategoryIcon name={c} size={24} /></button><span className="category-name-copy"><b>{c}</b><small>{subs.length} subcategor{subs.length === 1 ? 'y' : 'ies'}{isDefault(c) ? ' · Default' : ''}</small></span></div>
          <div className="row-actions">
            <button type="button" className="icon-btn" aria-label={`Rename ${c}`} onClick={() => { setModal({ mode: 'edit', name: c }); setName(c); setError(''); }}><Pencil size={15} /></button>
            <button type="button" className="icon-btn danger-hover" aria-label={`Delete ${c}`} disabled={list.length <= 1} onClick={() => { setModal({ mode: 'delete', name: c }); setError(''); }}><Trash2 size={15} /></button>
          </div>
        </div>
        <div className="subcategory-chip-list">
          {subs.map(sub => <span className="subcategory-chip" key={sub}><button type="button" className="chip-icon" title="Change icon" aria-label={`Change icon for ${sub}`} onClick={() => { setIconEdit({ name: sub, parent: c }); setIconDraft(getCategoryIcon(sub, c)); }}><CategoryIcon name={sub} parent={c} size={15} /></button>{sub}<button type="button" title="Delete subcategory" aria-label={`Delete ${sub}`} disabled={busy} onClick={() => removeSub(c, sub)}><X size={12} /></button></span>)}
          {!subs.length && <span className="category-no-subcategories">No subcategories yet</span>}
        </div>
        <form className="income-sub-add" onSubmit={e => { e.preventDefault(); addSub(c); }}>
          <input aria-label={`New subcategory for ${c}`} placeholder="New subcategory" maxLength={50} value={subDraft[c] || ''} onChange={e => setSubDraft(o => ({ ...o, [c]: e.target.value }))} />
          <button type="submit" className="btn btn-secondary btn-sm" disabled={busy || !String(subDraft[c] || '').trim()}><Plus size={14} /> Add</button>
        </form>
      </section>)}
    </div>
    {iconEdit && <ModalShell title="Change icon" subtitle={iconEdit.parent ? `${iconEdit.parent} › ${iconEdit.name}` : iconEdit.name} onClose={() => setIconEdit(null)}>
      <div><EmojiPicker value={iconDraft} onChange={setIconDraft} /></div>
      <div className="modal-actions" style={{ marginTop: 16 }}>
        {hasCustomIcon(iconEdit.name, iconEdit.parent) && <button type="button" className="btn btn-secondary" onClick={() => saveIcon('')}>Reset</button>}
        <button type="button" className="btn btn-secondary" onClick={() => setIconEdit(null)}>Cancel</button>
        <button type="button" className="btn btn-primary" onClick={() => saveIcon(iconDraft)}>Save icon</button>
      </div>
    </ModalShell>}
    {modal && modal.mode !== 'delete' && <ModalShell title={modal.mode === 'add' ? 'Add income category' : 'Rename category'} subtitle={modal.mode === 'add' ? 'It shows up when you add income.' : 'Past transactions keep their old name.'} onClose={() => setModal(null)}>
      <form className="auth-form" onSubmit={submit}>
        <Field label="Category name"><input autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={50} placeholder="e.g. Rent income" /></Field>
        {taken && <p className="category-wizard-error">“{v}” already exists.</p>}
        {error && <div className="workspace-error" role="alert">{error}</div>}
        <div className="modal-actions"><button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Cancel</button><button className="btn btn-primary" type="submit" disabled={!v || taken || busy}>{busy ? 'Saving…' : modal.mode === 'add' ? 'Add category' : 'Save'}</button></div>
      </form>
    </ModalShell>}
    {modal?.mode === 'delete' && <ModalShell title={`Delete “${modal.name}”?`} subtitle="Past transactions keep this name. It just won’t show when you add new income." onClose={() => setModal(null)}>
      {error && <div className="workspace-error" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Cancel</button><button type="button" className="btn btn-danger" disabled={busy} onClick={remove}>{busy ? 'Deleting…' : 'Delete category'}</button></div>
    </ModalShell>}
  </div>;
}
