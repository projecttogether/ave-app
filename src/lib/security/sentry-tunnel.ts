import { suppressTracing } from '@sentry/nextjs'

export type SentryTunnelTarget = { orgId: string; projectId: string; region?: string }

export const SENTRY_TUNNEL_PATHS = new Set(['/monitoring', '/monitoring/'])

export function isSentryTunnelPath(pathname: string): boolean {
  return SENTRY_TUNNEL_PATHS.has(pathname.toLowerCase())
}

// Browser envelopes are small; Sentry's own ingest limit for a whole envelope is larger,
// but nothing this app sends approaches it.
export const SENTRY_TUNNEL_MAX_BYTES = 1024 * 1024

/**
 * Derives the tunnel query (`o`, `p`, `r`) from the DSN, the way `@sentry/nextjs` 11.4
 * did for `tunnelRoute`. Returns null for anything that is not a Sentry SaaS DSN, which
 * disables the tunnel.
 */
export function sentryTunnelTarget(dsn: string | undefined): SentryTunnelTarget | null {
  if (!dsn) return null
  let url: URL
  try {
    url = new URL(dsn)
  } catch {
    return null
  }
  const host = url.hostname.match(/^o(\d+)\.ingest(?:\.([a-z]{2}))?\.sentry\.io$/)
  const projectId = url.pathname.split('/').filter(Boolean).pop()?.match(/^\d+/)?.[0]
  if (!host || !projectId) return null
  return { orgId: host[1], projectId, ...(host[2] ? { region: host[2] } : {}) }
}

/**
 * The browser SDK's tunnel URL: exactly the query `rejectSentryTunnelRequest` accepts.
 */
export function sentryTunnelUrl(target: SentryTunnelTarget): string {
  const query = new URLSearchParams({ o: target.orgId, p: target.projectId })
  if (target.region) query.set('r', target.region)
  return `/monitoring?${query}`
}

/**
 * Only envelopes for this app's own project may pass. Returns the HTTP status for a
 * rejected request, or null when the request may be forwarded.
 */
export function rejectSentryTunnelRequest(
  target: SentryTunnelTarget | null,
  request: { method: string; searchParams: URLSearchParams; contentLength: string | null },
): number | null {
  if (!target) return 404
  if (request.method !== 'POST') return 405

  const { searchParams } = request
  const keys = [...searchParams.keys()]
  const allowed = target.region ? ['o', 'p', 'r'] : ['o', 'p']
  if (keys.length !== allowed.length || !allowed.every(key => searchParams.getAll(key).length === 1)) return 403
  if (searchParams.get('o') !== target.orgId || searchParams.get('p') !== target.projectId) return 403
  if (target.region && searchParams.get('r') !== target.region) return 403

  if (request.contentLength === null) return 411
  const length = Number(request.contentLength)
  if (!/^\d+$/.test(request.contentLength) || length > SENTRY_TUNNEL_MAX_BYTES) return 413
  return null
}

/**
 * Sends an accepted envelope to Sentry. Only the body goes out: the visitor's request
 * headers hold their IP address, user agent, and language.
 */
export async function forwardSentryEnvelope(target: SentryTunnelTarget, request: Request): Promise<Response> {
  const host = ['o' + target.orgId, 'ingest', target.region, 'sentry.io'].filter(Boolean).join('.')
  try {
    const body = await request.arrayBuffer()
    const response = await suppressTracing(() => fetch(`https://${host}/api/${target.projectId}/envelope/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-sentry-envelope' },
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(30_000),
    }))
    await response.body?.cancel()
    // The browser SDK pauses sending when Sentry reports a rate limit.
    const headers = new Headers({ 'Cache-Control': 'no-store' })
    for (const name of ['Retry-After', 'X-Sentry-Rate-Limits']) {
      const value = response.headers.get(name)
      if (value) headers.set(name, value)
    }
    return new Response(null, { status: response.status, headers })
  } catch {
    return new Response(null, { status: 502, headers: { 'Cache-Control': 'no-store' } })
  }
}
