import { useEffect, useRef, useState } from 'react';
import { api, usesIsolatedTestBackend } from './lib/api';
import { formatNigeriaDate } from './lib/date-format';
import { CheckCircle2, FileSpreadsheet, Plus, RefreshCw, Save, Search, ShieldCheck, Upload, X } from 'lucide-react';

type Question = {
  id?: string; import_batch_id?: string; exam_type: string; subject: string; topic: string; subtopic?: string;
  question_text: string; options: Record<string,string>; correct_option: string;
  explanation: string; difficulty: string; source_type: string; source_name: string;
  source_year: number | string | null; provenance_notes: string; licensing_notes: string; status: string;
};
const blank = (): Question => ({ exam_type:'JAMB', subject:'', topic:'', subtopic:'', question_text:'', options:{A:'',B:'',C:'',D:''}, correct_option:'A', explanation:'', difficulty:'medium', source_type:'original', source_name:'', source_year:'', provenance_notes:'', licensing_notes:'', status:'draft' });
const statuses = ['draft','reviewed','approved','published','unpublished'];
function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i=0;i<text.length;i++) {
    const c=text[i];
    if (c === '"' && quoted && text[i+1] === '"') { cell += '"'; i++; }
    else if (c === '"') quoted = !quoted;
    else if (c === ',' && !quoted) { row.push(cell); cell=''; }
    else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && text[i+1] === '\n') i++;
      row.push(cell); if (row.some(v=>v.trim())) rows.push(row); row=[]; cell='';
    } else cell += c;
  }
  row.push(cell); if (row.some(v=>v.trim())) rows.push(row);
  if (rows.length < 2) throw new Error('CSV must contain a header row and at least one question row.');
  const headers = rows[0].map(h=>h.trim().toLowerCase());
  return rows.slice(1).map(values => {
    const item: Record<string,string> = {};
    headers.forEach((header,i)=>item[header] = (values[i] || '').trim());
    return {
      exam_type:item.exam_type || 'JAMB', subject:item.subject, topic:item.topic, subtopic:item.subtopic,
      question_text:item.question_text,
      options:{A:item.option_a || item.a, B:item.option_b || item.b, C:item.option_c || item.c, D:item.option_d || item.d},
      correct_option:item.correct_option, explanation:item.explanation, difficulty:item.difficulty || 'medium',
      source_type:item.source_type || 'original', source_name:item.source_name, source_year:item.source_year,
      provenance_notes:item.provenance_notes, licensing_notes:item.licensing_notes,
    };
  });
}
export default function CbtQuestionBankAdmin() {
  const [items,setItems] = useState<Question[]>([]);
  const [form,setForm] = useState<Question | null>(null);
  const [filter,setFilter] = useState('all');
  const [search,setSearch] = useState('');
  const [page,setPage] = useState(0);
  const [total,setTotal] = useState(0);
  const pageSize = 50;
  const [loading,setLoading] = useState(false);
  const [saving,setSaving] = useState(false);
  const [message,setMessage] = useState('');
  const [error,setError] = useState('');
  const [importResult,setImportResult] = useState<any>(null);
  const [importHistory,setImportHistory] = useState<any[]>([]);
  const [loadingImports,setLoadingImports] = useState(false);
  const [importing,setImporting] = useState(false);
  const [filename,setFilename] = useState('');
  const [showImport,setShowImport] = useState(false);
  const [batchRows,setBatchRows] = useState<Record<string,unknown>[] | null>(null);
  const [batch41Rows,setBatch41Rows] = useState<Record<string,unknown>[] | null>(null);
  const [batch41Result,setBatch41Result] = useState<any>(null);
  const [batch41Loading,setBatch41Loading] = useState(false);
  const [batch41Error,setBatch41Error] = useState('');
  const isWoundsToWingsImport = Boolean(batchRows?.some((row:any) => String(row.topic || '').trim().toLowerCase() === 'wounds to wings'));
  const [bookFile,setBookFile] = useState<File | null>(null);
  const [bookUploading,setBookUploading] = useState(false);
  const [bookUploadMessage,setBookUploadMessage] = useState('');
  const [bookUploadError,setBookUploadError] = useState('');
  const requestSequence = useRef(0);
  const load = async () => {
    const requestId = ++requestSequence.current;
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(pageSize) });
      if (filter !== 'all') params.set('status', filter);
      if (search.trim()) params.set('q', search.trim());
      const result = await api.get('/api/admin/cbt/questions?' + params.toString());
      if (requestId !== requestSequence.current) return;
      setItems(result.data?.items || []);
      setTotal(Number(result.data?.total || 0));
    } catch(e) {
      if (requestId === requestSequence.current) setError(e instanceof Error ? e.message : 'Could not load question bank.');
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  };
  const loadImportHistory = async () => {
    setLoadingImports(true);
    try {
      const result = await api.get('/api/admin/cbt/imports');
      setImportHistory(result.data?.items || []);
    } catch(e) {
      setError(e instanceof Error ? e.message : 'Could not load import history.');
    } finally {
      setLoadingImports(false);
    }
  };
  useEffect(()=>{ void load(); return () => { requestSequence.current += 1; }; },[filter,page,search]);
  useEffect(()=>{ void loadImportHistory(); },[]);
  // Preview-only convenience: preload the prepared Wounds to Wings CSV so the
  // administrator only needs to trigger the explicit no-write validation.
  useEffect(()=>{
    if (!usesIsolatedTestBackend) return;
    let cancelled = false;
    const preload = async () => {
      try {
        const response = await fetch('/cbt/wounds-to-wings-100-question-master.csv', { cache: 'no-store' });
        if (!response.ok) throw new Error('The prepared Wounds to Wings CSV could not be loaded.');
        const rows = parseCsv(await response.text());
        if (rows.length !== 100 || rows.some((row:any) =>
          String(row.topic || '').trim().toLowerCase() !== 'wounds to wings' ||
          row.source_type !== 'original' || !row.question_text || !row.explanation
        )) {
          throw new Error('The prepared Wounds to Wings file failed its 100-question safety check.');
        }
        if (cancelled) return;
        setFilename('wounds-to-wings-100-question-master.csv');
        setBatchRows(rows);
        setShowImport(true);
        setMessage('100 Wounds to Wings questions are ready. Select “Validate only — no save” to run the no-write check. Nothing has been imported.');
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not preload the Wounds to Wings validation file.');
      }
    };
    void preload();
    return () => { cancelled = true; };
  }, []);
  useEffect(()=>{
    if (!usesIsolatedTestBackend) return;
    let cancelled = false;
    const preloadBatch41 = async () => {
      setBatch41Loading(true); setBatch41Error('');
      try {
        const response = await fetch('/cbt/batch-41-mathematics-english.csv', { cache: 'no-store' });
        if (!response.ok) throw new Error('The prepared Batch 41 CSV could not be loaded.');
        const rows = parseCsv(await response.text());
        if (rows.length !== 10 || rows.some((row:any) =>
          !['Mathematics','Use of English'].includes(String(row.subject || '')) ||
          row.source_type !== 'original' || !row.question_text || !row.explanation
        )) throw new Error('Batch 41 failed its exact 10-row safety check. No validation request was made.');
        if (!cancelled) setBatch41Rows(rows);
      } catch (e) {
        if (!cancelled) setBatch41Error(e instanceof Error ? e.message : 'Could not prepare Batch 41.');
      } finally { if (!cancelled) setBatch41Loading(false); }
    };
    void preloadBatch41();
    return () => { cancelled = true; };
  }, []);
  const runBatch41DryRun = async () => {
    if (!usesIsolatedTestBackend || batch41Rows?.length !== 10) {
      setBatch41Error('Batch 41 validation is available only in the isolated preview after all 10 rows pass the file check.');
      return;
    }
    setBatch41Loading(true); setBatch41Error(''); setBatch41Result(null);
    try {
      const result = await api.post('/api/admin/cbt/import', {
        filename: 'batch-41-mathematics-english.csv',
        sourceLabel: 'EDUKEN Batch 41 — validation only',
        rows: batch41Rows,
        dryRun: true,
      });
      if (result.data?.dryRun !== true || result.data?.writesPerformed !== false) {
        throw new Error('The server did not confirm a no-write dry-run. No import was attempted.');
      }
      setBatch41Result(result.data);
    } catch (e) {
      setBatch41Error(e instanceof Error ? e.message : 'Batch 41 validation failed.');
    } finally { setBatch41Loading(false); }
  };
  const visible = items;
  const change = (key: keyof Question, value: any) => setForm(current => current ? ({...current,[key]:value}) : current);
  const save = async () => {
    if (!form) return;
    setSaving(true); setError(''); setMessage('');
    try {
      const result = form.id ? await api.put('/api/admin/cbt/questions/'+form.id,form) : await api.post('/api/admin/cbt/questions',form);
      setMessage(result.data?.notice || 'Question saved as a draft/reviewable record. Publishing still requires review and approval.');
      setForm(null); await load();
    } catch(e) { setError(e instanceof Error ? e.message : 'Could not save question.'); }
    finally { setSaving(false); }
  };
  const transition = async (q: Question, status: string) => {
    setError(''); setMessage('');
    try { const result = await api.put('/api/admin/cbt/questions/'+q.id,{...q,status}); setMessage(result.data?.notice || 'Question status updated.'); await load(); }
    catch(e) { setError(e instanceof Error ? e.message : 'Could not update status.'); }
  };
  const remove = async (q: Question) => {
    if (!q.id || !window.confirm('Delete this draft/unpublished question?')) return;
    try { await api.delete('/api/admin/cbt/questions/'+q.id); setMessage('Question deleted.'); await load(); }
    catch(e) { setError(e instanceof Error ? e.message : 'Could not delete question.'); }
  };
  const chooseFile = async (file?: File) => {
    if (!file) return;
    setError(''); setMessage(''); setImportResult(null);
    try { const rows=parseCsv(await file.text()); setFilename(file.name); setBatchRows(rows); setShowImport(true); }
    catch(e) { setError(e instanceof Error ? e.message : 'Could not read CSV.'); }
  };
  const uploadWoundsToWings = async () => {
    if (!bookFile) { setBookUploadError('Choose the Wounds to Wings PDF first.'); return; }
    if (bookFile.type !== 'application/pdf' && !bookFile.name.toLowerCase().endsWith('.pdf')) {
      setBookUploadError('Select the original PDF file.'); return;
    }
    if (bookFile.size < 8 || bookFile.size > 20 * 1024 * 1024) {
      setBookUploadError('The PDF must be no larger than 20 MB.'); return;
    }
    const form = new FormData();
    form.append('file', bookFile, 'wounds-to-wings-2027.pdf');
    setBookUploading(true); setBookUploadError(''); setBookUploadMessage('');
    try {
      const result = await api.upload('/api/admin/cbt/book/wounds-to-wings/upload', form);
      setBookUploadMessage('Book uploaded to private student storage. The student reader can now be tested.');
      setBookFile(null);
      const input = document.getElementById('wtw-private-pdf-upload') as HTMLInputElement | null;
      if (input) input.value = '';
    } catch(e) {
      setBookUploadError(e instanceof Error ? e.message : 'The PDF upload failed. Please try again.');
    } finally { setBookUploading(false); }
  };
  const runDryRun = async () => {
    if (!batchRows?.length) return;
    if (isWoundsToWingsImport && !usesIsolatedTestBackend) {
      setError('Wounds to Wings validation is restricted to the isolated preview. No production request was made.');
      return;
    }
    setImporting(true); setError(''); setMessage(''); setImportResult(null);
    try {
      const result = await api.post('/api/admin/cbt/import', {
        filename, sourceLabel: 'CSV admin validation only', rows: batchRows, dryRun: true,
      });
      if (result.data?.writesPerformed !== false) {
        throw new Error('The server did not confirm a no-write validation. No import was attempted.');
      }
      setImportResult({ ...result.data, dryRun: true });
      setMessage('Validation complete. No import batch or question records were written.');
    } catch(e) { setError(e instanceof Error ? e.message : 'Validation failed.'); }
    finally { setImporting(false); }
  };
  const runImport = async () => {
    if (!batchRows?.length) return;
    if (isWoundsToWingsImport && !usesIsolatedTestBackend) {
      setError('Wounds to Wings draft imports are locked to the isolated preview until the owner approves release. No production import was attempted.');
      return;
    }
    if (isWoundsToWingsImport && (
      importResult?.dryRun !== true ||
      importResult?.writesPerformed !== false ||
      importResult?.eligibleRows !== importResult?.totalRows ||
      (importResult?.errors || []).length > 0
    )) {
      setError('Run a successful no-write validation with every row eligible before importing Wounds to Wings as drafts.');
      return;
    }
    setImporting(true); setError('');
    try {
      const result=await api.post('/api/admin/cbt/import',{filename,sourceLabel:'CSV admin import',rows:batchRows});
      setImportResult({ ...result.data, dryRun: false }); setMessage('Import finished. All imported questions remain drafts until reviewed.'); setBatchRows(null); await load(); await loadImportHistory();
    } catch(e) { setError(e instanceof Error ? e.message : 'Import failed.'); }
    finally { setImporting(false); }
  };
  const PREPARED_120_FILENAME = 'EDUKEN-2026-12-08-CRS-Commerce-POA-120.csv';
  const isOfficialProduction = window.location.origin === 'https://eduken-consult.timmyjoe385.workers.dev';
  const canImportPrepared120 = usesIsolatedTestBackend || isOfficialProduction;
  const prepared120AlreadyAttempted = importHistory.some((batch:any) =>
    batch.filename === PREPARED_120_FILENAME && batch.status === 'completed'
  );
  const importPrepared120 = async () => {
    if (!canImportPrepared120 || (isOfficialProduction && usesIsolatedTestBackend)) {
      setError('Prepared 120-question import is available only in the isolated preview or the official EDUKEN production admin. No import was attempted.');
      return;
    }
    if (prepared120AlreadyAttempted) {
      setError('This exact 120-question batch already has a completed import record. Refresh import history and inspect its report; no duplicate attempt was made.');
      return;
    }
    const destination = usesIsolatedTestBackend ? 'the isolated preview database' : 'the LIVE EDUKEN database';
    if (!window.confirm('Import exactly 120 corrected CRS, Commerce and Principles of Accounts questions into ' + destination + ' as DRAFTS only?\n\nChristian Religious Studies: 40\nCommerce: 40\nPrinciples of Accounts: 40\n\nNothing will be published to students.')) return;
    setImporting(true); setError(''); setMessage(''); setImportResult(null);
    try {
      const response = await fetch('/cbt/eduken-next-120-crs-commerce-poa.csv', { cache: 'no-store' });
      if (!response.ok) throw new Error('The corrected 120-question file could not be loaded. No import was completed.');
      const rows = parseCsv(await response.text());
      const counts = rows.reduce((acc: Record<string, number>, row:any) => {
        const subject = String(row.subject || '');
        acc[subject] = (acc[subject] || 0) + 1;
        return acc;
      }, {});
      const expectedSubjects = ['Christian Religious Studies','Commerce','Principles of Accounts'];
      const wrongSubjects = Object.keys(counts).filter(subject => !expectedSubjects.includes(subject));
      if (rows.length !== 120 || wrongSubjects.length || expectedSubjects.some(subject => counts[subject] !== 40)) {
        throw new Error('Safety check stopped the import. The file must contain exactly 40 CRS, 40 Commerce and 40 Principles of Accounts questions (120 total).');
      }
      if (rows.some((row:any) => row.source_type !== 'original' || !row.question_text || !row.explanation)) {
        throw new Error('Safety check stopped the import: every row must contain an original question and an explanation.');
      }
      const result = await api.post('/api/admin/cbt/import', {
        filename: PREPARED_120_FILENAME,
        sourceLabel: usesIsolatedTestBackend ? 'EDUKEN corrected 120-question batch — isolated preview' : 'EDUKEN corrected 120-question batch — production admin',
        rows
      });
      setImportResult(result.data);
      const inserted = Number(result.data?.inserted || 0);
      const duplicates = Number(result.data?.duplicates || 0);
      const invalid = Number(result.data?.invalid || 0);
      setMessage('Import report: ' + inserted + ' inserted as drafts · ' + duplicates + ' duplicates · ' + invalid + ' invalid. No questions were published.');
      await load();
      await loadImportHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Prepared 120-question import failed.');
    } finally {
      setImporting(false);
    }
  };
  const downloadTemplate = () => {
    const csv='exam_type,subject,topic,subtopic,question_text,option_A,option_B,option_C,option_D,correct_option,explanation,difficulty,source_type,source_name,source_year,provenance_notes,licensing_notes\nJAMB,Use of English,Grammar,Nouns,"Which word is a noun?",quickly,happiness,blue,run,B,"Happiness names a state.",easy,original,,,,';
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
    const a=document.createElement('a'); a.href=url; a.download='eduken-cbt-question-template.csv'; a.click(); URL.revokeObjectURL(url);
  };
  return <section className="analytics-panel" aria-label="CBT question bank management">
    <div className="analytics-toolbar"><div><span className="tag">ADMIN ONLY · SERVER-VALIDATED</span><h2>CBT Question Bank</h2><p>Create, review and publish questions. CSV imports are checked and saved as drafts only.</p></div><div className="analytics-controls"><button className="secondary" onClick={downloadTemplate}><FileSpreadsheet size={16}/> CSV template</button><button className="secondary" onClick={()=>{setForm(blank());setError('');}}><Plus size={16}/> New question</button>{canImportPrepared120 ? <button className="primary" onClick={()=>void importPrepared120()} disabled={importing || prepared120AlreadyAttempted}><Upload size={16}/>{importing ? "Importing 120 drafts…" : prepared120AlreadyAttempted ? "120-question batch already imported" : "Import corrected 120 drafts"}</button> : null}<button className="secondary" onClick={()=>setShowImport(true)}><FileSpreadsheet size={16}/> Import other CSV</button><button className="secondary" onClick={()=>void load()} disabled={loading}><RefreshCw size={16}/> Refresh</button></div></div>
    {error ? <div className="analytics-error" role="alert"><b>Action needs attention</b><p>{error}</p></div> : null}
    {message ? <div className="system-setting-row" role="status"><CheckCircle2 size={18}/><span>{message}</span></div> : null}
    {usesIsolatedTestBackend ? <div className="system-settings-panel" style={{marginTop:18,border:"2px solid #16704a"}} aria-label="Batch 41 validation only">
      <div className="analytics-toolbar"><div><span className="tag">ISOLATED PREVIEW · NO-WRITE</span><h3>Batch 41 — Mathematics &amp; Use of English</h3><p>Validates the 10 reviewed candidate rows, required fields and existing-bank/batch duplicates. Difficulty mix is reported as an advisory for this small batch; normal import and mock-selection rules remain unchanged.</p></div><span className="tag">{batch41Rows?.length===10 ? '10 QUESTIONS READY' : batch41Loading ? 'PREPARING' : 'NOT READY'}</span></div>
      <p>{batch41Rows?.length===10 ? 'The prepared CSV passed the local 10-row file check. Nothing has been saved or imported.' : batch41Loading ? 'Loading the prepared Batch 41 CSV…' : 'The Batch 41 file is not ready.'}</p>
      {batch41Error ? <div className="analytics-error" role="alert"><b>Validation not run</b><p>{batch41Error}</p></div> : null}
      <button className="primary" style={{width:'100%',minHeight:48}} onClick={()=>void runBatch41DryRun()} disabled={batch41Loading || batch41Rows?.length!==10}>{batch41Loading ? 'Validating — no save…' : 'Validate Batch 41 only — no save'}</button>
      {batch41Result ? <div className="system-setting-row" role="status"><b>Server validation report</b><span>{batch41Result.validRows} structurally valid · {batch41Result.eligibleRows} eligible · {batch41Result.duplicates} duplicates · {batch41Result.invalid} invalid · database writes: none</span></div> : null}
      {batch41Result?.distributionAdvisory?.length ? <div className="analytics-error" role="status"><b>Difficulty distribution advisory — not a validation failure</b>{batch41Result.distributionAdvisory.map((item:any,i:number)=><small key={i}>{typeof item === 'string' ? item : JSON.stringify(item)}</small>)}</div> : null}
      {batch41Result?.errors?.length ? <div className="analytics-error" role="status"><b>Rows needing correction</b>{batch41Result.errors.slice(0,30).map((item:any,i:number)=><small key={i}>Row {item.row}: {item.errors?.join(' ') || item.type}</small>)}</div> : null}
    </div> : null}
    {usesIsolatedTestBackend ? <div className="system-settings-panel" style={{marginTop:18,border:"2px solid #16704a"}} aria-label="Wounds to Wings validation">
      <div className="analytics-toolbar"><div><h3>Wounds to Wings — 100-question validation</h3><p>This preview-only panel stays visible at the top of the question bank. Validation is read-only and will not save questions.</p></div><span className="tag">{isWoundsToWingsImport && batchRows?.length===100 ? '100 QUESTIONS READY' : 'PREPARING FILE'}</span></div>
      <p>{isWoundsToWingsImport && batchRows?.length===100 ? 'The prepared 100-question file is loaded and ready for the no-write check.' : 'Loading and checking the prepared 100-question file…'}</p>
      <button className="primary" style={{width:'100%',minHeight:48}} onClick={()=>void runDryRun()} disabled={importing || !isWoundsToWingsImport || batchRows?.length!==100}>{importing ? 'Checking — no save…' : 'Validate only — no save'}</button>
      {importResult?.dryRun ? <div className="system-setting-row" role="status"><b>Validation report:</b><span>{importResult.validRows} valid · {importResult.eligibleRows} eligible · {importResult.duplicates} duplicates · {importResult.invalid} invalid · database writes: none</span></div> : null}
    </div> : null}
    {showImport ? <div className="system-settings-panel" style={{marginTop:18}}><div className="analytics-toolbar"><h3>Bulk CSV import</h3><button className="secondary" onClick={()=>{setShowImport(false);setBatchRows(null);}}><X size={16}/> Close</button></div><p>Upload a UTF-8 CSV using the template. Maximum 500 rows per import. Invalid rows and duplicates are reported. Everything imported stays in draft; no question is auto-published.</p><input type="file" accept=".csv,text/csv" onChange={e=>void chooseFile(e.target.files?.[0])}/>{batchRows ? <div className="system-setting-row"><span>{filename}: {batchRows.length} rows ready for validation and import.</span><div className="analytics-controls"><button className="secondary" onClick={()=>void runDryRun()} disabled={importing || (isWoundsToWingsImport && !usesIsolatedTestBackend)}>{importing?'Checking…':'Validate only — no save'}</button><button className="primary" onClick={()=>void runImport()} disabled={importing || (isWoundsToWingsImport && (!usesIsolatedTestBackend || importResult?.dryRun !== true || importResult?.writesPerformed !== false || importResult?.eligibleRows !== importResult?.totalRows || (importResult?.errors || []).length > 0))}><Upload size={16}/>{importing?'Importing…':isWoundsToWingsImport && !usesIsolatedTestBackend?'Wounds to Wings import locked':'Import as drafts'}</button></div></div>:null}{isWoundsToWingsImport && !usesIsolatedTestBackend ? <small role="status">Wounds to Wings dry-run and import are restricted to the isolated preview. Production remains locked.</small> : null}{importResult ? <div className="analytics-error" role="status"><b>{importResult.dryRun ? 'Validation-only report' : 'Import report'}</b><p>{importResult.dryRun ? 'Rows: '+importResult.totalRows+' · Valid: '+importResult.validRows+' · Eligible: '+importResult.eligibleRows+' · Duplicates: '+importResult.duplicates+' · Invalid: '+importResult.invalid+' · Database writes: none' : 'Inserted: '+importResult.inserted+' · Duplicates: '+importResult.duplicates+' · Invalid: '+importResult.invalid}</p>{(importResult.errors||[]).slice(0,30).map((e:any,i:number)=><small key={i}>Row {e.row}: {e.errors?.join(' ')}</small>)}</div>:null}</div>:null}
    <div className="system-settings-panel" style={{marginTop:18}}>
      <div className="analytics-toolbar"><div><h3>Wounds to Wings — private book upload</h3><p>Upload the authorised PDF to private student storage. It is not added to the public website or repository.</p></div></div>
      <div className="admin-form-grid">
        <label>Prescribed text PDF<input id="wtw-private-pdf-upload" type="file" accept="application/pdf,.pdf" onChange={e=>{setBookFile(e.target.files?.[0] || null);setBookUploadError('');setBookUploadMessage('');}} /></label>
        <button className="primary" onClick={()=>void uploadWoundsToWings()} disabled={!bookFile || bookUploading}><Upload size={16}/>{bookUploading ? 'Uploading private PDF…' : 'Upload / replace private book'}</button>
      </div>
      <small>Google-authenticated students with an EDUKEN CBT username receive temporary reader links. Maximum file size: 20 MB.</small>
      {bookUploadError ? <div className="analytics-error" role="alert"><b>Upload not completed</b><p>{bookUploadError}</p></div> : null}
      {bookUploadMessage ? <div className="system-setting-row" role="status"><CheckCircle2 size={18}/><span>{bookUploadMessage}</span></div> : null}
    </div>
    <div className="analytics-toolbar"><div className="analytics-controls"><label>Review state <select value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}}><option value="all">All states</option>{statuses.map(s=><option key={s} value={s}>{s}</option>)}</select></label><label><Search size={15}/> Search <input value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}} placeholder="Question, subject or topic"/></label></div><span>{total.toLocaleString()} total · {visible.length} on this page</span></div>
    {form ? <div className="system-settings-panel" style={{marginBottom:18}}><div className="analytics-toolbar"><h3>{form.id?'Edit question':'Create question'}</h3><button className="secondary" onClick={()=>setForm(null)}><X size={16}/> Close</button></div>
      <div className="admin-form-grid">
        <label>Exam type<input value={form.exam_type} onChange={e=>change('exam_type',e.target.value)} required/></label>
        <label>Subject<input value={form.subject} onChange={e=>change('subject',e.target.value)} required/></label>
        <label>Topic<input value={form.topic} onChange={e=>change('topic',e.target.value)} required/></label>
        <label>Subtopic<input value={form.subtopic||''} onChange={e=>change('subtopic',e.target.value)}/></label>
        <label>Difficulty<select value={form.difficulty} onChange={e=>change('difficulty',e.target.value)}><option>easy</option><option>medium</option><option>hard</option><option value="very_hard">Very Hard</option></select></label>
        <label>Source type<select value={form.source_type} onChange={e=>change('source_type',e.target.value)}><option value="original">Original question</option><option value="past_question">Past question (rights/provenance required)</option><option value="licensed">Licensed content</option><option value="other">Other</option></select></label>
        <label className="admin-form-wide">Question text<textarea rows={3} value={form.question_text} onChange={e=>change('question_text',e.target.value)} required/></label>
        {(['A','B','C','D'] as const).map(k=><label key={k}>Option {k}<input value={form.options?.[k]||''} onChange={e=>change('options',{...form.options,[k]:e.target.value})} required/></label>)}
        <label>Correct answer<select value={form.correct_option} onChange={e=>change('correct_option',e.target.value)}>{['A','B','C','D'].map(k=><option key={k}>{k}</option>)}</select></label>
        <label>Source name<input value={form.source_name||''} onChange={e=>change('source_name',e.target.value)}/></label>
        <label>Source year<input type="number" min="1960" max="2100" value={form.source_year||''} onChange={e=>change('source_year',e.target.value)}/></label>
        <label className="admin-form-wide">Explanation<textarea rows={2} value={form.explanation||''} onChange={e=>change('explanation',e.target.value)}/></label>
        <label className="admin-form-wide">Provenance notes<textarea rows={2} value={form.provenance_notes||''} onChange={e=>change('provenance_notes',e.target.value)}/></label>
        <label className="admin-form-wide">Licensing / usage-rights notes<textarea rows={2} value={form.licensing_notes||''} onChange={e=>change('licensing_notes',e.target.value)}/></label>
      </div><div className="analytics-controls"><button className="primary" onClick={()=>void save()} disabled={saving}><Save size={16}/>{saving?'Saving…':'Save question'}</button><small>Edits to published content return it to draft for a fresh review.</small></div>
    </div> : null}
    {loading ? <div className="admin-empty">Loading question bank…</div> : visible.length ? <div className="system-settings-list">{visible.map(q=><article className="system-setting-row" key={q.id}><span className="system-setting-copy"><b>{q.subject} · {q.topic}</b><small>{q.question_text}</small><small>Source: {q.source_type==='original'?'Original':q.source_name||q.source_type}{q.source_year?' · '+q.source_year:''} · {q.difficulty==='very_hard'?'Very Hard':q.difficulty}</small><small>State: <b>{q.status}</b></small></span><div className="analytics-controls"><button className="secondary" onClick={()=>setForm({...q})}>Edit</button>{q.status==='draft'?<button className="secondary" onClick={()=>void transition(q,'reviewed')}>Mark reviewed</button>:null}{q.status==='reviewed'?<button className="secondary" onClick={()=>void transition(q,'approved')}>Approve</button>:null}{q.status==='approved'?<button className="primary" onClick={()=>void transition(q,'published')}>Publish</button>:null}{q.status==='published'?<button className="secondary" onClick={()=>void transition(q,'unpublished')}>Unpublish</button>:null}{['draft','unpublished'].includes(q.status)?<button className="secondary" onClick={()=>void remove(q)}>Delete</button>:null}</div></article>)}</div> : <div className="admin-empty">No questions match this filter yet. Create one or import a CSV template.</div>}
    {total > pageSize ? <div className="analytics-toolbar" aria-label="Question bank pagination"><small>Showing {page * pageSize + 1}–{Math.min((page + 1) * pageSize, total)} of {total.toLocaleString()} questions</small><div className="analytics-controls"><button className="secondary" onClick={()=>setPage(current=>Math.max(0,current-1))} disabled={loading || page===0}>Previous</button><button className="secondary" onClick={()=>setPage(current=>current+1)} disabled={loading || (page+1)*pageSize>=total}>Next</button></div></div> : null}

    <div className="system-settings-panel" style={{marginTop:18}}>
      <div className="analytics-toolbar"><div><h3>CSV import history</h3><p>Recent batches and their validation outcomes.</p></div><button className="secondary" onClick={()=>void loadImportHistory()} disabled={loadingImports}><RefreshCw size={16}/>{loadingImports?'Refreshing…':'Refresh history'}</button></div>
      {loadingImports && importHistory.length===0 ? <div className="admin-empty">Loading import history…</div> : importHistory.length===0 ? <div className="admin-empty">No CSV imports recorded yet.</div> : <div className="system-settings-list">{importHistory.map((batch:any)=><article className="system-setting-row" key={batch.id}><span className="system-setting-copy"><b>{batch.filename || 'Unnamed CSV import'}</b><small>{batch.source_label || 'Admin CSV import'} · {formatNigeriaDate(batch.created_at)}</small><small>{batch.inserted_rows} imported · {batch.duplicate_rows} duplicates · {batch.invalid_rows} invalid · {batch.total_rows} total</small></span><span className="tag">{batch.status}</span></article>)}</div>}
    </div>
    <div className="system-setting-row"><ShieldCheck size={18}/><span>Students can only retrieve published questions through the public API. Administrative writes require the existing server-side admin authorization check. Source and licensing notes are retained for audit.</span></div>
  </section>;
}
