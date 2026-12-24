import * as Sentry from '@sentry/react';

const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;

/** Error monitoring is only switched on when VITE_SENTRY_DSN is set at build time. */
export const monitoringEnabled = Boolean(dsn);

export function initMonitoring() {
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    integrations: [Sentry.browserTracingIntegration()],
    tracesSampleRate: 0.1,
    // Attach the request id the API returns so a browser error can be matched to server logs.
    beforeSend(event, hint) {
      const err = hint.originalException as { response?: { headers?: Record<string, string> } } | undefined;
      const requestId = err?.response?.headers?.['x-request-id'];
      if (requestId) event.tags = { ...event.tags, request_id: requestId };
      return event;
    },
  });
}

export { Sentry };
