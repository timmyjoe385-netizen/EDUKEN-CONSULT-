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
    let removePushListeners: (() => void) | null = null;
    if (!user?.id || !auth.isGoogleSignedIn()) {
      setVisible(false);
      setReady(false);
      setMessage('');
      oneSignalClientRef.current = null;
      if (oneSignalClientPromise) {
        void oneSignalClientPromise.then(OneSignal => OneSignal.logout()).catch(() => {
          console.warn('EDUKEN browser push identity could not be cleared.');
        });
      }
      return;
    }

    const permission = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    setVisible(permission === 'default' && window.isSecureContext);

    if (window.isSecureContext && permission !== 'denied') {
      void getOneSignalClient().then(async OneSignal => {
        if (!active) return;
        oneSignalClientRef.current = OneSignal;
        setReady(true);

        const onPermissionPromptDisplay = () => {
          if (active) setMessage('Chrome opened its notification permission prompt. Choose Allow in that browser prompt to continue.');
        };
        const onPermissionChange = (granted: boolean) => {
          if (!active) return;
          setVisible(false);
          setMessage(granted
            ? 'Chrome permission is granted. EDUKEN is connecting this browser to your student account…'
            : 'Chrome did not grant notification permission. Check this site’s notification setting in Chrome before trying again.');
        };
        const onSubscriptionChange = (event: { current: { id: string | null; token: string | null; optedIn: boolean } }) => {
          if (!active) return;
          const current = event.current;
          if (current?.optedIn && current.id && current.token) {
            setVisible(false);
            setMessage('EDUKEN notifications are connected on this browser.');
          }
        };

        OneSignal.Notifications.addEventListener('permissionPromptDisplay', onPermissionPromptDisplay);
        OneSignal.Notifications.addEventListener('permissionChange', onPermissionChange);
        OneSignal.User.PushSubscription.addEventListener('change', onSubscriptionChange);

        if (permission === 'granted') {
          await OneSignal.login(String(user.id));
          await OneSignal.User.PushSubscription.optIn();
          const subscription = OneSignal.User.PushSubscription;
          if (subscription.optedIn && subscription.id && subscription.token) {
            setVisible(false);
            setMessage('');
          }
        }

        removePushListeners = () => {
          OneSignal.Notifications.removeEventListener('permissionPromptDisplay', onPermissionPromptDisplay);
          OneSignal.Notifications.removeEventListener('permissionChange', onPermissionChange);
          OneSignal.User.PushSubscription.removeEventListener('change', onSubscriptionChange);
        };
      }).catch(error => {
        if (active) {
          setVisible(false);
          setMessage(error instanceof Error ? error.message : 'EDUKEN notifications could not be prepared on this device. Please reload and try again.');
        }
      });
    }
    return () => {
      active = false;
      removePushListeners?.();
    };
  }, [user?.id]);

  const allowNotifications = async () => {
    if (!user?.id || !auth.isGoogleSignedIn()) return;
    setBusy(true);
    setMessage('');
    try {
      const OneSignal = oneSignalClientRef.current;
      if (!OneSignal) {
        setVisible(false);
        setMessage('EDUKEN notifications are still preparing on this device. Reload the page and try again.');
        return;
      }

      // This call must remain synchronous within the Allow click handler.
      // Do not move it after login, a fetch, or another awaited operation.
      const permissionRequest = OneSignal.Notifications.requestPermission();
      const granted = await permissionRequest;
      const browserPermission =
        typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
      const permissionGranted =
        browserPermission === 'granted' ||
        OneSignal.Notifications.permission ||
        OneSignal.Notifications.permissionNative === 'granted' ||
        granted;

      if (!permissionGranted) {
        setVisible(false);
        setMessage(
          browserPermission === 'denied'
            ? 'Chrome is blocking notifications for this site. Open Chrome site settings for EDUKEN, allow notifications, then reload.'
            : 'Chrome did not confirm a permission decision. The native prompt may have been dismissed or suppressed; check Chrome site settings, then try again.'
        );
        return;
      }

      await OneSignal.login(String(user.id));
      await OneSignal.User.PushSubscription.optIn();
      setVisible(false);

      const subscription = OneSignal.User.PushSubscription;
      if (!subscription.optedIn || !subscription.id || !subscription.token) {
        setMessage('Chrome permission is on, but OneSignal has not confirmed an active browser subscription yet. Keep this page open briefly; if it does not connect, reload and retry.');
        return;
      }

      setMessage('EDUKEN notifications are connected on this browser.');
    } catch (error) {
      // A failed SDK call must not leave the invitation covering the page.
      setVisible(false);
      setMessage(error instanceof Error
        ? `EDUKEN could not finish enabling notifications: ${error.message}`
        : 'EDUKEN could not finish enabling notifications. Reload and try again.');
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
          <button className="primary" type="button" disabled={busy || !ready} onClick={() => void allowNotifications()}>
            {busy ? 'Please wait…' : ready ? 'Allow' : 'Preparing…'}
          </button>
        </div>
      </div> : null}
      {message ? <p role="status" aria-live="polite" style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + 150px)', left: 12, right: 12, zIndex: 1400, maxWidth: 760, margin: '0 auto', padding: 10, borderRadius: 10, background: '#f1f8f3', color: '#174c32', fontSize: 13 }}>{message}</p> : null}
    </>
  );
}
