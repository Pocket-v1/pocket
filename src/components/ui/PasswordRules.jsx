import { Check, Circle } from '../../lib/icons.jsx';

export const passwordRules = pw => [
  { key: 'len', label: 'At least 8 characters', ok: pw.length >= 8 },
];
export const passwordOk = pw => passwordRules(pw).every(r => r.ok);

export function PasswordRules({ value = '' }) {
  const rules = passwordRules(value);
  const done = rules.filter(r => r.ok).length;
  const label = ['Too weak', 'Weak', 'Okay', 'Good', 'Strong'][done];
  return <div className="pw-rules" aria-live="polite">
    <div className="pw-meter" data-level={done}><i/><i/><i/><i/><b>{value ? label : 'Password strength'}</b></div>
    <ul>{rules.map(r => <li key={r.key} className={r.ok ? 'ok' : ''}>{r.ok ? <Check size={13}/> : <Circle size={11}/>}{r.label}</li>)}</ul>
  </div>;
}
