import type { WafJson } from '../waf-types';

export type ActionType = 'Block' | 'Challenge' | 'Captcha' | 'Count' | 'Allow';

export interface HeaderDraft {
  name: string;
  value: string;
}

/** An action in the form of its fields. */
export interface ActionDraft {
  type: ActionType;
  /** Block: answer with an own response. The others: add headers to the request. */
  isCustomized: boolean;
  responseCode: string;
  /** The name of a custom response body; empty for a response without one. */
  responseBody: string;
  headers: HeaderDraft[];
}

export const ACTION_LABELS: Readonly<Record<ActionType, string>> = {
  Block: 'Block',
  Challenge: 'Challenge',
  Captcha: 'CAPTCHA',
  Count: 'Count',
  Allow: 'Allow',
};

const ACTION_TYPES = Object.keys(ACTION_LABELS) as ActionType[];
const DEFAULT_RESPONSE_CODE = '403';
const RESPONSE_CODE_MIN = 200;
const RESPONSE_CODE_MAX = 599;
/** Letters, digits and the other characters of a header name in HTTP. */
const HEADER_NAME_PATTERN = /^[\w!#$%&'*+.^`|~-]+$/;

export function newActionDraft(type: ActionType): ActionDraft {
  return {
    type,
    isCustomized: false,
    responseCode: DEFAULT_RESPONSE_CODE,
    responseBody: '',
    headers: [],
  };
}

function groupOf(parent: WafJson | undefined, name: string): WafJson | undefined {
  const value = parent?.[name];
  return typeof value === 'object' && value !== null ? (value as WafJson) : undefined;
}

export function actionTypeOf(action: WafJson | undefined): ActionType | undefined {
  return ACTION_TYPES.find((type) => action?.[type] !== undefined);
}

function toHeaderDrafts(headers: unknown): HeaderDraft[] {
  if (!Array.isArray(headers)) return [];
  return (headers as WafJson[]).map(({ Name, Value }) => ({
    name: String(Name ?? ''),
    value: String(Value ?? ''),
  }));
}

export function toActionDraft(action: WafJson | undefined, fallback: ActionType): ActionDraft {
  const type = actionTypeOf(action) ?? fallback;
  const options = groupOf(action, type);
  const response = groupOf(options, 'CustomResponse');
  const handling = groupOf(options, 'CustomRequestHandling');
  return {
    type,
    isCustomized: Boolean(response ?? handling),
    responseCode: String(response?.ResponseCode ?? DEFAULT_RESPONSE_CODE),
    responseBody: String(response?.CustomResponseBodyKey ?? ''),
    headers: toHeaderDrafts(response?.ResponseHeaders ?? handling?.InsertHeaders),
  };
}

function toHeaders(headers: readonly HeaderDraft[]): WafJson[] {
  return headers.map(({ name, value }) => ({ Name: name.trim(), Value: value }));
}

/** The members of a group that no field shows. */
function hiddenMembers(group: WafJson | undefined, shownNames: readonly string[]): WafJson {
  const members = Object.entries(group ?? {});
  return Object.fromEntries(members.filter(([name]) => !shownNames.includes(name)));
}

/**
 * The action as WAF stores it. A draft that says the same as `original` gives `original` back, and
 * a changed one keeps the members that the fields don't show.
 */
export function toAction(draft: ActionDraft, original?: WafJson): WafJson {
  if (original && isSameAction(draft, toActionDraft(original, draft.type))) return original;
  const { type, isCustomized, responseBody } = draft;
  const options = groupOf(original, type);
  const others = hiddenMembers(options, ['CustomResponse', 'CustomRequestHandling']);
  if (!isCustomized) return { [type]: others };
  const headers = toHeaders(draft.headers);
  if (type !== 'Block') {
    const handling = hiddenMembers(groupOf(options, 'CustomRequestHandling'), ['InsertHeaders']);
    return {
      [type]: { ...others, CustomRequestHandling: { ...handling, InsertHeaders: headers } },
    };
  }
  const shownNames = ['ResponseCode', 'CustomResponseBodyKey', 'ResponseHeaders'];
  return {
    Block: {
      ...others,
      CustomResponse: {
        ...hiddenMembers(groupOf(options, 'CustomResponse'), shownNames),
        ResponseCode: Number(draft.responseCode),
        ...(responseBody && { CustomResponseBodyKey: responseBody }),
        ...(headers.length > 0 && { ResponseHeaders: headers }),
      },
    },
  };
}

function isSameAction(first: ActionDraft, second: ActionDraft): boolean {
  if (first.type !== second.type || first.isCustomized !== second.isCustomized) return false;
  return !first.isCustomized || JSON.stringify(first) === JSON.stringify(second);
}

export interface ActionErrors {
  responseCode?: string;
  headers?: string;
  /** By the position of the header. */
  headerNames: (string | undefined)[];
}

export function findActionErrors(draft: ActionDraft): ActionErrors {
  if (!draft.isCustomized) return { headerNames: [] };
  const code = Number(draft.responseCode);
  const isCode = Number.isInteger(code) && code >= RESPONSE_CODE_MIN && code <= RESPONSE_CODE_MAX;
  const needsHeader = draft.type !== 'Block' && draft.headers.length === 0;
  return {
    responseCode:
      draft.type === 'Block' && !isCode
        ? `Enter a whole number from ${RESPONSE_CODE_MIN} to ${RESPONSE_CODE_MAX}.`
        : undefined,
    headers: needsHeader ? 'Add at least one header.' : undefined,
    headerNames: draft.headers.map(({ name }) =>
      HEADER_NAME_PATTERN.test(name.trim())
        ? undefined
        : 'Enter a header name without spaces, such as x-order-type.',
    ),
  };
}

export function hasActionErrors({ responseCode, headers, headerNames }: ActionErrors): boolean {
  return Boolean(responseCode ?? headers) || headerNames.some(Boolean);
}

/** The action in one line, for example "Block (response code 429, body busy, 1 header)". */
export function describeAction(draft: ActionDraft): string {
  const label = ACTION_LABELS[draft.type];
  if (!draft.isCustomized) return label;
  const count = draft.headers.length;
  const headers = `${count} ${count === 1 ? 'header' : 'headers'}`;
  if (draft.type !== 'Block') return `${label} (${headers} added)`;
  const body = draft.responseBody && `, body ${draft.responseBody}`;
  return `${label} (response code ${draft.responseCode}${body}${count > 0 ? `, ${headers}` : ''})`;
}
