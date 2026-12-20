import { getJsonErrorText } from '../../../utils/json';
import type { ContextKeyType, SimulationInput, SimulationSource } from './policy-simulator-api';

export type SourceType = SimulationSource['type'];

export interface ContextEntryValues {
  key: string;
  type: ContextKeyType;
  /** Several values separated by commas, for the list types. */
  values: string;
}

export interface SimulatorValues {
  sourceType: SourceType;
  identityArn: string;
  policyDocument: string;
  permissionsBoundary: string;
  actions: string;
  resources: string;
  contextEntries: ContextEntryValues[];
}

export type SimulatorErrors = Partial<
  Record<'identityArn' | 'policyDocument' | 'permissionsBoundary' | 'actions', string>
> & { contextEntries?: Record<number, { key?: string; values?: string }> };

const ACTION_PATTERN = /^[a-zA-Z0-9-]+:[a-zA-Z0-9*?]+$/;

export const EMPTY_POLICY = `{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [],
      "Resource": "*"
    }
  ]
}`;

export function initialSimulatorValues(identityArn: string | null): SimulatorValues {
  return {
    sourceType: 'principal',
    identityArn: identityArn ?? '',
    policyDocument: EMPTY_POLICY,
    permissionsBoundary: '',
    actions: '',
    resources: '',
    contextEntries: [],
  };
}

/** One entry per line or comma, without blanks or repeats. */
export function splitEntries(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[\n,]/)
        .map((entry) => entry.trim())
        .filter(Boolean),
    ),
  ];
}

export function toSimulationSource(values: SimulatorValues): SimulationSource {
  if (values.sourceType === 'principal') return { type: 'principal', arn: values.identityArn };
  const permissionsBoundary = values.permissionsBoundary.trim();
  return {
    type: 'custom',
    policies: [values.policyDocument],
    ...(permissionsBoundary ? { permissionsBoundary } : {}),
  };
}

export function validateSource(values: SimulatorValues): SimulatorErrors {
  if (values.sourceType === 'principal') {
    return values.identityArn ? {} : { identityArn: 'Choose a user, user group, or role.' };
  }
  const errors: SimulatorErrors = {};
  const policyError = getJsonErrorText(values.policyDocument);
  if (policyError) errors.policyDocument = policyError;
  if (values.permissionsBoundary.trim()) {
    const boundaryError = getJsonErrorText(values.permissionsBoundary);
    if (boundaryError) errors.permissionsBoundary = boundaryError;
  }
  return errors;
}

export function validateSimulator(values: SimulatorValues): SimulatorErrors {
  const errors = validateSource(values);
  const actions = splitEntries(values.actions);
  const invalidAction = actions.find((action) => !ACTION_PATTERN.test(action));
  if (actions.length === 0) {
    errors.actions = 'Enter at least one action.';
  } else if (invalidAction) {
    errors.actions = `"${invalidAction}" is not an action. Use the form service:action, for example s3:GetObject.`;
  }
  const entryErrors: NonNullable<SimulatorErrors['contextEntries']> = {};
  values.contextEntries.forEach((entry, index) => {
    const entryError: { key?: string; values?: string } = {};
    if (!entry.key.trim()) entryError.key = 'Enter a context key.';
    if (splitEntries(entry.values).length === 0) entryError.values = 'Enter a value.';
    if (entryError.key || entryError.values) entryErrors[index] = entryError;
  });
  if (Object.keys(entryErrors).length > 0) errors.contextEntries = entryErrors;
  return errors;
}

export function hasErrors(errors: SimulatorErrors): boolean {
  return Object.keys(errors).length > 0;
}

export function buildSimulationInput(values: SimulatorValues): SimulationInput {
  return {
    source: toSimulationSource(values),
    actions: splitEntries(values.actions),
    resources: splitEntries(values.resources),
    contextEntries: values.contextEntries.map((entry) => ({
      key: entry.key.trim(),
      type: entry.type,
      // A single-value type keeps commas as part of its one value
      values: entry.type.endsWith('List') ? splitEntries(entry.values) : [entry.values.trim()],
    })),
  };
}

/** Adds an empty string entry for each key the policies use that has no entry yet. */
export function addContextKeys(
  entries: ContextEntryValues[],
  keys: string[],
): ContextEntryValues[] {
  const present = new Set(entries.map((entry) => entry.key.trim()));
  const added = keys
    .filter((key) => !present.has(key))
    .map((key): ContextEntryValues => ({ key, type: 'string', values: '' }));
  return [...entries, ...added];
}
