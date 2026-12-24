import { FormEvent, useEffect, useMemo, useState } from 'react';
import { api } from './lib/api';
import { FilePlus2, RefreshCw, ShieldCheck, ArrowUpRight } from 'lucide-react';

type Section = 'opportunities' | 'admissions' | 'updates' | 'services' | 'faqs';
type DraftItem = Record<string, any> & { id: string };
const SECTIONS: Section[] = ['opportunities', 'admissions', 'updates', 'services', 'faqs'];
const SECTION_LABELS: Record<Section, string> = { opportunities: 'Opportunities', admissions: 'Admissions', updates: 'Educational updates', services: 'Services', faqs: 'FAQs' };
const isUnpublishedDraft = (item: DraftItem) => {
  const status = String(item.status || '').trim().toLowerCase();
  return item.is_published !== true && status !== 'published' && status !== 'active' && (
    ['draft', 'pending', 'unpublished'].includes(status) || item.is_published === false
  );
};
const draftTitle = (item: DraftItem) => String(item.title || item.school || item.name || item.question || 'Untitled draft');
const draftSummary = (item: DraftItem) => String(item.description || item.summary || item.content || item.details || item.body || item.answer || '').trim();

export default function QuickDraftInbox({ onNavigate }: { onNavigate?: (tab: string) => void }) {
  const [section, setSection] = useState<Section>('opportunities');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [category, setCategory] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [drafts, setDrafts] = useState<Array<{ section: Section; item: DraftItem }>>([]);
  const [loadingDrafts, setLoadingDrafts] = useState(false);
  const [draftLoadError, setDraftLoadError] = useState('');
  const [filter, setFilter] = useState<'all' | Section>('all');
  const [search, setSearch] = useState('');
  const reset = () => { setTitle(''); setSummary(''); setContent(''); setSourceUrl(''); setCategory(''); };

  const loadDrafts = async () => {
    setLoadingDrafts(true);
    setDraftLoadError('');
    try {
      const results = await Promise.all(SECTIONS.map(async key => {
        const result = await api.get('/api/admin/content/' + key);
        return (result.data?.items || [])
          .filter((item: DraftItem) => item?.id && isUnpublishedDraft(item))
          .map((item: DraftItem) => ({ section: key, item }));
      }));
      setDrafts(results.flat().sort((a, b) => {
        const aDate = Date.parse(String(a.item.created_at || a.item.updated_at || '')) || 0;
        const bDate = Date.parse(String(b.item.created_at || b.item.updated_at || '')) || 0;
        return bDate - aDate;
      }));
    } catch (loadError) {
      setDraftLoadError(loadError instanceof Error ? loadError.message : 'Drafts could not be loaded. Please retry.');
    } finally {
      setLoadingDrafts(false);
    }
  };

  useEffect(() => { void loadDrafts(); }, []);

  const visibleDrafts = useMemo(() => drafts.filter(({ section: key, item }) => {
    if (filter !== 'all' && filter !== key) return false;
    const query = search.trim().toLowerCase();
    return !query || [draftTitle(item), draftSummary(item), item.category, item.sourceUrl, item.source_url]
      .some(value => String(value || '').toLowerCase().includes(query));
  }), [drafts, filter, search]);

  const submitDraft = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(''); setMessage('');
    const cleanTitle = title.trim(), cleanContent = content.trim(), cleanSource = sourceUrl.trim();
    if (!cleanTitle || !cleanContent) { setError('Add a title and the main content before saving.'); return; }
    if (cleanSource) { try { const parsed = new URL(cleanSource); if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error(); } catch { setError('Enter a valid source link beginning with https:// or http://.'); return; } }
    const common = { status: 'DRAFT', is_published: false, category: category.trim() };
    const source = ['opportunities', 'admissions', 'updates'].includes(section) ? { sourceUrl: cleanSource } : {};
    let payload: Record<string, unknown>;
    if (section === 'opportunities') payload = { ...common, ...source, title: cleanTitle, description: summary.trim() || cleanContent.split(/\r?\n/)[0].slice(0, 180), content: cleanContent, verified: false, featured: false, urgent: false, notifyOnPublish: false };
    else if (section === 'admissions') payload = { ...common, ...source, school: cleanTitle, title: cleanTitle, description: summary.trim(), details: cleanContent, verified: false, featured: false, urgent: false, notifyOnPublish: false };
    else if (section === 'updates') payload = { ...common, ...source, title: cleanTitle, description: summary.trim(), body: cleanContent, verified: false, featured: false, urgent: false, notifyOnPublish: false };
    else if (section === 'services') payload = { ...common, name: cleanTitle, description: summary.trim() || cleanContent.slice(0, 240), requirements: cleanContent };
    else payload = { ...common, question: cleanTitle, answer: cleanContent };
    setSubmitting(true);
    try {
      await api.post('/api/admin/content/' + section, payload);
      setMessage('Draft saved to ' + SECTION_LABELS[section] + '. It is not published.');
      reset();
      await loadDrafts();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'The draft could not be saved. Please try again.'); }
    finally { setSubmitting(false); }
  };

  return <section className="quick-draft-panel" aria-labelledby="quick-draft-title">
    <div className="quick-draft-intro"><div className="quick-draft-icon"><FilePlus2 size={21}/></div><div><h2 id="quick-draft-title">Quick Draft Inbox</h2><p>Collect unpublished content in one place, then open the correct section to review and edit it before publication.</p></div></div>
    <div className="quick-draft-safety"><ShieldCheck size={18}/><span><strong>Draft-only protection:</strong> this inbox never publishes content, verifies opportunities, features items, or sends publish notifications.</span></div>
    <div className="system-settings-panel" style={{marginBottom:18}}>
      <div className="analytics-toolbar"><div><h3>Unpublished content</h3><small>{drafts.length.toLocaleString()} drafts across {SECTIONS.length} sections</small></div><button className="secondary" type="button" onClick={() => void loadDrafts()} disabled={loadingDrafts}><RefreshCw size={15}/>{loadingDrafts ? 'Refreshing…' : 'Refresh inbox'}</button></div>
      <div className="analytics-controls">
        <label>Section <select value={filter} onChange={e => setFilter(e.target.value as 'all' | Section)}><option value="all">All sections</option>{SECTIONS.map(key => <option key={key} value={key}>{SECTION_LABELS[key]}</option>)}</select></label>
        <label>Search <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search title or content"/></label>
      </div>
      {draftLoadError ? <div className="quick-draft-error" role="alert">{draftLoadError} <button className="secondary" type="button" onClick={() => void loadDrafts()}>Try again</button></div> : null}
      {loadingDrafts ? <div className="admin-empty" role="status">Loading unpublished drafts…</div> : visibleDrafts.length ? <div className="system-settings-list">
        {visibleDrafts.map(({ section: key, item }) => <article className="system-setting-row" key={key + ':' + item.id}>
          <span className="system-setting-copy"><b>{draftTitle(item)}</b><small>{SECTION_LABELS[key]} · {String(item.status || 'Unpublished')}</small><small>{draftSummary(item).slice(0, 220) || 'No summary provided.'}</small><small>{item.created_at ? 'Added ' + new Date(item.created_at).toLocaleString('en-NG') : 'Date not available'}</small></span>
          <div className="analytics-controls"><button className="primary" type="button" onClick={() => onNavigate?.(key)}>Open section to review <ArrowUpRight size={15}/></button></div>
        </article>)}
      </div> : <div className="admin-empty">{drafts.length ? 'No drafts match this search or section filter.' : 'No unpublished drafts found. New drafts saved below will appear here.'}</div>}
    </div>
    <div className="quick-draft-intro"><div><h2>Create an unpublished draft</h2><p>Paste researched content, add its source where applicable, and save it to the selected EDUKEN section.</p></div></div>
    <form className="quick-draft-form" onSubmit={submitDraft}>
      <label><span>EDUKEN section</span><select value={section} onChange={e => setSection(e.target.value as Section)} disabled={submitting}>{Object.entries(SECTION_LABELS).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label><span>{section === 'admissions' ? 'School / institution name' : section === 'faqs' ? 'Question' : section === 'services' ? 'Service name' : 'Title'}</span><input value={title} onChange={e => setTitle(e.target.value)} maxLength={180} required placeholder="Enter a clear title" disabled={submitting}/></label>
      {section !== 'faqs' && <label><span>Short summary (optional)</span><textarea value={summary} onChange={e => setSummary(e.target.value)} maxLength={700} rows={2} placeholder="A brief description for the content listing" disabled={submitting}/></label>}
      {section !== 'faqs' && <label><span>Category (optional)</span><input value={category} onChange={e => setCategory(e.target.value)} maxLength={80} placeholder="e.g. Scholarship, Admission, Education" disabled={submitting}/></label>}
      <label><span>{section === 'faqs' ? 'Answer' : section === 'admissions' ? 'Admission details' : section === 'services' ? 'Requirements / full details' : 'Full content'}</span><textarea value={content} onChange={e => setContent(e.target.value)} maxLength={18000} rows={9} required placeholder="Paste the prepared content here. Keep dates, eligibility and instructions clear." disabled={submitting}/></label>
      {['opportunities', 'admissions', 'updates'].includes(section) && <label><span>Original source link (recommended)</span><input type="url" inputMode="url" value={sourceUrl} onChange={e => setSourceUrl(e.target.value)} maxLength={1000} placeholder="https://official-website.gov.ng/..." disabled={submitting}/></label>}
      {error && <p className="quick-draft-error" role="alert">{error}</p>}{message && <p className="quick-draft-success" role="status">{message}</p>}
      <div className="quick-draft-actions"><button className="primary" type="submit" disabled={submitting}>{submitting ? 'Saving draft…' : 'Save as unpublished draft'}</button><button className="secondary" type="button" disabled={submitting} onClick={reset}>Clear form</button></div>
    </form>
  </section>;
}
