export type OneSignalPushState = {
  id: string | null;
  token: string | null;
  optedIn: boolean;
};

export type OneSignalClient = {
  init: (options: Record<string, unknown>) => Promise<void>;
  login: (externalId: string) => Promise<void>;
  logout: () => Promise<void>;
  Notifications: {
    requestPermission: () => Promise<boolean>;
    permissionNative?: string;
    permission: boolean;
    addEventListener: (
      event: 'permissionChange' | 'permissionPromptDisplay',
      handler: ((permission: boolean) => void) | ((event: unknown) => void),
    ) => void;
    removeEventListener: (
      event: 'permissionChange' | 'permissionPromptDisplay',
      handler: ((permission: boolean) => void) | ((event: unknown) => void),
    ) => void;
  };
  User: {
    PushSubscription: {
      optIn: () => Promise<void>;
      optOut: () => Promise<void>;
      optedIn: boolean;
      id: string | null;
      token: string | null;
      addEventListener: (
        event: 'change',
        handler: (event: { previous: OneSignalPushState; current: OneSignalPushState }) => void,
      ) => void;
      removeEventListener: (
        event: 'change',
        handler: (event: { previous: OneSignalPushState; current: OneSignalPushState }) => void,
      ) => void;
    };
  };
};

export let oneSignalClientPromise: Promise<OneSignalClient> | null = null;
export const getOneSignalClient = () => {
  if (!oneSignalClientPromise) {
    oneSignalClientPromise = new Promise<OneSignalClient>((resolve, reject) => {
      const w = window as any;
      w.OneSignalDeferred = w.OneSignalDeferred || [];
      w.OneSignalDeferred.push(async (OneSignal: OneSignalClient) => {
        try {
          const hostname = window.location.hostname.toLowerCase();
          const isPreviewHost =
            hostname === 'eduken-consult-preview.timmyjoe385.workers.dev' ||
            /^[a-f0-9]{8}-eduken-consult\\.timmyjoe385\\.workers\\.dev$/.test(hostname);
          const appId = isPreviewHost
            ? 'f4d75482-cc32-4f88-8f7d-f917ce59715e'
            : hostname === 'eduken-consult.timmyjoe385.workers.dev'
              ? '1103f6e1-a4c2-4c83-847f-81b58e84b745'
              : '';
          if (!appId) {
            throw new Error('Browser notifications are not configured for this EDUKEN domain.');
          }
          await OneSignal.init({ appId });
          resolve(OneSignal);
        } catch (error) {
          reject(error);
        }
      });
    });
  }
  return oneSignalClientPromise;
};
