import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react';
import { api } from './lib/api';

type Report = {
  id:string; student_username:string|null; question_id:string; subject:string; question_text:string;
  options:string[]; selected_option:number|null; reason:string; details:string|null; status:string; created_at:string;
};
const reasonLabels:Record<string,string> = {
  incorrect_answer:'Possible incorrect answer', unclear_question:'Unclear question', wrong_options:'Problem with options',
  duplicate_question:'Possible duplicate', formatting_issue:'Spelling / formatting', other:'Other'
};
export default function CbtQuestionReportsAdmin() {
  const [items,setItems]=useState<Report[]>([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [filter,setFilter]=useState('open');
  const load=useCallback(async()=>{
    setLoading(true);setError('');
    try { const result=await api.edgeFunction('eduken-cbt-reports','GET'); setItems(Array.isArray(result.data?.items)?result.data.items:[]); }
    catch(e){setError(e instanceof Error?e.message:'Could not load question reports.');}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void load();},[load]);
  const update=async(report:Report,status:string)=>{
    setError('');setMessage('');
    try { await api.edgeFunction('eduken-cbt-reports','PATCH',{id:report.id,status});setMessage('Report status updated.');await load(); }
    catch(e){setError(e instanceof Error?e.message:'Could not update report.');}
  };
  const shown=items.filter(item=>filter==='all'||item.status===filter);
  return <section className="system-settings-panel cbt-report-admin" aria-label="Student CBT question reports">
    <div className="analytics-toolbar"><div><h3><ShieldAlert size={18}/> Student question reports</h3><p>Reports submitted from CBT sessions. Review the question snapshot before deciding whether the question bank needs correction.</p></div><div className="analytics-controls"><label>State <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="open">Open</option><option value="reviewing">Reviewing</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option><option value="all">All loaded</option></select></label><button className="secondary" onClick={()=>void load()} disabled={loading}><RefreshCw size={16}/>{loading?'Loading…':'Refresh reports'}</button></div></div>
    {error?<div className="analytics-error" role="alert">{error}</div>:null}
    {message?<div className="system-setting-row" role="status"><CheckCircle2 size={17}/>{message}</div>:null}
    {loading&&items.length===0?<div className="admin-empty">Loading reports…</div>:shown.length===0?<div className="admin-empty">No {filter==='all'?'':'matching '}reports in this view.</div>:<div className="system-settings-list">{shown.map(report=><article className="system-setting-row cbt-report-admin-item" key={report.id}>
      <div className="system-setting-copy"><b>{report.subject} · {reasonLabels[report.reason]||report.reason}</b><small>{report.student_username?'@'+report.student_username:'Student'} · {new Date(report.created_at).toLocaleString('en-NG',{dateStyle:'medium',timeStyle:'short'})} · Question ID: {report.question_id}</small><p>{report.question_text}</p><small>{(report.options||[]).map((option,index)=>String.fromCharCode(65+index)+'. '+option).join(' · ')}</small>{report.selected_option!==null?<small>Student selected: {report.options?.[report.selected_option]||'Option '+(report.selected_option+1)}</small>:null}{report.details?<small>Student note: {report.details}</small>:null}<small>State: <b>{report.status}</b></small></div>
      <div className="analytics-controls">{report.status!=='reviewing'?<button className="secondary" onClick={()=>void update(report,'reviewing')}>Mark reviewing</button>:null}{report.status!=='resolved'?<button className="primary" onClick={()=>void update(report,'resolved')}>Resolve</button>:null}{report.status!=='dismissed'?<button className="secondary" onClick={()=>void update(report,'dismissed')}>Dismiss</button>:null}</div>
    </article>)}</div>}
  </section>;
}
