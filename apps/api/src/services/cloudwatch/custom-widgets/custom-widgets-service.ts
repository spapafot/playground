import { InvokeCommand, type LambdaClient } from '@aws-sdk/client-lambda';

/** The emulator's only account, for a function given by name rather than by ARN. */
const DEFAULT_ACCOUNT_ID = '000000000000';
const ARN_ACCOUNT_PART = 4;
const JSON_INDENT = 2;

/** What the dashboard knows about the widget, sent to the function as widgetContext. */
export interface CustomWidgetContextInput {
  dashboardName: string;
  widgetId: string;
  title: string;
  timeRange: {
    mode: 'relative' | 'absolute';
    /** Milliseconds since the epoch. */
    start: number;
    end: number;
    /** For a relative range: how far back it starts, in milliseconds. */
    relativeStart?: number;
  };
  /** Seconds. */
  period: number;
  isAutoPeriod: boolean;
  /** Pixels the widget's content has. */
  width: number;
  height: number;
}

export interface CustomWidgetCall {
  /** The function's ARN or name. */
  endpoint: string;
  params: Record<string, unknown>;
  widgetContext: CustomWidgetContextInput;
  /**
   * The values of the form fields in the widget's HTML, by field name, when a cwdb-action
   * calls a function; the console sends them as widgetContext.forms.all.
   */
  forms?: Record<string, string>;
}

export type CustomWidgetResult =
  | { kind: 'html'; content: string }
  | { kind: 'markdown'; content: string }
  | { kind: 'json'; content: string }
  | { kind: 'error'; errorType: string | null; message: string };

function accountOf(endpoint: string): string {
  const parts = endpoint.split(':');
  const account = endpoint.startsWith('arn:') ? parts[ARN_ACCOUNT_PART] : undefined;
  return account !== undefined && account !== '' ? account : DEFAULT_ACCOUNT_ID;
}

/**
 * The event the console sends: the widget's parameters at the top level, as the console's
 * samples read them, and a widgetContext that also holds them.
 */
export function buildCustomWidgetEvent(call: CustomWidgetCall): Record<string, unknown> {
  const { widgetContext, params, endpoint, forms } = call;
  return {
    ...params,
    widgetContext: {
      dashboardName: widgetContext.dashboardName,
      widgetId: widgetContext.widgetId,
      accountId: accountOf(endpoint),
      locale: 'en',
      timezone: { label: 'UTC', offsetISO: '+00:00', offsetInMinutes: 0 },
      period: widgetContext.period,
      isAutoPeriod: widgetContext.isAutoPeriod,
      timeRange: widgetContext.timeRange,
      theme: 'light',
      linkCharts: true,
      title: widgetContext.title,
      forms: { all: forms ?? {} },
      params,
      width: widgetContext.width,
      height: widgetContext.height,
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false };
  }
}

/** A string is HTML, `{"markdown": ...}` is Markdown, and any other JSON is shown as JSON. */
export function readCustomWidgetPayload(
  payload: string,
  functionError: string | undefined,
): CustomWidgetResult {
  const parsed = parseJson(payload);
  if (functionError !== undefined) {
    const error = parsed.ok && isRecord(parsed.value) ? parsed.value : {};
    return {
      kind: 'error',
      errorType: typeof error.errorType === 'string' ? error.errorType : functionError,
      message: typeof error.errorMessage === 'string' ? error.errorMessage : payload,
    };
  }
  if (!parsed.ok) return { kind: 'html', content: payload };
  if (typeof parsed.value === 'string') return { kind: 'html', content: parsed.value };
  if (isRecord(parsed.value) && typeof parsed.value.markdown === 'string') {
    return { kind: 'markdown', content: parsed.value.markdown };
  }
  return { kind: 'json', content: JSON.stringify(parsed.value, null, JSON_INDENT) };
}

export function createCustomWidgetsService(getLambdaClient: () => LambdaClient) {
  /** Calls the widget's function and returns what it answered; a missing function throws. */
  async function callCustomWidget(call: CustomWidgetCall): Promise<CustomWidgetResult> {
    const response = await getLambdaClient().send(
      new InvokeCommand({
        FunctionName: call.endpoint,
        Payload: new TextEncoder().encode(JSON.stringify(buildCustomWidgetEvent(call))),
      }),
    );
    const payload = response.Payload ? new TextDecoder().decode(response.Payload) : '';
    return readCustomWidgetPayload(payload, response.FunctionError);
  }

  return { callCustomWidget };
}

export type CustomWidgetsService = ReturnType<typeof createCustomWidgetsService>;
