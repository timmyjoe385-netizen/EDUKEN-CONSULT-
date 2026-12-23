import { useState } from 'react';
import { BookOpen, Download, ExternalLink, Loader2, LockKeyhole } from 'lucide-react';
import { api, auth } from './lib/api';
import './wounds-to-wings-reader.css';

export default function WoundsToWingsReader() {
  const [url, setUrl] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const readerDisplayUrl = url ? `${url}#toolbar=1&navpanes=0&view=FitH` : '';

  const openReader = async () => {
    if (!auth.isGoogleSignedIn()) {
      setError('Sign in with your Google account to read or download the prescribed text.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/api/cbt/book/wounds-to-wings/url');
      if (!response.data?.url || !response.data?.downloadUrl) {
        throw new Error('The secure book links were not returned. Please try again.');
      }
      setUrl(response.data.url);
      setDownloadUrl(response.data.downloadUrl);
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
        {loading ? 'Preparing book…' : url ? 'Refresh book links' : 'Read the book'}
      </button>
      {downloadUrl ? <a className="cbt-secondary-button" href={downloadUrl}><Download size={16} /> Download PDF</a> : null}
      {url ? <a className="cbt-secondary-button" href={url} target="_blank" rel="noreferrer"><ExternalLink size={16} /> Open separately</a> : null}
      <span className="wtw-private-note"><LockKeyhole size={14} /> Secure student access · Download once, keep your copy</span>
    </div>
    {error ? <p className="wtw-reader-error" role="alert">{error}</p> : null}
    {url ? <div className="wtw-reader-frame"><iframe title="Wounds to Wings — online reader" src={readerDisplayUrl} loading="eager" /></div> : <p className="wtw-reader-hint">Read online or download the PDF to your device and read offline whenever you want.</p>}
  </section>;
}
