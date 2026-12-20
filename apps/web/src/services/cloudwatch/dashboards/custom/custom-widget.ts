import { request } from '../../../../api/client';
import type { WidgetPosition } from '../dashboard-body';
import { isObject, stringOr, type JsonObject } from '../json-values';

const NEW_CUSTOM_SIZE = { width: 12, height: 6 };
/** Lambda takes a function name, a partial ARN or a full ARN with a version or alias. */
const FUNCTION_PATTERN = /^[A-Za-z0-9_:.$-]+$/;
const MAX_FUNCTION_LENGTH = 256;
const JSON_INDENT = 2;

export interface CustomWidgetUpdateOn {
  refresh: boolean;
  resize: boolean;
  timeRange: boolean;
}

export interface CustomWidgetSettings {
  title: string;
  /** The Lambda function's ARN (or name). */
  endpoint: string;
  params: JsonObject;
  updateOn: CustomWidgetUpdateOn;
}

/** A widget without updateOn calls its function again on refresh, resize and time range. */
function readUpdateOn(value: unknown): CustomWidgetUpdateOn {
  const updateOn = isObject(value) ? value : {};
  return {
    refresh: updateOn.refresh !== false,
    resize: updateOn.resize !== false,
    timeRange: updateOn.timeRange !== false,
  };
}

export function readCustomWidget(properties: JsonObject): CustomWidgetSettings {
  return {
    title: stringOr(properties.title, 'Custom widget'),
    endpoint: stringOr(properties.endpoint, ''),
    params: isObject(properties.params) ? properties.params : {},
    updateOn: readUpdateOn(properties.updateOn),
  };
}

export interface CustomWidgetDraft {
  title: string;
  endpoint: string;
  /** The parameters as JSON text. */
  paramsText: string;
  updateOn: CustomWidgetUpdateOn;
}

export function emptyCustomDraft(): CustomWidgetDraft {
  return {
    title: '',
    endpoint: '',
    paramsText: '{}',
    updateOn: { refresh: true, resize: true, timeRange: true },
  };
}

export function customDraftFromProperties(properties: JsonObject): CustomWidgetDraft {
  const settings = readCustomWidget(properties);
  return {
    title: stringOr(properties.title, ''),
    endpoint: settings.endpoint,
    paramsText: JSON.stringify(settings.params, null, JSON_INDENT),
    updateOn: settings.updateOn,
  };
}

export function parseParams(text: string): JsonObject | null {
  if (text.trim() === '') return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return isObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function validateCustomDraft(
  draft: CustomWidgetDraft,
): Partial<Record<'endpoint' | 'paramsText', string>> {
  const errors: Partial<Record<'endpoint' | 'paramsText', string>> = {};
  const endpoint = draft.endpoint.trim();
  if (endpoint === '') {
    errors.endpoint = 'Choose a function or enter its ARN.';
  } else if (endpoint.length > MAX_FUNCTION_LENGTH || !FUNCTION_PATTERN.test(endpoint)) {
    errors.endpoint =
      'Enter a function name or ARN, such as arn:aws:lambda:<region>:<account>:function:<name>.';
  }
  if (parseParams(draft.paramsText) === null) {
    errors.paramsText = 'Enter the parameters as a JSON object, such as {"name": "value"}.';
  }
  return errors;
}

/** Editing keeps the properties Playground does not edit from `previous`. */
export function buildCustomProperties(
  draft: CustomWidgetDraft,
  previous: JsonObject = {},
): JsonObject {
  const properties: JsonObject = {
    ...previous,
    endpoint: draft.endpoint.trim(),
    params: parseParams(draft.paramsText) ?? {},
    updateOn: { ...draft.updateOn },
  };
  if (draft.title.trim() !== '') properties.title = draft.title.trim();
  else delete properties.title;
  return properties;
}

export function newCustomWidgetPosition(y: number): WidgetPosition {
  return { x: 0, y, ...NEW_CUSTOM_SIZE };
}

export function createCustomWidgetJson(draft: CustomWidgetDraft, y: number): JsonObject {
  return {
    type: 'custom',
    ...newCustomWidgetPosition(y),
    properties: buildCustomProperties(draft),
  };
}

export interface CustomWidgetContext {
  dashboardName: string;
  widgetId: string;
  title: string;
  timeRange: { mode: 'relative' | 'absolute'; start: number; end: number; relativeStart?: number };
  period: number;
  isAutoPeriod: boolean;
  width: number;
  height: number;
}

export type CustomWidgetResult =
  | { kind: 'html'; content: string }
  | { kind: 'markdown'; content: string }
  | { kind: 'json'; content: string }
  | { kind: 'error'; errorType: string | null; message: string };

export async function callCustomWidget(input: {
  endpoint: string;
  params: JsonObject;
  widgetContext: CustomWidgetContext;
}): Promise<CustomWidgetResult> {
  const body = await request<{ result: CustomWidgetResult }>('/cloudwatch/custom-widgets/call', {
    method: 'POST',
    body: input,
  });
  return body.result;
}

/**
 * HTML gets the dashboard's font and plain table styles, unless it asks for none with an
 * element of class cwdb-no-default-styles, as the console does.
 */
export function customWidgetDocument(html: string): string {
  if (html.includes('cwdb-no-default-styles')) return html;
  const styles =
    '<style>body{margin:0;font-family:"Open Sans","Helvetica Neue",Roboto,Arial,sans-serif;' +
    'font-size:14px;line-height:20px;color:#000716}table{border-collapse:collapse}' +
    'th,td{border-bottom:1px solid #e9ebed;padding:4px 8px;text-align:left}a{color:#006ce0}</style>';
  return `${styles}${html}`;
}
