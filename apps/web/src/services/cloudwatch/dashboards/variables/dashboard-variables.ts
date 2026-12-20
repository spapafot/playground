import { isObject, stringOr, type JsonObject } from '../json-values';

/** Limits from the dashboard body format. */
export const MAX_VARIABLES = 25;
export const MAX_VARIABLE_ID_LENGTH = 32;
export const MAX_VARIABLE_LABEL_LENGTH = 30;
export const MAX_VARIABLE_VALUE_LENGTH = 255;
export const MAX_VARIABLE_VALUES = 500;
export const MAX_VARIABLE_SEARCH_LENGTH = 2048;
/** "defaultValue": "__FIRST" picks the first value a metric search finds. */
export const FIRST_VALUE = '__FIRST';
export const VARIABLE_ID_PATTERN = /^[0-9A-Za-z_-]+$/;

export type VariableType = 'property' | 'pattern';
export type VariableInputType = 'input' | 'select' | 'radio';

export interface VariableOption {
  value: string;
  label: string | null;
}

/** One entry of the body's "variables" array, read defensively. */
export interface DashboardVariable {
  /** Position in the body's variables array: the key for editing and deleting. */
  index: number;
  id: string;
  type: VariableType;
  /** A dimension name (FunctionName) or a widget property (region), for property variables. */
  property: string;
  /** A regular expression, for pattern variables. */
  pattern: string;
  inputType: VariableInputType;
  /** The label the dashboard shows: the variable's own, the property or "{{pattern_<n>}}". */
  label: string;
  ownLabel: string | null;
  defaultValue: string | null;
  visible: boolean;
  /** The values a select menu or radio buttons offer, when they don't come from a search. */
  values: VariableOption[];
  search: string | null;
  /** The dimension of the search results that holds the values. */
  populateFrom: string | null;
}

function primitiveText(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return null;
}

function readOptions(raw: unknown): VariableOption[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isObject).flatMap((option) => {
    const value = primitiveText(option.value);
    return value === null ? [] : [{ value, label: stringOr(option.label, null) }];
  });
}

function readInputType(value: unknown): VariableInputType {
  return value === 'select' || value === 'radio' ? value : 'input';
}

export function readVariables(otherFields: JsonObject): DashboardVariable[] {
  const raw = Array.isArray(otherFields.variables) ? otherFields.variables : [];
  let patternCount = 0;
  return raw.flatMap((entry: unknown, index): DashboardVariable[] => {
    if (!isObject(entry)) return [];
    const type: VariableType = entry.type === 'pattern' ? 'pattern' : 'property';
    const property = stringOr(entry.property, '');
    const pattern = stringOr(entry.pattern, '');
    if (type === 'pattern') patternCount += 1;
    const ownLabel = stringOr(entry.label, null);
    const fallbackLabel = type === 'property' ? property : `{{pattern_${patternCount}}}`;
    return [
      {
        index,
        id: stringOr(entry.id, `variable_${index + 1}`),
        type,
        property,
        pattern,
        inputType: readInputType(entry.inputType),
        label: ownLabel ?? fallbackLabel,
        ownLabel,
        defaultValue: primitiveText(entry.defaultValue),
        visible: entry.visible !== false,
        values: readOptions(entry.values),
        search: stringOr(entry.search, null),
        populateFrom: stringOr(entry.populateFrom, null),
      },
    ];
  });
}

export function rawVariables(otherFields: JsonObject): unknown[] {
  return Array.isArray(otherFields.variables) ? otherFields.variables : [];
}

/**
 * The value a variable has now: the one in the page address, else its default. A select menu or
 * radio buttons fall back to their first value when the default is "__FIRST", missing or not
 * among the values. Null leaves the widgets as they are.
 */
export function resolveVariableValue(
  variable: DashboardVariable,
  options: readonly VariableOption[],
  addressValue: string | null,
): string | null {
  if (addressValue !== null) return addressValue;
  if (variable.inputType === 'input') return variable.defaultValue;
  const isOption = options.some((option) => option.value === variable.defaultValue);
  if (variable.defaultValue !== null && variable.defaultValue !== FIRST_VALUE && isOption) {
    return variable.defaultValue;
  }
  return options[0]?.value ?? null;
}

function patternRegExp(pattern: string): RegExp | null {
  if (pattern === '') return null;
  try {
    return new RegExp(pattern, 'g');
  } catch {
    return null;
  }
}

export function isValidPattern(pattern: string): boolean {
  return patternRegExp(pattern) !== null;
}

/** Keeps a number a number when the new value reads as one ("period": 300). */
function replacementFor(previous: unknown, value: string): unknown {
  if (typeof previous === 'number' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return value;
}

const SAME_AS_ABOVE = '.';

/** Metric rows name dimensions in pairs after the namespace and metric name; "." repeats. */
function replaceDimensionValues(rows: unknown[], property: string, value: string): unknown[] {
  let previous: unknown[] = [];
  return rows.map((row) => {
    if (!Array.isArray(row)) return row;
    const resolved = row.map((item: unknown, index) =>
      item === SAME_AS_ABOVE ? previous[index] : item,
    );
    previous = resolved;
    const replaced = [...row];
    for (let index = 2; index + 1 < row.length; index += 2) {
      if (resolved[index] === property && typeof resolved[index + 1] === 'string') {
        replaced[index + 1] = value;
      }
    }
    return replaced;
  });
}

/** Every JSON property with this name, at any depth, and explorer labels with this key. */
function replaceProperty(node: unknown, property: string, value: string): unknown {
  if (Array.isArray(node)) return node.map((item) => replaceProperty(item, property, value));
  if (!isObject(node)) return node;
  const result: JsonObject = {};
  for (const [key, child] of Object.entries(node)) {
    if (key === property && (child === null || typeof child !== 'object')) {
      result[key] = replacementFor(child, value);
    } else if (key === 'metrics' && Array.isArray(child)) {
      result[key] = replaceProperty(
        replaceDimensionValues(child, property, value),
        property,
        value,
      );
    } else {
      result[key] = replaceProperty(child, property, value);
    }
  }
  if (result.key === property && typeof result.value === 'string') result.value = value;
  return result;
}

function replacePattern(node: unknown, pattern: RegExp, value: string): unknown {
  if (typeof node === 'string') return node.replace(pattern, () => value);
  if (Array.isArray(node)) return node.map((item) => replacePattern(item, pattern, value));
  if (!isObject(node)) return node;
  return Object.fromEntries(
    Object.entries(node).map(([key, child]) => [key, replacePattern(child, pattern, value)]),
  );
}

function applyVariable(rawWidget: unknown, variable: DashboardVariable, value: string): unknown {
  if (variable.type === 'pattern') {
    const pattern = patternRegExp(variable.pattern);
    return pattern ? replacePattern(rawWidget, pattern, value) : rawWidget;
  }
  if (variable.property === '' || !isObject(rawWidget)) return rawWidget;
  return {
    ...rawWidget,
    properties: replaceProperty(rawWidget.properties, variable.property, value),
  };
}

/**
 * The widgets as the dashboard shows them with the variables' values. Saving keeps the stored
 * widgets, so the values never end up in the body.
 */
export function applyVariables(
  rawWidgets: readonly unknown[],
  variables: readonly DashboardVariable[],
  values: ReadonlyMap<string, string | null>,
): unknown[] {
  return rawWidgets.map((rawWidget) =>
    variables.reduce((widget, variable) => {
      const value = values.get(variable.id);
      return value === null || value === undefined
        ? widget
        : applyVariable(widget, variable, value);
    }, rawWidget),
  );
}

/** A value no widget holds, to see which widgets a variable would change. */
const PROBE_VALUE = '\u0000playground-variable-probe';

export function countAffectedWidgets(
  rawWidgets: readonly unknown[],
  variable: DashboardVariable,
): number {
  return rawWidgets.filter(
    (rawWidget) =>
      JSON.stringify(applyVariable(rawWidget, variable, PROBE_VALUE)) !== JSON.stringify(rawWidget),
  ).length;
}

/** The dimension names the dashboard's metric widgets use, for the property suggestions. */
export function dimensionNamesInWidgets(rawWidgets: readonly unknown[]): string[] {
  const names = new Set<string>();
  for (const rawWidget of rawWidgets) {
    const properties =
      isObject(rawWidget) && isObject(rawWidget.properties) ? rawWidget.properties : {};
    const rows = Array.isArray(properties.metrics) ? properties.metrics : [];
    for (const row of rows) {
      if (!Array.isArray(row)) continue;
      for (let index = 2; index + 1 < row.length; index += 2) {
        const name: unknown = row[index];
        if (typeof name === 'string' && name !== SAME_AS_ABOVE) names.add(name);
      }
    }
  }
  return [...names].sort((first, second) => first.localeCompare(second));
}

export function withVariables(otherFields: JsonObject, variables: unknown[]): JsonObject {
  if (variables.length > 0) return { ...otherFields, variables };
  const rest = { ...otherFields };
  delete rest.variables;
  return rest;
}

/** The page address holds each value as "var-<id>". */
export function variableAddressKey(id: string): string {
  return `var-${id}`;
}
