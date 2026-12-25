import { useCallback, useEffect, useState } from 'react';
import { academyApi } from './lib/api';
import './academy-ebook-admin.css';

const subjects = [
  'Mathematics', 'Biology', 'Chemistry', 'Physics', 'Government',
  'Economics', 'Literature in English', 'Use of English', 'CRS & Other Subjects',
];

const priceFor = (subject: string) =>
  ['Mathematics', 'Physics', 'Chemistry'].includes(subject) ? 2000 : 1500;

const slugFor = (value: string) => value.toLowerCase().trim()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

export default function AcademyEbookAdmin() {
  const [ebooks, setEbooks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState(subjects[0]);
  const [questions, setQuestions] = useState('500');
  const [price, setPrice] = useState(String(priceFor(subjects[0])));
  const [previousPrice, setPreviousPrice] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);\n  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [licence, setLicence] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await academyApi.adminCatalog();
      setEbooks(Array.isArray(result.ebooks) ? result.ebooks : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The ebook catalogue could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const saveDraft = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError('');
    setMessage('');
    if (!file || file.type !== 'application/pdf' || !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Choose a PDF file.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('The PDF must be 20 MB or smaller.');
      return;
    }
    if (coverFile && (!['image/png', 'image/jpeg', 'image/webp'].includes(coverFile.type) || coverFile.size > 5 * 1024 * 1024)) {\n      setError('Cover must be PNG, JPG or WebP and 5 MB or smaller.');\n      return;\n    }\n    if (!licence) {
      setError('Confirm that EDUKEN owns or is licensed to distribute this PDF.');
      return;
    }
    setBusy(true);
    try {
      const signed = await academyApi.createEbookUploadUrl(file.name);
      if (!signed?.path || !signed?.token) throw new Error('A secure upload link could not be created.');
      await academyApi.uploadEbookFile(file, signed);
      const result = await academyApi.saveEbookDraft({
        title, slug: slugFor(title), subject, question_count: Number(questions),
        price_ngn: Number(price), previous_price_ngn: previousPrice ? Number(previousPrice) : null,
        description, storage_path: signed.path, cover_path: coverPath, licence_confirmed: licence,
      });
      setMessage(result.message || 'Ebook saved as an unpublished draft. Review it before publishing.');
      setTitle(''); setQuestions('500'); setPrice(String(priceFor(subject))); setPreviousPrice('');
      setDescription(''); setFile(null); setCoverFile(null); setLicence(false);
      const input = document.getElementById('academy-ebook-pdf') as HTMLInputElement | null;
      if (input) input.value = '';
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The ebook could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const togglePublish = async (ebook: any) => {
    if (busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await academyApi.publishEbook(ebook.id, !ebook.is_published);
      setMessage(ebook.is_published ? 'Ebook unpublished.' : 'Ebook published to the public library.');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The publishing status could not be changed.');
    } finally { setBusy(false); }
  };

  return <section className="academy-admin-panel" aria-label="Academy ebook catalogue">
    <div className="academy-admin-intro">
      <span className="tag">ADMIN ONLY · SECURE PDF STORAGE</span>
      <p>Upload licensed study collections, save them as drafts, then publish after reviewing the details. Only PDFs with at least 500 questions and answers are accepted. PDF maximum: 20 MB. Optional cover: PNG, JPG or WebP, maximum 5 MB.</p>
    </div>
    {message && <p className="admin-success" role="status">{message}</p>}
    {error && <p className="admin-error" role="alert">{error}</p>}
    <form className="admin-form academy-ebook-form" onSubmit={saveDraft}>
      <h2>Add an ebook</h2>
      <label> Ebook title
        <input value={title} onChange={e => setTitle(e.target.value)} minLength={3} maxLength={180} required placeholder="e.g. JAMB Government — 500 Questions & Answers" />
      </label>
      <label>Subject
        <select value={subject} onChange={e => { setSubject(e.target.value); setPrice(String(priceFor(e.target.value))); }}>
          {subjects.map(item => <option key={item}>{item}</option>)}
        </select>
      </label>
      <label>Verified question-and-answer count
        <input type="number" min="500" step="1" value={questions} onChange={e => setQuestions(e.target.value)} required />
      </label>
      <label>Price (₦)
        <input type="number" min="0" step="1" value={price} onChange={e => setPrice(e.target.value)} required />
      </label>
      <label>Previous price (₦), optional
        <input type="number" min="1" step="1" value={previousPrice} onChange={e => setPreviousPrice(e.target.value)} placeholder="Only if genuine and higher than current price" />
      </label>
      <label>Description
        <textarea value={description} onChange={e => setDescription(e.target.value)} maxLength={4000} rows={4} placeholder="Briefly describe the ebook and what students will practise." />
      </label>
      <label>PDF file
        <input id="academy-ebook-pdf" type="file" accept="application/pdf,.pdf" required onChange={e => setFile(e.target.files?.[0] || null)} />
      </label>
      {file && <p className="academy-ebook-file">{file.name} · {(file.size / (1024 * 1024)).toFixed(1)} MB</p>}
      <label>Cover image (optional)\n        <input id="academy-ebook-cover" type="file" accept="image/png,image/jpeg,image/webp" onChange={e => setCoverFile(e.target.files?.[0] || null)} />\n      </label>\n      {coverFile && <p className="academy-ebook-file">{coverFile.name} · {(coverFile.size / (1024 * 1024)).toFixed(1)} MB</p>}\n      <label className="academy-ebook-licence">
        <input type="checkbox" checked={licence} onChange={e => setLicence(e.target.checked)} />
        I confirm EDUKEN owns this PDF or has permission/licence to distribute it.
      </label>
      <button className="primary" type="submit" disabled={busy}>{busy ? 'Uploading and saving…' : 'Upload PDF, cover and save draft'}</button>
      <small>The PDF is uploaded to private storage. Saving does not publish it or make it available to students.</small>
    </form>
    <div className="academy-admin-list">
      <div className="academy-admin-list-heading"><h2>Catalogue and drafts</h2><button type="button" className="secondary" onClick={() => void refresh()} disabled={loading || busy}>Refresh</button></div>
      {loading ? <p>Loading catalogue…</p> : ebooks.length === 0 ? <p>No ebook records found yet.</p> : ebooks.map(ebook => <article className="admin-item academy-ebook-row" key={ebook.id}>
        <div><span className="tag">{ebook.is_published ? 'PUBLISHED' : 'DRAFT'}</span><h3>{ebook.title}</h3><p>{ebook.subject} · {Number(ebook.question_count).toLocaleString()} questions &amp; answers · ₦{Number(ebook.price_ngn).toLocaleString()}</p><small>{ebook.slug}</small></div>
        <button type="button" className={ebook.is_published ? 'secondary' : 'primary'} disabled={busy} onClick={() => void togglePublish(ebook)}>{ebook.is_published ? 'Unpublish' : 'Publish'}</button>
      </article>)}
    </div>
  </section>;
}
