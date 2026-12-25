import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "./lib/sentry-options";
import { sentryTunnelTarget, sentryTunnelUrl } from "./lib/security/sentry-tunnel";

const tunnel = sentryTunnelTarget(sentryOptions.dsn);

Sentry.init({
  ...sentryOptions,
  // The proxy (src/proxy.ts) answers the same-origin /monitoring tunnel and forwards
  // only the report. It needs no session, so omit credentials.
  ...(tunnel && { tunnel: sentryTunnelUrl(tunnel) }),
  transportOptions: { fetchOptions: { credentials: "omit" } },
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
