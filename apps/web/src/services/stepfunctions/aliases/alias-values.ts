import { descriptionError } from '../description-limit';
import type { Alias, AliasRoute } from '../stepfunctions-types';

const FULL_WEIGHT = 100;
const ALIAS_PATTERN = /^(?=.*[A-Za-z_.-])[\w.-]{1,80}$/;
const WEIGHT_PATTERN = /^\d{1,3}$/;

export const ALIAS_NAME_RULE =
  'Must be 1-80 characters. Can use alphanumeric characters, dashes, underscores and dots, and not only numbers.';

export interface AliasValues {
  name: string;
  description: string;
  version: string | null;
  isSplit: boolean;
  secondVersion: string | null;
  /** The share of `version` in percent, as typed. The second version gets the rest. */
  weight: string;
}

export const BLANK_ALIAS: AliasValues = {
  name: '',
  description: '',
  version: null,
  isSplit: false,
  secondVersion: null,
  weight: '50',
};

export function valuesOfAlias({ name, description, routes }: Alias): AliasValues {
  const [first, second] = routes;
  return {
    name,
    description,
    version: first?.version ?? null,
    isSplit: second !== undefined,
    secondVersion: second?.version ?? null,
    weight: second === undefined ? BLANK_ALIAS.weight : String(first?.weight ?? ''),
  };
}

export function secondWeight(weight: string): number | null {
  const share = Number(weight);
  return WEIGHT_PATTERN.test(weight) && share <= FULL_WEIGHT ? FULL_WEIGHT - share : null;
}

export interface AliasErrors {
  name?: string;
  description?: string;
  version?: string;
  secondVersion?: string;
  weight?: string;
}

export function aliasErrors(values: AliasValues): AliasErrors {
  const { name, version, isSplit, secondVersion, weight } = values;
  const errors: AliasErrors = {
    name: ALIAS_PATTERN.test(name) ? undefined : ALIAS_NAME_RULE,
    description: descriptionError(values.description),
    version: version === null ? 'Choose a version.' : undefined,
  };
  if (!isSplit) return errors;
  if (secondVersion === null) errors.secondVersion = 'Choose a version.';
  else if (secondVersion === version) errors.secondVersion = 'Choose two different versions.';
  if (secondWeight(weight) === null) errors.weight = 'Enter a whole number from 0 to 100.';
  return errors;
}

/** Call it only for values without errors. */
export function toRoutes({ version, isSplit, secondVersion, weight }: AliasValues): AliasRoute[] {
  if (!isSplit) return [{ version: version ?? '', weight: FULL_WEIGHT }];
  return [
    { version: version ?? '', weight: Number(weight) },
    { version: secondVersion ?? '', weight: secondWeight(weight) ?? 0 },
  ];
}
