import type { NameChoice } from '../cloudfront-types';
import { isHeaderName } from '../header-names';
import { linesOf, typedNames } from '../typed-text';

export interface NameChoiceOption {
  value: string;
  label: string;
  takesNames?: boolean;
}

export interface NameChoiceValues {
  behavior: string;
  /** One in each line. */
  names: string;
}

/** Headers, query strings or cookies: how its fields are called. */
export interface NameChoicePart {
  label: string;
  /** In running text, for example "query strings". */
  noun: string;
  /** One of them, for example "query string". */
  singular: string;
  placeholder: string;
}

export const HEADERS_PART: NameChoicePart = {
  label: 'Headers',
  noun: 'headers',
  singular: 'header',
  placeholder: 'Accept-Language',
};
export const QUERY_STRINGS_PART: NameChoicePart = {
  label: 'Query strings',
  noun: 'query strings',
  singular: 'query string',
  placeholder: 'page',
};
export const COOKIES_PART: NameChoicePart = {
  label: 'Cookies',
  noun: 'cookies',
  singular: 'cookie',
  placeholder: 'theme',
};

const MAX_NAMES = 10;

export function toNameChoiceValues({ behavior, names }: NameChoice): NameChoiceValues {
  return { behavior, names: names.join('\n') };
}

function optionOf(options: readonly NameChoiceOption[], behavior: string) {
  return options.find((option) => option.value === behavior);
}

/** Names that the chosen setting doesn't show don't go to CloudFront. */
export function fromNameChoiceValues(
  { behavior, names }: NameChoiceValues,
  options: readonly NameChoiceOption[],
  stored: NameChoice | undefined,
): NameChoice {
  const takesNames = optionOf(options, behavior)?.takesNames;
  return { behavior, names: takesNames ? typedNames(names, stored?.names) : [] };
}

export function describeNameChoice(
  { behavior, names }: NameChoiceValues,
  options: readonly NameChoiceOption[],
): string {
  const option = optionOf(options, behavior);
  const label = option?.label ?? behavior;
  return option?.takesNames ? `${label}: ${linesOf(names).join(', ') || 'none'}` : label;
}

/** What is wrong with a list of names, which has one in each line. */
export function namesError(text: string, { singular }: NameChoicePart): string | undefined {
  const names = linesOf(text);
  if (names.length === 0) return `Enter at least one ${singular}.`;
  const isHeader = singular === HEADERS_PART.singular;
  const compared = isHeader ? names.map((name) => name.toLowerCase()) : names;
  if (new Set(compared).size < compared.length) return `Enter each ${singular} only once.`;
  if (isHeader && !names.every(isHeaderName)) {
    return 'Enter only names, such as Accept-Language, without values or blanks.';
  }
  return names.some((name) => /^\*+$/.test(name))
    ? 'An asterisk alone is no name. Choose the setting for all of them.'
    : undefined;
}

export function nameChoiceError(
  values: NameChoiceValues,
  options: readonly NameChoiceOption[],
  part: NameChoicePart,
): string | undefined {
  if (!optionOf(options, values.behavior)?.takesNames) return undefined;
  return linesOf(values.names).length > MAX_NAMES
    ? `Enter up to ${MAX_NAMES} ${part.noun}.`
    : namesError(values.names, part);
}
