import type { IncomingHttpHeaders, IncomingMessage } from 'node:http';
import https from 'node:https';
import { Readable } from 'node:stream';
import type { MiddlewareHandler } from 'hono';
import type { AppConfig } from './config.js';
import type { EmulatorConnection } from './emulator/connection.js';

/**
 * Amplify Hosting sites. The emulator serves a branch's files at
 * /_aws/amplify/<app id>/<branch display name>/<path> on its own host. Playground gives each
 * branch a host of its own, <display name>.<app id>.localhost:<API port>, so a site's
 * root-absolute asset paths (/assets/index.js) resolve, and so the site is another origin that
 * the local-requests guard keeps away from /api.
 */
const SITE_HOST_SUFFIX = '.localhost';
const SITE_PATH_PREFIX = '/_aws/amplify';
/** Browsers send host names in lower case; the emulator matches display names either way. */
const DISPLAY_NAME_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const APP_ID_LABEL = /^[a-z0-9]{1,63}$/;
/** An encoded slash or backslash could turn one path segment into several on the emulator. */
const ENCODED_SEPARATOR = /%2f|%5c|\\/i;
const SITE_METHODS = new Set(['GET', 'HEAD']);
const PROXY_TIMEOUT_MS = 30_000;
const FORWARDED_REQUEST_HEADERS = [
  'accept',
  'accept-encoding',
  'accept-language',
  'authorization',
  'cookie',
  'if-modified-since',
  'if-none-match',
  'range',
] as const;
/** Connection-level headers that describe the hop to the emulator, not the site's response. */
const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

export interface SiteAddress {
  appId: string;
  /** The branch's display name, lower case. */
  displayName: string;
}

function hostNameOf(hostHeader: string): string {
  // Site hosts are never IPv6 literals, so the port is whatever follows the last colon
  const portSeparator = hostHeader.lastIndexOf(':');
  const hostName = portSeparator === -1 ? hostHeader : hostHeader.slice(0, portSeparator);
  return hostName.toLowerCase();
}

/** Reads <display name>.<app id>.localhost[:port]; anything else is not a site host. */
export function parseSiteHost(hostHeader: string | undefined): SiteAddress | null {
  if (!hostHeader) return null;
  const hostName = hostNameOf(hostHeader);
  if (!hostName.endsWith(SITE_HOST_SUFFIX)) return null;
  const labels = hostName.slice(0, -SITE_HOST_SUFFIX.length).split('.');
  if (labels.length !== 2) return null;
  const [displayName, appId] = labels as [string, string];
  if (!DISPLAY_NAME_LABEL.test(displayName) || !APP_ID_LABEL.test(appId)) return null;
  return { appId, displayName };
}

/**
 * The address a branch's site is visited at, for the branch DTO's siteUrl. Null when the
 * display name cannot be a host label (longer than 63 characters, or other characters).
 */
export function siteUrlFor(apiPort: number, appId: string, displayName: string): string | null {
  const hostLabel = displayName.toLowerCase();
  const appLabel = appId.toLowerCase();
  if (!DISPLAY_NAME_LABEL.test(hostLabel) || !APP_ID_LABEL.test(appLabel)) return null;
  return `http://${hostLabel}.${appLabel}.localhost:${apiPort}/`;
}

/** Maps a redirect to the emulator's own site path back onto the site host. */
function rewriteLocation(location: string, sitePrefix: string, emulatorOrigin: string): string {
  const pathStart = location.startsWith(emulatorOrigin) ? emulatorOrigin.length : 0;
  const locationPath = location.slice(pathStart);
  if (locationPath.toLowerCase().startsWith(sitePrefix.toLowerCase())) {
    return `/${locationPath.slice(sitePrefix.length)}`;
  }
  return location;
}

function responseHeaders(
  incoming: IncomingHttpHeaders,
  sitePrefix: string,
  emulatorOrigin: string,
): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(incoming)) {
    if (value === undefined || HOP_BY_HOP_HEADERS.has(name)) continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      headers.append(
        name,
        name === 'location' ? rewriteLocation(item, sitePrefix, emulatorOrigin) : item,
      );
    }
  }
  headers.set('X-Content-Type-Options', 'nosniff');
  return headers;
}

function plainText(status: number, text: string): Response {
  return new Response(text, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' },
  });
}

function requestEmulator(
  target: URL,
  method: string,
  headers: Record<string, string>,
  agent: https.Agent,
): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const request = https.request(
      target,
      { method, headers, agent, timeout: PROXY_TIMEOUT_MS },
      resolve,
    );
    request.on('timeout', () => request.destroy(new Error('The emulator did not answer.')));
    request.on('error', reject);
    request.end();
  });
}

async function proxySite(
  request: Request,
  site: SiteAddress,
  config: AppConfig,
  connection: EmulatorConnection,
): Promise<Response> {
  if (!SITE_METHODS.has(request.method)) {
    return plainText(405, 'Method not allowed.');
  }
  // The URL parser has already removed "." and ".." segments from the path
  const { pathname, search } = new URL(request.url);
  if (ENCODED_SEPARATOR.test(pathname)) {
    return plainText(400, 'Bad request.');
  }
  const sitePrefix = `${SITE_PATH_PREFIX}/${site.appId}/${site.displayName}/`;
  const emulatorOrigin = new URL(config.emulatorEndpoint).origin;
  const target = new URL(`${sitePrefix}${pathname.slice(1)}${search}`, emulatorOrigin);

  const headers: Record<string, string> = {};
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) headers[name] = value;
  }

  let response: IncomingMessage;
  try {
    response = await requestEmulator(
      target,
      request.method,
      headers,
      connection.getSession().httpsAgent,
    );
  } catch {
    return plainText(502, 'The emulator is not reachable, so this site cannot be shown.');
  }
  const status = response.statusCode ?? 502;
  const outgoingHeaders = responseHeaders(response.headers, sitePrefix, emulatorOrigin);
  const hasBody = request.method !== 'HEAD' && status !== 204 && status !== 304;
  if (!hasBody) {
    response.resume();
    return new Response(null, { status, headers: outgoingHeaders });
  }
  return new Response(Readable.toWeb(response) as ReadableStream<Uint8Array>, {
    status,
    headers: outgoingHeaders,
  });
}

/**
 * Answers every request on a site host from the emulator, whatever its path, so /api on a site
 * host is the site's own path and never Playground's API. Other hosts go on to the API.
 */
export function hostedSites(config: AppConfig, connection: EmulatorConnection): MiddlewareHandler {
  return async (context, next) => {
    const site = parseSiteHost(context.req.header('host'));
    if (!site) {
      await next();
      return;
    }
    return proxySite(context.req.raw, site, config, connection);
  };
}
