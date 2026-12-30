import { EMPTY_VALUE } from '../../config';
import { formatDateTime } from '../../utils/format';

const IN_PROGRESS = 'InProgress';

export const DEFAULT_BEHAVIOR_LABEL = 'Default (*)';

export const VIEWER_PROTOCOL_LABELS: Readonly<Record<string, string>> = {
  'allow-all': 'HTTP and HTTPS',
  'redirect-to-https': 'Redirect HTTP to HTTPS',
  'https-only': 'HTTPS only',
};

export const PRICE_CLASS_LABELS: Readonly<Record<string, string>> = {
  PriceClass_All: 'Use all edge locations (best performance)',
  PriceClass_100: 'Use only North America and Europe',
  PriceClass_200: 'Use North America, Europe, Asia, Middle East, and Africa',
};

export const HTTP_VERSION_LABELS: Readonly<Record<string, string>> = {
  'http1.1': 'HTTP/1.1, HTTP/1.0',
  http2: 'HTTP/2, HTTP/1.1, HTTP/1.0',
  http3: 'HTTP/3, HTTP/1.1, HTTP/1.0',
  http2and3: 'HTTP/3, HTTP/2, HTTP/1.1, HTTP/1.0',
};

/** The console shows "Deploying" where the date of the last change will be. */
export function lastModifiedLabel({
  status,
  lastModifiedAt,
}: {
  status: string;
  lastModifiedAt: string | null;
}): string {
  return status === IN_PROGRESS ? 'Deploying' : formatDateTime(lastModifiedAt);
}

export function invalidationStatusLabel(status: string): string {
  return status === IN_PROGRESS ? 'In progress' : status;
}

export function behaviorLabel(pathPattern: string | null): string {
  return pathPattern ?? DEFAULT_BEHAVIOR_LABEL;
}

export function orEmpty(text: string | number | null | undefined): string {
  return text === null || text === undefined || text === '' ? EMPTY_VALUE : String(text);
}
