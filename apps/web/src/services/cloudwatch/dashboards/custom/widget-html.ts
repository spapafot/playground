import { isObject, type JsonObject } from '../json-values';

/*
 * How a custom widget's HTML stays harmless and its <cwdb-action> elements still work:
 *
 * - The HTML is parsed here, in an inert DOMParser document: nothing in it runs or loads.
 *   Each <cwdb-action> is read and removed, and the element just before it (its trigger, as the
 *   docs describe) gets a data-cwdb-action attribute with the action's index.
 * - The result goes into an iframe sandboxed with allow-same-origin and without allow-scripts.
 *   No script in it runs: no script elements, no onclick attributes, no javascript: links, no
 *   forms or pop-ups. allow-same-origin only lets the console page reach into the frame, so
 *   attachWidgetActions can add the console's own listeners to the triggers. Those listeners
 *   run in the console page, with the endpoint and parameters read here, so the frame can only
 *   ever call a function that a cwdb-action of the widget's HTML names.
 */

export type WidgetActionKind = 'call' | 'html';
export type WidgetActionDisplay = 'popup' | 'widget';
export type WidgetActionEvent = 'click' | 'dblclick' | 'mouseenter';

export interface WidgetAction {
  action: WidgetActionKind;
  display: WidgetActionDisplay;
  event: WidgetActionEvent;
  /** '' when the action runs without asking. */
  confirmation: string;
  /** The function a call action names; '' for an html action. */
  endpoint: string;
  /** A call action's parameters as JSON text, or the HTML an html action shows. */
  content: string;
}

export interface PreparedWidgetHtml {
  /** A whole document for the frame's srcdoc. */
  document: string;
  actions: WidgetAction[];
}

export type WidgetFormValues = Record<string, string>;

const ACTION_TAG = 'cwdb-action';
const TRIGGER_ATTRIBUTE = 'data-cwdb-action';
const NO_DEFAULT_STYLES_CLASS = 'cwdb-no-default-styles';
const NATIVE_CONTROLS = 'a[href], button, input, select, textarea, summary';
const ACTIVATION_KEYS = new Set(['Enter', ' ']);
const NON_VALUE_INPUT_TYPES = new Set(['button', 'submit', 'reset', 'image', 'file']);

/** The dashboard's look for links, tables, headings, form fields and .btn buttons. */
const DEFAULT_STYLES = [
  'body{margin:0;font-family:"Open Sans","Helvetica Neue",Roboto,Arial,sans-serif;',
  'font-size:14px;line-height:20px;color:#000716}',
  'table{border-collapse:collapse}',
  'th,td{border-bottom:1px solid #e9ebed;padding:4px 8px;text-align:left}',
  'a{color:#006ce0}h1{font-size:20px;line-height:24px}h2{font-size:18px;line-height:22px}',
  'h3{font-size:16px;line-height:20px}h1,h2,h3{margin:4px 0 8px}',
  'pre{background:#f6f6f9;padding:8px;overflow:auto}',
  'input,select,textarea{font:inherit;border:1px solid #8c8c94;border-radius:8px;padding:4px 8px}',
  '.btn{display:inline-block;padding:4px 20px;border:2px solid #006ce0;border-radius:20px;',
  'color:#006ce0;background:#fff;font-weight:700;text-decoration:none;cursor:pointer}',
  '.btn-primary{background:#ff9900;border-color:#ff9900;color:#000716}',
].join('');
/** Triggers look clickable even with the default styles turned off. */
const TRIGGER_STYLES = `[${TRIGGER_ATTRIBUTE}]{cursor:pointer}`;

function oneOf<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  const normalized = (value ?? '').trim().toLowerCase();
  return allowed.find((item) => item === normalized) ?? fallback;
}

function readAction(element: Element): WidgetAction {
  const action = oneOf(element.getAttribute('action'), ['call', 'html'], 'html');
  const event = oneOf(element.getAttribute('event'), ['click', 'dblclick', 'mouseenter'], 'click');
  return {
    action,
    display: oneOf(element.getAttribute('display'), ['popup', 'widget'], 'widget'),
    // The docs allow mouseenter only for html actions; a call action runs on click instead
    event: action === 'call' && event === 'mouseenter' ? 'click' : event,
    confirmation: element.getAttribute('confirmation')?.trim() ?? '',
    endpoint: action === 'call' ? (element.getAttribute('endpoint')?.trim() ?? '') : '',
    content: action === 'call' ? (element.textContent ?? '').trim() : element.innerHTML,
  };
}

/**
 * The sandbox already keeps these from running; removing them as well keeps the HTML safe if
 * the frame's sandbox ever changes. Trigger marks the HTML set itself are removed too.
 */
function removeScripts(doc: Document) {
  for (const script of doc.querySelectorAll('script')) script.remove();
  for (const element of doc.querySelectorAll('*')) {
    for (const { name } of [...element.attributes]) {
      if (name.toLowerCase().startsWith('on') || name === TRIGGER_ATTRIBUTE) {
        element.removeAttribute(name);
      }
    }
  }
}

function isNativeControl(element: Element): boolean {
  return element.matches(NATIVE_CONTROLS);
}

function markTrigger(trigger: Element, index: number, event: WidgetActionEvent) {
  const indexes = trigger.getAttribute(TRIGGER_ATTRIBUTE);
  trigger.setAttribute(TRIGGER_ATTRIBUTE, indexes === null ? `${index}` : `${indexes} ${index}`);
  // Keyboard users reach and use click triggers as they would a button
  if (event !== 'mouseenter' && !isNativeControl(trigger)) {
    trigger.setAttribute('role', 'button');
    if (!trigger.hasAttribute('tabindex')) trigger.setAttribute('tabindex', '0');
  }
}

function addStyles(doc: Document, css: string) {
  const style = doc.createElement('style');
  style.textContent = css;
  // First in the head, so the widget's own styles win
  doc.head.prepend(style);
}

/** Reads a custom widget's HTML for its frame; see the comment at the top of this file. */
export function prepareWidgetHtml(html: string): PreparedWidgetHtml {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  removeScripts(doc);
  const actions: WidgetAction[] = [];
  for (const element of [...doc.getElementsByTagName(ACTION_TAG)]) {
    // An action inside another action's HTML belongs to that HTML, shown when it runs
    if (!element.isConnected) continue;
    const trigger = element.previousElementSibling;
    if (trigger !== null) {
      const action = readAction(element);
      markTrigger(trigger, actions.length, action.event);
      actions.push(action);
    }
    element.remove();
  }
  addStyles(doc, TRIGGER_STYLES);
  if (doc.querySelector(`.${NO_DEFAULT_STYLES_CLASS}`) === null) addStyles(doc, DEFAULT_STYLES);
  return { document: `<!DOCTYPE html>${doc.documentElement.outerHTML}`, actions };
}

/** The named form fields in the widget, which the console sends as widgetContext.forms.all. */
export function readFormValues(doc: Document): WidgetFormValues {
  const values: WidgetFormValues = {};
  for (const field of doc.querySelectorAll('input[name], select[name], textarea[name]')) {
    // The frame's elements come from its own window, so instanceof checks would fail
    const control = field as HTMLInputElement;
    const name = control.getAttribute('name') ?? '';
    const type = field.tagName === 'INPUT' ? control.type : '';
    const isUnchecked = (type === 'checkbox' || type === 'radio') && !control.checked;
    if (name === '' || isUnchecked || NON_VALUE_INPUT_TYPES.has(type)) continue;
    values[name] = control.value;
  }
  return values;
}

/**
 * Adds the console's listeners to the triggers in the frame's document. Whatever the document,
 * an action can only be one of `actions`, read from the widget's HTML.
 */
export function attachWidgetActions(
  doc: Document,
  actions: readonly WidgetAction[],
  onAction: (action: WidgetAction, forms: WidgetFormValues) => void,
): void {
  for (const trigger of doc.querySelectorAll(`[${TRIGGER_ATTRIBUTE}]`)) {
    const indexes = (trigger.getAttribute(TRIGGER_ATTRIBUTE) ?? '').split(' ');
    for (const action of indexes.map((index) => actions[Number(index)])) {
      if (action === undefined) continue;
      const run = (event: Event) => {
        event.preventDefault();
        onAction(action, readFormValues(doc));
      };
      trigger.addEventListener(action.event, run);
      if (action.event !== 'mouseenter' && !isNativeControl(trigger)) {
        trigger.addEventListener('keydown', (event) => {
          if (ACTIVATION_KEYS.has((event as KeyboardEvent).key)) run(event);
        });
      }
    }
  }
}

/** A call action's JSON parameters: none is an empty object, anything but an object is null. */
export function parseActionParams(content: string): JsonObject | null {
  if (content === '') return {};
  try {
    const parsed: unknown = JSON.parse(content);
    return isObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
