import type { FieldTexts } from '../../../utils/edited-form';
import type { PolicyBase } from '../cloudfront-types';
import type { NameChoiceOption } from './name-choice';

const MAX_LENGTH = 128;
const NAME_PATTERN = /^[A-Za-z0-9_-]+$/;

export type PolicyErrors = Partial<Record<string, string>>;

/** A container of the form and of the page, with what its fields say. */
export interface PolicySection {
  title: string;
  texts: FieldTexts;
}

/** What makes the form and the page of one kind of policy. */
export interface PolicyForm<Settings extends PolicyBase, Values extends PolicyBase> {
  newValues: Values;
  toValues: (settings: Settings) => Values;
  toSettings: (values: Values, stored: Settings | undefined) => Settings;
  validate: (values: Values, opened: Values | undefined) => PolicyErrors;
  /** What stored settings do that their values don't show, in whole sentences. */
  problemsOf?: (values: Values) => string[];
  /** The settings after the name and the description. */
  sectionsOf: (values: Values) => PolicySection[];
  reapply?: (opened: Values, current: Values, reopened: Values) => Values;
}

export function describePolicy<Settings extends PolicyBase, Values extends PolicyBase>(
  form: PolicyForm<Settings, Values>,
  values: Values,
): FieldTexts {
  return Object.assign(
    { Name: values.name, Description: values.description },
    ...form.sectionsOf(values).map(({ texts }) => texts),
  ) as FieldTexts;
}

export function baseErrors({ name, description }: PolicyBase): PolicyErrors {
  const isValidName = name.length <= MAX_LENGTH && NAME_PATTERN.test(name.trim());
  return {
    ...(!isValidName && {
      name: `Enter a name with up to ${MAX_LENGTH} letters, digits, hyphens and underscores.`,
    }),
    ...(description.length > MAX_LENGTH && {
      description: `The description can have up to ${MAX_LENGTH} characters.`,
    }),
  };
}

export function withoutEmpty<Errors extends object>(errors: Errors): Errors {
  return Object.fromEntries(
    Object.entries(errors).filter(([, error]) => error !== undefined),
  ) as Errors;
}

export function yesNo(isOn: boolean): string {
  return isOn ? 'Yes' : 'No';
}

export const NONE_OPTION: NameChoiceOption = { value: 'none', label: 'None' };

/** What "asterisk in a name" warns about: AWS takes it for any text, the emulator does not. */
export function wildcardWarning(names: string, noun: string): string | undefined {
  return names.includes('*')
    ? `The emulator compares whole names, so a name with an asterisk matches no ${noun} here.`
    : undefined;
}
