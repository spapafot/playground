import { request } from '../../../../api/client';
import { graphTimeWindow, type GraphTimeRange } from '../../time-range/graph-time-range';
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

/** Whether a text is a Lambda function name or ARN the API can call. */
export function isFunctionEndpoint(value: string): boolean {
  return value !== '' && value.length <= MAX_FUNCTION_LENGTH && FUNCTION_PATTERN.test(value);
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
  } else if (!isFunctionEndpoint(endpoint)) {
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

/** The time range as the function gets it in widgetContext.timeRange. */
export function widgetTimeRange(range: GraphTimeRange): CustomWidgetContext['timeRange'] {
  const window = graphTimeWindow(range);
  const start = window.startTime.getTime();
  const end = window.endTime.getTime();
  return range.kind === 'relative'
    ? { mode: 'relative', start, end, relativeStart: end - start }
    : { mode: 'absolute', start, end };
}

export async function callCustomWidget(input: {
  endpoint: string;
  params: JsonObject;
  widgetContext: CustomWidgetContext;
  /** The widget's form field values, sent with a cwdb-action's call. */
  forms?: Record<string, string>;
}): Promise<CustomWidgetResult> {
  const body = await request<{ result: CustomWidgetResult }>('/cloudwatch/custom-widgets/call', {
    method: 'POST',
    body: input,
  });
  return body.result;
}
