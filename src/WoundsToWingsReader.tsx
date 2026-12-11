import { useState } from 'react';
import { BookOpen, ExternalLink, Loader2, LockKeyhole } from 'lucide-react';
import { api, auth } from './lib/api';
import './wounds-to-wings-reader.css';

export default function WoundsToWingsReader() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const openReader = async () => {
    if (!auth.isGoogleSignedIn()) {
      setError('Sign in with your Google account to read the prescribed text.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/api/cbt/book/wounds-to-wings/url');
      if (!response.data?.url) throw new Error('The secure reader link was not returned.');
      setUrl(response.data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The book could not be opened. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return <section className="wtw-reader-card" aria-labelledby="wtw-reader-title">
    <div className="wtw-reader-heading">
      <span className="wtw-reader-icon"><BookOpen size={22} /></span>
      <div><span className="cbt-eyebrow">2027 UTME PRESCRIBED READING TEXT</span><h2 id="wtw-reader-title">Wounds to Wings</h2><p>A Journey of Reclamation and Rise · Samuel Adekoya</p></div>
    </div>
    <div className="wtw-reader-actions">
      <button className="cbt-primary-button" type="button" onClick={() => void openReader()} disabled={loading}>
        {loading ? <Loader2 size={17} className="wtw-spin" /> : <BookOpen size={17} />}
        {loading ? 'Opening book…' : url ? 'Refresh secure reader' : 'Read the book'}
      </button>
      {url ? <a className="cbt-secondary-button" href={url} target="_blank" rel="noreferrer"><ExternalLink size={16} /> Open separately</a> : null}
      <span className="wtw-private-note"><LockKeyhole size={14} /> Secure student access</span>
    </div>
    {error ? <p className="wtw-reader-error" role="alert">{error}</p> : null}
    {url ? <div className="wtw-reader-frame"><iframe title="Wounds to Wings — online reader" src={url} loading="lazy" /></div> : <p className="wtw-reader-hint">Open the book here and read it online from your phone or computer.</p>}
  </section>;
}
