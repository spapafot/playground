import type {
  ParameterInput,
  StackParameter,
  TemplateParameter,
  TemplateSummary,
} from '../cloudformation-types';

export interface ParameterDraft {
  value: string;
  /** Keep the value that the stack has, which a NoEcho parameter doesn't show. */
  usesPrevious: boolean;
}

/** What the user changed, by the key of the parameter. */
export type ParameterEdits = Readonly<Record<string, ParameterDraft>>;

export interface ParameterField {
  parameter: TemplateParameter;
  /** Null for a new stack, and for a parameter that only the new template has. */
  previous: StackParameter | null;
  /** The value is a secret, so it is typed unseen and never shown. */
  isMasked: boolean;
  draft: ParameterDraft;
}

export const MASKED_VALUE = '****';
const MAX_VALUE_LENGTH = 4096;
const TEXT_TYPES: readonly string[] = ['String', 'CommaDelimitedList'];
const LIST_TYPE =
  /^(CommaDelimitedList|List<.+>|AWS::SSM::Parameter::Value<(CommaDelimitedList|List<.+>)>)$/;

export function isListType(type: string): boolean {
  return LIST_TYPE.test(type);
}

function initialDraft(
  parameter: TemplateParameter,
  previous: StackParameter | null,
  isMasked: boolean,
): ParameterDraft {
  if (previous && isMasked) return { value: '', usesPrevious: true };
  return { value: previous?.value ?? parameter.defaultValue ?? '', usesPrevious: false };
}

/** The parameters of a template with their values, by key as in the console. */
export function parameterFields(
  summary: TemplateSummary,
  previousParameters: readonly StackParameter[],
  edits: ParameterEdits,
): ParameterField[] {
  return [...summary.parameters]
    .sort((first, second) => first.key.localeCompare(second.key))
    .map((parameter) => {
      const previous = previousParameters.find(({ key }) => key === parameter.key) ?? null;
      const isMasked = parameter.noEcho || previous?.value === MASKED_VALUE;
      return {
        parameter,
        previous,
        isMasked,
        draft: edits[parameter.key] ?? initialDraft(parameter, previous, isMasked),
      };
    });
}

/** The default of a NoEcho parameter is a secret too: the page knows only that there is one. */
export function usesHiddenDefault({ parameter, isMasked, previous, draft }: ParameterField) {
  return isMasked && previous === null && parameter.hasDefault && draft.value === '';
}

export function keepsPreviousValue({ previous, draft }: ParameterField): boolean {
  return previous !== null && (draft.usesPrevious || draft.value === previous.value);
}

export function validateParameter(field: ParameterField): string | null {
  const { parameter, isMasked, draft } = field;
  if (keepsPreviousValue(field) || usesHiddenDefault(field)) return null;
  const { value } = draft;
  if (value === '') {
    if (parameter.allowedValues.length > 0) return 'Choose a value.';
    // CloudFormation takes an empty text, unless the template has a rule against it
    return isMasked || !TEXT_TYPES.includes(parameter.type) ? 'Enter a value.' : null;
  }
  if (value.length > MAX_VALUE_LENGTH) {
    return `A value can have up to ${MAX_VALUE_LENGTH} characters.`;
  }
  if (parameter.type === 'Number' && !Number.isFinite(Number(value))) return 'Enter a number.';
  return null;
}

/** Without a value, CloudFormation keeps the one of the stack: the API sends UsePreviousValue. */
export function toParameterInputs(fields: readonly ParameterField[]): ParameterInput[] {
  return fields.flatMap((field) => {
    const { key } = field.parameter;
    if (keepsPreviousValue(field)) return [{ key }];
    // A parameter that is left out gets its default
    return usesHiddenDefault(field) ? [] : [{ key, value: field.draft.value }];
  });
}
