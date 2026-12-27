import { useCallback, useEffect, useState } from 'react';
import { api } from './lib/api';
import { formatNigeriaDate } from './lib/date-format';

type Centre = { id: string; name: string; location: string; centre_type: string; status: string; invite_code_last4?: string | null; created_at: string; owner_user_id: string };
export default function CentreAdminPanel() {
  const [centres, setCentres] = useState<Centre[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [issuedCode, setIssuedCode] = useState<{ name: string; code: string } | null>(null);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await api.edgeFunction('eduken-centres', 'GET', undefined, 'admin');
      setCentres(result.data?.centres || []);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Centre applications could not load.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const review = async (centre: Centre, status: 'approved' | 'rejected' | 'suspended') => {
    setBusy(centre.id); setError(''); setIssuedCode(null);
    try {
      const result = await api.edgeFunction('eduken-centres', 'PATCH', { id: centre.id, status }, 'review');
      if (result.data?.invite_code) setIssuedCode({ name: centre.name, code: result.data.invite_code });
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The centre review could not be saved.'); }
    finally { setBusy(''); }
  };
  return <section className="system-settings-panel" aria-label="School and tutorial centre applications">
    <div className="analytics-toolbar"><div><span className="tag">ACADEMY · INSTITUTION ACCESS</span><h2>School / Tutorial Centre applications</h2><p>Approve each centre before it can enrol students or view opted-in learning activity.</p></div><button className="secondary" type="button" disabled={loading} onClick={() => void load()}>Refresh</button></div>
    {error ? <p className="analytics-error" role="alert">{error}</p> : null}
    {issuedCode ? <div className="analytics-error" role="status"><strong>One-time invite code for {issuedCode.name}</strong><p>Copy and send this code securely to the verified centre owner. It is shown only once: <strong>{issuedCode.code}</strong></p><button className="secondary" type="button" onClick={() => { void navigator.clipboard?.writeText(issuedCode.code); }}>Copy invite code</button></div> : null}
    {loading ? <p>Loading centre applications…</p> : centres.length ? centres.map(centre => <div className="system-setting-row" key={centre.id}>
      <span className="system-setting-copy"><b>{centre.name} · {centre.centre_type === 'school' ? 'School' : 'Tutorial centre'}</b><small>{centre.location} · Applied {formatNigeriaDate(centre.created_at, 'date')} · {centre.status}</small><small>Owner account: {centre.owner_user_id}</small></span>
      <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {centre.status !== 'approved' ? <button className="primary" type="button" disabled={Boolean(busy)} onClick={() => void review(centre, 'approved')}>{busy === centre.id ? 'Saving…' : 'Approve'}</button> : null}
        {centre.status !== 'rejected' ? <button className="secondary" type="button" disabled={Boolean(busy)} onClick={() => void review(centre, centre.status === 'approved' ? 'suspended' : 'rejected')}>{centre.status === 'approved' ? 'Suspend' : 'Reject'}</button> : null}
      </span>
    </div>) : <p>No centre applications yet.</p>}
  </section>;
}
