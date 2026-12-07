import { useEffect, useRef, useState } from 'react';
import { auth } from '../lib/api';
import { getOneSignalClient, oneSignalClientPromise, type OneSignalClient } from '../lib/onesignal';

export default function BrowserPushInvitation() {
  const [user, setUser] = useState<any>(() => auth.isGoogleSignedIn() ? auth.getUser() : null);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const oneSignalClientRef = useRef<OneSignalClient | null>(null);

  useEffect(() => {
    const syncUser = () => {
      setUser(auth.isGoogleSignedIn() ? auth.getUser() : null);
    };
    syncUser();
    window.addEventListener('storage', syncUser);
    window.addEventListener('eduken-auth-changed', syncUser);
    window.addEventListener('pageshow', syncUser);
    window.addEventListener('focus', syncUser);
    return () => {
      window.removeEventListener('storage', syncUser);
      window.removeEventListener('eduken-auth-changed', syncUser);
      window.removeEventListener('pageshow', syncUser);
      window.removeEventListener('focus', syncUser);
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!user?.id || !auth.isGoogleSignedIn()) {
      setVisible(false);
      setReady(false);
      oneSignalClientRef.current = null;
      if (oneSignalClientPromise) {
        void oneSignalClientPromise.then(OneSignal => OneSignal.logout()).catch(() => {
          console.warn('EDUKEN browser push identity could not be cleared.');
        });
      }
      return;
    }
    const permission = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    let dismissed = false;
    try {
      dismissed = window.sessionStorage.getItem('eduken_push_prompt_dismissed') === '1';
    } catch {
      // Keep working when session storage is unavailable.
    }
    setVisible(permission === 'default' && window.isSecureContext && !dismissed);

    if (window.isSecureContext && permission !== 'denied') {
      void getOneSignalClient().then(async OneSignal => {
        if (!active) return;
        oneSignalClientRef.current = OneSignal;
        setReady(true);
        if (permission === 'granted') {
          await OneSignal.login(String(user.id));
          await OneSignal.User.PushSubscription.optIn();
        }
      }).catch(error => {
        if (active) setMessage(error instanceof Error ? error.message : 'EDUKEN notifications could not be prepared on this device.');
      });
    }
    return () => { active = false; };
  }, [user?.id]);

  const allowNotifications = async () => {
    if (!user?.id || !auth.isGoogleSignedIn()) return;
    setBusy(true);
    setMessage('');
    try {
      const OneSignal = oneSignalClientRef.current;
      if (!OneSignal) {
        setMessage('EDUKEN notifications are still preparing on this device. Please try again.');
        return;
      }
      // Invoke the native permission request synchronously in the Allow click
      // handler, before the first await, so the browser preserves user activation.
      const permissionRequest = OneSignal.Notifications.requestPermission();
      const granted = await permissionRequest;
      if (!granted && OneSignal.Notifications.permissionNative !== 'granted') {
        setVisible(false);
        setMessage('Notification permission was not granted. You can change this later in your browser site settings.');
        return;
      }
      await OneSignal.login(String(user.id));
      await OneSignal.User.PushSubscription.optIn();
      setVisible(false);
      setMessage('EDUKEN notifications are enabled on this device.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'EDUKEN notifications could not be enabled on this device.');
    } finally {
      setBusy(false);
    }
  };

  if (!user?.id) return null;

  return (
    <>
      {visible ? <div role="dialog" aria-modal="false" aria-label="Allow EDUKEN notifications" style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + 76px)', left: 12, right: 12, zIndex: 1400, width: 'auto', maxWidth: 760, margin: '0 auto', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '13px 16px', border: '1px solid #cfe1d4', borderRadius: 14, background: '#f1f8f3', boxShadow: '0 12px 32px rgba(16, 48, 31, .18)' }}>
        <div style={{ flex: '1 1 220px' }}>
          <strong style={{ display: 'block', color: '#174c32', marginBottom: 4 }}>📲 Allow EDUKEN to send you notifications?</strong>
          <span style={{ display: 'block', color: '#52675a', fontSize: 13, lineHeight: 1.5 }}>Get important admission updates, scholarships and opportunities, even when the website is closed.</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button type="button" className="secondary" onClick={() => {
            setVisible(false);
            try { window.sessionStorage.setItem('eduken_push_prompt_dismissed', '1'); } catch { /* dismissed in this visit */ }
          }}>Not now</button>
          <button className="primary" type="button" disabled={busy || !ready} onClick={() => void allowNotifications()}>
            {busy ? 'Please wait…' : ready ? 'Allow' : 'Preparing…'}
          </button>
        </div>
      </div> : null}
      {message ? <p role="status" aria-live="polite" style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + 150px)', left: 12, right: 12, zIndex: 1400, maxWidth: 760, margin: '0 auto', padding: 10, borderRadius: 10, background: '#f1f8f3', color: '#174c32', fontSize: 13 }}>{message}</p> : null}
    </>
  );
}
