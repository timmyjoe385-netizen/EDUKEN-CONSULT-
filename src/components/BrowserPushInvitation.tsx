import { useEffect, useRef, useState } from 'react';
import { auth } from '../lib/api';
import { getOneSignalClient, oneSignalClientPromise, type OneSignalClient } from '../lib/onesignal';

function hasActivePushSubscription(OneSignal: OneSignalClient) {
  const subscription = OneSignal.User.PushSubscription;
  return Boolean(subscription.id && subscription.token && subscription.optedIn);
}

function waitForPushSubscription(OneSignal: OneSignalClient, timeoutMs = 12000) {
  if (hasActivePushSubscription(OneSignal)) return Promise.resolve(true);

  return new Promise<boolean>(resolve => {
    let settled = false;
    let pollTimer: number | undefined;
    let deadlineTimer: number | undefined;

    const finish = (ready: boolean) => {
      if (settled) return;
      settled = true;
      if (pollTimer !== undefined) window.clearTimeout(pollTimer);
      if (deadlineTimer !== undefined) window.clearTimeout(deadlineTimer);
      OneSignal.User.PushSubscription.removeEventListener('change', onChange);
      resolve(ready);
    };
    const onChange = () => {
      if (hasActivePushSubscription(OneSignal)) finish(true);
    };
    const poll = () => {
      if (hasActivePushSubscription(OneSignal)) {
        finish(true);
        return;
      }
      if (!settled) pollTimer = window.setTimeout(poll, 300);
    };

    OneSignal.User.PushSubscription.addEventListener('change', onChange);
    deadlineTimer = window.setTimeout(() => finish(false), timeoutMs);
    poll();
  });
}

export default function BrowserPushInvitation() {
  const [user, setUser] = useState<any>(() => auth.isGoogleSignedIn() ? auth.getUser() : null);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [subscriptionReady, setSubscriptionReady] = useState(false);
  const [message, setMessage] = useState('');
  const oneSignalClientRef = useRef<OneSignalClient | null>(null);

  useEffect(() => {
    const syncUser = () => setUser(auth.isGoogleSignedIn() ? auth.getUser() : null);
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
    let listeningClient: OneSignalClient | null = null;
    const clearIdentity = () => {
      setVisible(false);
      setReady(false);
      setPermissionGranted(false);
      setSubscriptionReady(false);
      setMessage('');
      oneSignalClientRef.current = null;
      if (oneSignalClientPromise) {
        void oneSignalClientPromise.then(OneSignal => OneSignal.logout()).catch(() => {
          console.warn('EDUKEN browser push identity could not be cleared.');
        });
      }
    };

    if (!user?.id || !auth.isGoogleSignedIn()) {
      clearIdentity();
      return;
    }

    const permission = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    setVisible(permission === 'default' && window.isSecureContext);
    setPermissionGranted(permission === 'granted');

    if (window.isSecureContext && permission !== 'denied') {
      void getOneSignalClient().then(async OneSignal => {
        if (!active) return;
        listeningClient = OneSignal;
        oneSignalClientRef.current = OneSignal;
        setReady(true);

        const syncSubscription = () => {
          if (!active) return;
          const subscribed = hasActivePushSubscription(OneSignal);
          setSubscriptionReady(subscribed);
          if (subscribed) {
            setVisible(false);
            setMessage('');
          }
        };
        OneSignal.User.PushSubscription.addEventListener('change', syncSubscription);
        syncSubscription();

        // Re-read permission after SDK initialization; the pre-init value can be stale.
        const currentPermission = typeof Notification !== 'undefined'
          ? Notification.permission
          : OneSignal.Notifications.permissionNative;
        const granted = currentPermission === 'granted' ||
          OneSignal.Notifications.permissionNative === 'granted' ||
          OneSignal.Notifications.permission === true;
        setPermissionGranted(granted);
        setVisible(currentPermission === 'default' && window.isSecureContext);

        if (granted) {
          await OneSignal.login(String(user.id));
          await OneSignal.User.PushSubscription.optIn();
          const subscribed = await waitForPushSubscription(OneSignal);
          if (!active) return;
          setSubscriptionReady(subscribed);
          setVisible(false);
          setMessage(subscribed
            ? ''
            : 'Notifications are allowed, but this browser has not finished registering with EDUKEN. Tap Retry setup to try again.');
        }
      }).catch(error => {
        if (active) {
          setVisible(false);
          setMessage(error instanceof Error
            ? 'EDUKEN could not prepare browser notifications. Please reload and try again.'
            : 'EDUKEN notifications could not be prepared on this device.');
        }
      });
    }

    return () => {
      active = false;
      if (listeningClient) {
        // The listener is also removed when this signed-in account changes.
        listeningClient.User.PushSubscription.removeEventListener('change', syncSubscriptionPlaceholder);
      }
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
        setMessage('EDUKEN notifications are still preparing. Reload the page and try again.');
        return;
      }

      // Keep the native permission request directly inside the user's click.
      const permissionRequest = OneSignal.Notifications.requestPermission();
      const granted = await permissionRequest;
      const browserPermission = typeof Notification !== 'undefined'
        ? Notification.permission
        : 'unsupported';
      const permissionGranted =
        browserPermission === 'granted' ||
        OneSignal.Notifications.permissionNative === 'granted' ||
        OneSignal.Notifications.permission === true ||
        granted;

      setPermissionGranted(permissionGranted);
      if (!permissionGranted) {
        setVisible(false);
        setMessage(browserPermission === 'denied'
          ? 'Chrome is blocking notifications for EDUKEN. Allow them in Chrome site settings, then reload.'
          : 'Chrome did not confirm notification permission. Check Chrome site settings and try again.');
        return;
      }

      setVisible(false);
      await OneSignal.login(String(user.id));
      await OneSignal.User.PushSubscription.optIn();
      const subscribed = await waitForPushSubscription(OneSignal);
      setSubscriptionReady(subscribed);
      setMessage(subscribed
        ? 'EDUKEN notifications are connected on this browser.'
        : 'Permission is on, but this browser has not completed its EDUKEN subscription. Tap Retry setup to try again.');
    } catch {
      setVisible(false);
      setMessage('EDUKEN could not finish setting up notifications. Your page is still available; tap Retry setup or reload to try again.');
    } finally {
      setBusy(false);
    }
  };

  if (!user?.id) return null;
  const showInvitation = visible || (permissionGranted && !subscriptionReady && ready);

  return (
    <>
      {showInvitation ? <div role="dialog" aria-modal="false" aria-label="Allow EDUKEN notifications" style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + 76px)', left: 12, right: 12, zIndex: 1400, width: 'auto', maxWidth: 760, margin: '0 auto', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '13px 16px', border: '1px solid #cfe1d4', borderRadius: 14, background: '#f1f8f3', boxShadow: '0 12px 32px rgba(16, 48, 31, .18)' }}>
        <div style={{ flex: '1 1 220px' }}>
          <strong style={{ display: 'block', color: '#174c32', marginBottom: 4 }}>📲 {permissionGranted ? 'Finish setting up EDUKEN notifications' : 'Allow EDUKEN to send you notifications?'}</strong>
          <span style={{ display: 'block', color: '#52675a', fontSize: 13, lineHeight: 1.5 }}>Get important admission updates, scholarships and opportunities, even when the website is closed.</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="primary" type="button" disabled={busy || !ready} onClick={() => void allowNotifications()}>
            {busy ? 'Please wait…' : permissionGranted ? 'Retry setup' : ready ? 'Allow' : 'Preparing…'}
          </button>
        </div>
      </div> : null}
      {message ? <p role="status" aria-live="polite" style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + 150px)', left: 12, right: 12, zIndex: 1400, maxWidth: 760, margin: '0 auto', padding: 10, borderRadius: 10, background: '#f1f8f3', color: '#174c32', fontSize: 13, pointerEvents: 'none' }}>{message}</p> : null}
    </>
  );
}
