import { useState } from 'react';
import { CalendarDays, CreditCard, Pencil, Plus, Repeat2, Trash2 } from '../../lib/icons.jsx';
import { MetricCard } from '../../components/ui/MetricCard.jsx';
import { PageHeading } from '../../components/ui/PageHeading.jsx';
import { isCard, isLiability } from '../../lib/credit.js';
import { isGoalsAccount } from '../../lib/features.js';
import { fmt, localISODate, shortDate } from '../../lib/format.js';

export function RecurringPage(p){
 const {accounts=[],recurring,setModal,setEditing,removeRecord,markRecurringPaid,paidBusy,deleteRecurringPayment,toggleRecurringActive}=p;
 const live=recurring.filter(r=>r.is_active!==false);
 const [payTarget,setPayTarget]=useState(null),[payAcc,setPayAcc]=useState(''),[payRecord,setPayRecord]=useState(true),[payMode,setPayMode]=useState('full'),[payPart,setPayPart]=useState('');
 const spendable=accounts.filter(a=>(!isLiability(a)||isCard(a))&&!isGoalsAccount(a));
 const left=r=>Math.max(0,Number(r.amount||0)-Number(r.paid_amount||0));
 const openPay=r=>{setPayTarget(r);setPayAcc(r.account_id||spendable[0]?.id||'');setPayRecord(true);setPayMode('full');setPayPart('')};
 const partNum=Number(payPart)||0,partOk=payMode==='full'||(partNum>0&&partNum<left(payTarget||{}));
 const confirmPay=async()=>{const r=payTarget;if(payRecord&&!payAcc)return;setPayTarget(null);await markRecurringPaid(r,{accountId:payAcc,record:payRecord,amount:payMode==='part'?partNum:undefined})};
 const total=live.reduce((s,r)=>s+Number(r.amount||0)*(r.frequency==='Weekly'?52/12:r.frequency==='Quarterly'?1/3:r.frequency==='Yearly'?1/12:1),0);
 const today=localISODate();
 // Status by how close the due date is: Overdue (passed), Due (within 7 days), Upcoming (later).
const billStatus=r=>{
  if(r.is_active===false)return {label:'Paused',cls:''};
  if(isPaid(r))return {label:'Paid',cls:'status-good'};
  if(Number(r.paid_amount)>0)return {label:'Part paid',cls:'status-pending'};
  if(!r.next_due_date)return {label:'Due',cls:'status-pending'};
  const days=Math.round((new Date(`${r.next_due_date}T12:00:00`)-new Date(`${today}T12:00:00`))/86400000);
  if(days<0)return {label:'Overdue',cls:'status-bad'};
  if(days<=7)return {label:'Due',cls:'status-pending'};
  return {label:'Upcoming',cls:'status-brand'};
};
const isPaid=r=>Boolean(r.last_paid_date&&r.next_due_date&&r.last_paid_date<r.next_due_date&&today<r.next_due_date) || Boolean(r.paid_this_cycle&&!r.next_due_date);
 const awaiting=live.filter(r=>!isPaid(r)).length;
 return <><PageHeading eyebrow="RECURRING COMMITMENTS" title="Subscriptions & bills" subtitle="Track subscriptions, recurring bills, renewals, and what is coming next." actions={<button className="btn btn-primary" onClick={()=>{setEditing(null);setModal('recurring')}}><Plus size={17}/> Add payment</button>}/>
 <div className="metric-grid three"><MetricCard label="Monthly commitments" value={fmt(total)} icon={Repeat2} tone="blue" note="estimated monthly equivalent"/><MetricCard label="Active payments" value={live.length} icon={CreditCard} tone="purple" note="tracked recurring items"/><MetricCard label="Awaiting payment" value={awaiting} icon={CalendarDays} tone="orange" note="this cycle"/></div>
 <section className="panel table-panel"><div className="panel-header section-header"><div><h2>All recurring payments</h2><p>Mark each item paid when you complete it. Auto-pay is a tracker only; Pocket does not move money.</p></div></div><div className="table-wrap"><table className="data-table rec-table"><thead><tr><th>Payment</th><th>Frequency</th><th>Next due</th><th>Amount</th><th>Auto-pay</th><th>Status</th><th>Active</th><th>Actions</th></tr></thead><tbody>{recurring.map(r=><tr key={r.id} data-focus={`recurring-${r.id}`} className={r.is_active===false?'rec-off':''}><td data-label="Payment"><div className="transaction-name"><span className="tx-avatar tx-expense"><Repeat2 size={16}/></span><span><b>{r.name}</b><small>{r.category}{r.essential?' · Essential':' · Optional'}</small><small className="rec-meta">{r.frequency} · Due {shortDate(r.next_due_date)}{r.auto_pay?' · Auto-pay':''}</small></span></div></td><td data-label="Frequency">{r.frequency}</td><td data-label="Next due">{shortDate(r.next_due_date)}{r.pay_by_date&&<small className={`pay-by ${!isPaid(r)&&r.pay_by_date<today?'late':''}`}>Pay by {shortDate(r.pay_by_date)}</small>}</td><td data-label="Amount"><b>{fmt(r.amount)}</b>{Number(r.paid_amount)>0&&!isPaid(r)&&<small className="pay-by">{fmt(r.paid_amount)} paid · {fmt(left(r))} left</small>}</td><td data-label="Auto-pay">{r.auto_pay?<span className="status-tag status-good">Enabled</span>:<span className="text-muted">Manual</span>}</td><td data-label="Status">{(()=>{const st=billStatus(r);return <span className={`status-tag ${st.cls}`}>{st.label}</span>;})()}</td><td data-label="Active"><button type="button" role="switch" aria-checked={r.is_active!==false} aria-label={`${r.is_active===false?'Activate':'Pause'} ${r.name}`} className={`switch ${r.is_active!==false?'on':''}`} onClick={()=>toggleRecurringActive(r)}><i/></button></td><td data-label="" className="rec-actions"><div className="row-actions"><button className="btn btn-sm btn-secondary" onClick={()=>openPay(r)} disabled={paidBusy.includes(r.id)} title={isPaid(r)?'Paid for this cycle. Pay again to pay the next one early.':undefined}>{paidBusy.includes(r.id)?'Saving…':'Pay'}</button><button className="icon-btn" onClick={()=>{setEditing(r);setModal('recurring')}}><Pencil size={15}/></button><button className="icon-btn danger-hover" onClick={()=>deleteRecurringPayment(r)}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div></section>
 {payTarget&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setPayTarget(null)}}><section className="modal pay-modal" role="dialog" aria-modal="true" aria-labelledby="pay-title"><div className="modal-head"><div><h2 id="pay-title">Pay “{payTarget.name}”</h2><p>{fmt(left(payTarget))} left{Number(payTarget.paid_amount)>0?` of ${fmt(payTarget.amount)}`:''} · due {shortDate(payTarget.next_due_date)}{payTarget.pay_by_date?` · pay by ${shortDate(payTarget.pay_by_date)}`:''}</p></div></div>
  <div className="pay-modes" role="group" aria-label="How much to pay"><button type="button" className={`tx-subcategory-card ${payMode==='full'?'selected':''}`} onClick={()=>setPayMode('full')}>Pay all · {fmt(left(payTarget))}</button><button type="button" className={`tx-subcategory-card ${payMode==='part'?'selected':''}`} onClick={()=>setPayMode('part')}>Pay part</button></div>
  {payMode==='part'&&<label className="field"><span>Amount to pay now</span><input autoFocus type="number" inputMode="decimal" min="0.01" step="0.01" max={left(payTarget)} value={payPart} onChange={e=>setPayPart(e.target.value)} placeholder="e.g. 500"/><small className="field-help">{partNum>0&&partNum<left(payTarget)?`${fmt(left(payTarget)-partNum)} will stay on the bill.`:`Enter less than ${fmt(left(payTarget))}. To settle everything choose “Pay all”.`}</small></label>}
  <label className="pay-check"><input type="checkbox" checked={payRecord} onChange={e=>setPayRecord(e.target.checked)}/><span><b>Also record it as an expense</b><small>Adds a transaction and takes the money out of the account below.</small></span></label>
  {payRecord&&<label className="field"><span>Paid from</span><select value={payAcc} onChange={e=>setPayAcc(e.target.value)}><option value="">Choose an account</option>{spendable.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
  <div className="modal-actions"><button type="button" className="btn btn-secondary" onClick={()=>setPayTarget(null)}>Cancel</button><button type="button" className="btn btn-primary" disabled={(payRecord&&!payAcc)||!partOk} onClick={confirmPay}>{payMode==='part'?'Pay part':'Mark paid'}</button></div></section></div>}
</>;
}