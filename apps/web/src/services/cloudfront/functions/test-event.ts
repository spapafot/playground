import { isSameValue } from '../../../utils/changed-fields';
import type { FunctionStage } from '../cloudfront-types';

export type TestEventType = 'viewer-request' | 'viewer-response';

export interface NameValue {
  name: string;
  value: string;
}

export interface TestEventValues {
  eventType: TestEventType;
  method: string;
  path: string;
  ip: string;
  headers: NameValue[];
  cookies: NameValue[];
  queryStrings: NameValue[];
  /** Only a viewer response has the fields from here on. */
  statusCode: string;
  responseHeaders: NameValue[];
  responseCookies: NameValue[];
}

/** What the Test tab holds. The page keeps it, so another tab doesn't lose it. */
export interface TestForm {
  stage: FunctionStage;
  values: TestEventValues;
  /** The event as text, once the user edits it that way. It then counts, not the fields. */
  json: string | null;
}

export type TestErrors = Partial<Record<keyof TestEventValues, string>>;

export const EVENT_TYPE_LABELS: Readonly<Record<TestEventType, string>> = {
  'viewer-request': 'Viewer request',
  'viewer-response': 'Viewer response',
};
export const HTTP_METHODS = ['GET', 'HEAD', 'OPTIONS', 'PUT', 'POST', 'PATCH', 'DELETE'];

export const NEW_TEST_FORM: TestForm = {
  stage: 'DEVELOPMENT',
  values: {
    eventType: 'viewer-request',
    method: 'GET',
    path: '/index.html',
    ip: '192.0.2.10',
    headers: [],
    cookies: [],
    queryStrings: [],
    statusCode: '200',
    responseHeaders: [],
    responseCookies: [],
  },
  json: null,
};

interface Member {
  value: string;
  multiValue?: { value: string }[];
}
type Members = Record<string, Member>;

/** A name that is there more than once has all its values in `multiValue`. */
function toMembers(rows: readonly NameValue[], toName = (name: string) => name): Members {
  const valuesByName = new Map<string, string[]>();
  for (const { name, value } of rows) {
    const key = toName(name.trim());
    valuesByName.set(key, [...(valuesByName.get(key) ?? []), value]);
  }
  return Object.fromEntries(
    [...valuesByName].map(([name, values]) => [
      name,
      {
        value: values[0] ?? '',
        ...(values.length > 1 && { multiValue: values.map((value) => ({ value })) }),
      },
    ]),
  );
}

const toHeaders = (rows: readonly NameValue[]) => toMembers(rows, (name) => name.toLowerCase());

/** The event as a function gets it, with the names of headers in lower case. */
export function toEvent(values: TestEventValues): object {
  return {
    version: '1.0',
    context: { eventType: values.eventType },
    viewer: { ip: values.ip.trim() },
    request: {
      method: values.method,
      uri: values.path,
      querystring: toMembers(values.queryStrings),
      headers: toHeaders(values.headers),
      cookies: toMembers(values.cookies),
    },
    ...(values.eventType === 'viewer-response' && {
      response: {
        statusCode: Number(values.statusCode),
        headers: toHeaders(values.responseHeaders),
        cookies: toMembers(values.responseCookies),
      },
    }),
  };
}

export function toEventJson(values: TestEventValues): string {
  return JSON.stringify(toEvent(values), null, 2);
}

function toRows(members: Members | undefined): NameValue[] {
  return Object.entries(members ?? {}).flatMap(([name, { value, multiValue }]) =>
    (multiValue ?? [{ value }]).map((entry) => ({ name, value: entry.value })),
  );
}

/** The fields for an edited event, or null when they can't show everything that is in it. */
export function fromEventJson(text: string): TestEventValues | null {
  try {
    const event = JSON.parse(text);
    const { request, response } = event;
    const values: TestEventValues = {
      eventType: event.context.eventType,
      method: request.method,
      path: request.uri,
      ip: event.viewer.ip,
      headers: toRows(request.headers),
      cookies: toRows(request.cookies),
      queryStrings: toRows(request.querystring),
      statusCode: String(response?.statusCode ?? NEW_TEST_FORM.values.statusCode),
      responseHeaders: toRows(response?.headers),
      responseCookies: toRows(response?.cookies),
    };
    const isKnown = values.eventType in EVENT_TYPE_LABELS && HTTP_METHODS.includes(values.method);
    return isKnown && isSameValue(toEvent(values), event) ? values : null;
  } catch {
    return null;
  }
}

export function eventJsonError(text: string): string | undefined {
  try {
    const event: unknown = JSON.parse(text);
    if (typeof event === 'object' && event !== null && !Array.isArray(event)) return undefined;
  } catch {
    // The same message
  }
  return 'Enter the event as a JSON object.';
}

const LIST_LABELS = {
  headers: 'header',
  cookies: 'cookie',
  queryStrings: 'query string',
  responseHeaders: 'header',
  responseCookies: 'cookie',
} as const;

export function validateTestEvent(values: TestEventValues): TestErrors {
  const isResponse = values.eventType === 'viewer-response';
  const errors: TestErrors = {};
  if (!values.path.startsWith('/')) errors.path = 'Enter a path that begins with a slash.';
  if (!values.ip.trim()) errors.ip = 'Enter an IP address.';
  if (isResponse && !/^[1-5]\d\d$/.test(values.statusCode.trim())) {
    errors.statusCode = 'Enter a status code from 100 to 599.';
  }
  for (const [field, noun] of Object.entries(LIST_LABELS)) {
    const list = field as keyof typeof LIST_LABELS;
    if (list.startsWith('response') && !isResponse) continue;
    if (values[list].some(({ name }) => !name.trim())) {
      errors[list] = `Enter a name for each ${noun}.`;
    }
  }
  return errors;
}
