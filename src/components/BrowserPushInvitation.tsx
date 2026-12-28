import { useEffect, useRef, useState } from 'react';
import { auth } from '../lib/api';
import { getOneSignalClient, oneSignalClientPromise, type OneSignalClient } from '../lib/onesignal';

function hasActivePushSubscription(OneSignal: OneSignalClient) {
  return Boolean(
    OneSignal.User.PushSubscription.id &&
    OneSignal.User.PushSubscription.token &&
    OneSignal.User.PushSubscription.optedIn
  );
}

async function collectPushDiagnostics(OneSignal: OneSignalClient) {
  const permission = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  let registrations: ServiceWorkerRegistration[] = [];
  let browserSubscription: PushSubscription | null = null;
  let serviceWorkerState = 'unsupported';
  try {
    if ('serviceWorker' in navigator) {
      registrations = await navigator.serviceWorker.getRegistrations();
      const rootRegistration = registrations.find(registration => {
        try { return new URL(registration.scope).origin === window.location.origin && new URL(registration.scope).pathname === '/'; }
        catch { return false; }
      });
      serviceWorkerState = rootRegistration
        ? (rootRegistration.active ? 'root-worker-active' : rootRegistration.installing ? 'root-worker-installing' : rootRegistration.waiting ? 'root-worker-waiting' : 'root-worker-no-active-worker')
        : 'root-worker-not-registered';
      browserSubscription = rootRegistration ? await rootRegistration.pushManager.getSubscription() : null;
    }
  } catch (error) {
    serviceWorkerState = 'service-worker-check-error';
  }
  return [
    'Diagnostic (no private token exposed):',
    'permission=' + permission,
    'secureContext=' + String(window.isSecureContext),
    'serviceWorker=' + serviceWorkerState,
    'registrationCount=' + String(registrations.length),
    'browserPushSubscription=' + (browserSubscription ? 'present' : 'absent'),
    'oneSignalSubscriptionId=' + (OneSignal.User.PushSubscription.id ? 'present' : 'absent'),
    'oneSignalToken=' + (OneSignal.User.PushSubscription.token ? 'present' : 'absent'),
    'oneSignalOptedIn=' + String(OneSignal.User.PushSubscription.optedIn),
    'userAgent=' + navigator.userAgent
  ].join(' | ');
}

function waitForPushSubscription(OneSignal: OneSignalClient, timeoutMs = 15000) {
  if (hasActivePushSubscription(OneSignal)) return Promise.resolve(true);

  return new Promise<boolean>(resolve => {
    let settled = false;
    let pollTimerId: number | undefined;
    let deadlineTimerId: number | undefined;

    const finish = (ready: boolean) => {
      if (settled) return;
      settled = true;
      if (pollTimerId !== undefined) window.clearTimeout(pollTimerId);
      if (deadlineTimerId !== undefined) window.clearTimeout(deadlineTimerId);
      OneSignal.User.PushSubscription.removeEventListener('change', check);
      resolve(ready);
    };

    const check = () => {
      if (hasActivePushSubscription(OneSignal)) finish(true);
    };

    OneSignal.User.PushSubscription.addEventListener('change', check);

    const poll = () => {
      if (hasActivePushSubscription(OneSignal)) {
        finish(true);
        return;
      }
      if (settled) return;
      pollTimerId = window.setTimeout(poll, 300);
    };

    deadlineTimerId = window.setTimeout(() => finish(false), timeoutMs);
    poll();
  });
}

export default function BrowserPushInvitation() {
  const [user, setUser] = useState<any>(() => auth.isGoogleSignedIn() ? auth.getUser() : null);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [subscriptionReady, setSubscriptionReady] = useState(false);
  const oneSignalClientRef = useRef<OneSignalClient | null>(null);
  const subscriptionClientRef = useRef<OneSignalClient | null>(null);
  const subscriptionListenerRef = useRef<(() => void) | null>(null);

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
      setPermissionGranted(false);
      setSubscriptionReady(false);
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
    setPermissionGranted(permission === 'granted');
    setVisible(permission === 'default' && window.isSecureContext);

    void getOneSignalClient().then(async OneSignal => {
      if (!active) return;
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
      subscriptionClientRef.current = OneSignal;
      subscriptionListenerRef.current = syncSubscription;
      OneSignal.User.PushSubscription.addEventListener('change', syncSubscription);
      syncSubscription();

      // Read permission after SDK initialization; the earlier browser value may
      // have been captured before OneSignal finished initializing.
      const currentPermission =
        typeof Notification !== 'undefined' ? Notification.permission : OneSignal.Notifications.permissionNative;
      const granted = currentPermission === 'granted' || OneSignal.Notifications.permissionNative === 'granted';
      setPermissionGranted(granted);
      setVisible(currentPermission === 'default' && window.isSecureContext);

      if (granted) {
        await OneSignal.login(String(user.id));
        await OneSignal.User.PushSubscription.optIn();
        const subscribed = await waitForPushSubscription(OneSignal);
        if (active && !subscribed) {
          setMessage('Notifications are allowed, but this phone has not finished registering with EDUKEN. ' + await collectPushDiagnostics(OneSignal));
        }
      }
    }).catch(error => {
      if (active) setMessage(error instanceof Error ? error.message : 'EDUKEN notifications could not be prepared on this device.');
    });

    return () => {
      active = false;
      if (subscriptionClientRef.current && subscriptionListenerRef.current) {
        subscriptionClientRef.current.User.PushSubscription.removeEventListener('change', subscriptionListenerRef.current);
      }
      subscriptionClientRef.current = null;
      subscriptionListenerRef.current = null;
    };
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

      // Keep the native permission request directly inside the user's click.
      const permissionRequest = OneSignal.Notifications.requestPermission();
      const granted = await permissionRequest;
      const browserPermission =
        typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
      const permissionIsGranted =
        browserPermission === 'granted' ||
        OneSignal.Notifications.permissionNative === 'granted' ||
        OneSignal.Notifications.permission ||
        granted;

      setPermissionGranted(permissionIsGranted);
      if (!permissionIsGranted) {
        setVisible(browserPermission === 'default' && window.isSecureContext);
        setMessage(
          browserPermission === 'denied'
            ? 'Chrome is blocking notifications for this site. Allow EDUKEN in Chrome site settings, then reload.'
            : 'Chrome has not granted notification permission yet. If no browser prompt appeared, check Chrome site settings for EDUKEN.'
        );
        return;
      }

      await OneSignal.login(String(user.id));
      await OneSignal.User.PushSubscription.optIn();
      const subscribed = await waitForPushSubscription(OneSignal);
      setSubscriptionReady(subscribed);

      if (!subscribed) {
        setVisible(true);
        setMessage('Chrome permission is on, but this device has not registered its push subscription yet. ' + await collectPushDiagnostics(OneSignal));
        return;
      }

      setVisible(false);
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'EDUKEN notifications could not be enabled on this device.');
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
            {busy ? 'Please wait…' : ready ? permissionGranted ? 'Retry setup' : 'Allow' : 'Preparing…'}
          </button>
        </div>
      </div> : null}
      {message ? <p role="status" aria-live="polite" style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + 150px)', left: 12, right: 12, zIndex: 1400, maxWidth: 760, margin: '0 auto', padding: 10, borderRadius: 10, background: '#f1f8f3', color: '#174c32', fontSize: 13, pointerEvents: 'none' }}>{message}</p> : null}
    </>
  );
}
