// Turns a stored activity line into words people read. Only what happened, never money details.
const WHAT = { transaction: 'transaction', account: 'account', debt: 'debt', budget: 'budget', goal: 'goal', bill: 'bill', loan: 'loan' };
const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

export function activityLine(action, detail = {}) {
  const [op, obj] = String(action || '').split(' ');
  const verb = op === 'insert' ? 'Added' : op === 'update' ? 'Edited' : op === 'delete' ? 'Deleted' : null;
  if (!verb) return { title: cap(action), tag: 'Account', tone: 'muted' };
  const thing = WHAT[obj] || obj || '';
  const kind = detail?.type ? `${detail.type.toLowerCase()} ` : '';
  const article = kind ? (/^[aeiou]/.test(kind) ? 'an ' : 'a ') : (/^[aeiou]/.test(thing) ? 'an ' : 'a ');
  return { title: `${verb} ${article}${kind}${thing}`, tag: verb, tone: op === 'delete' ? 'bad' : op === 'insert' ? 'on' : 'muted' };
}

export function logWhen(iso) {
  try { return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
}
