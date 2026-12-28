import { changedFields } from '../../../utils/changed-fields';
import type { FieldTexts } from '../../../utils/edited-form';
import {
  describeServiceRole,
  type ServiceRoleChoice,
  serviceRoleError,
  type WithOptionalRole,
  type WithRole,
} from '../components/service-role';
import { errorsOfEdits, storedStates } from '../components/stored-values';
import { idOfArn } from './optimizations-format';
import type {
  AbTest,
  AbTestCandidate,
  AbTestEvaluation,
  AbTestSettings,
  BundleReference,
  CreateAbTestInput,
  UpdateAbTestInput,
} from './optimizations-types';

// The emulator's rules (docs/screens/agentcore-optimizations.md "Emulator behaviour")
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const WHOLE_NUMBER_PATTERN = /^[1-9][0-9]*$/;
const MAX_DESCRIPTION_LENGTH = 200;
const MAX_TARGET_PATH_LENGTH = 500;
const MAX_TREATMENT_PERCENTAGE = 99;
const DESCRIPTION_REMOVED = 'The service cannot remove a description. Enter another one.';

export const ROLE_NAME_PREFIX = 'AmazonBedrockAgentCoreAbTestBaseServiceRole';

/** The ARNs are empty until a configuration is chosen. */
export interface EvaluationValues {
  isShared: boolean;
  sharedArn: string;
  controlArn: string;
  treatmentArn: string;
}

export interface AbTestFormValues {
  name: string;
  description: string;
  gatewayId: string;
  control: AbTestCandidate;
  treatment: AbTestCandidate;
  treatmentPercentage: string;
  targetPath: string;
  evaluation: EvaluationValues;
  role: ServiceRoleChoice;
  isStarted: boolean;
}

export type AbTestFormErrors = Partial<Record<keyof AbTestFormValues, string | null>>;

const NO_CANDIDATE: AbTestCandidate = { type: 'TARGET', targetName: '' };
const EMPTY_CANDIDATES: Record<AbTestCandidate['type'], AbTestCandidate> = {
  TARGET: NO_CANDIDATE,
  BUNDLE: { type: 'BUNDLE', bundleArn: '', versionId: '' },
  TARGET_AND_BUNDLE: { type: 'TARGET_AND_BUNDLE', targetName: '', bundleArn: '', versionId: '' },
};

/** Another type starts empty, but the one that is `stored` comes back with what it holds. */
export function withCandidateType(
  type: AbTestCandidate['type'],
  stored?: AbTestCandidate,
): AbTestCandidate {
  return stored?.type === type ? stored : EMPTY_CANDIDATES[type];
}

export function newAbTestValues(defaultRoleName: string): AbTestFormValues {
  return {
    name: '',
    description: '',
    gatewayId: '',
    control: NO_CANDIDATE,
    treatment: NO_CANDIDATE,
    treatmentPercentage: '50',
    targetPath: '',
    evaluation: { isShared: true, sharedArn: '', controlArn: '', treatmentArn: '' },
    role: { mode: 'new', roleName: defaultRoleName },
    isStarted: false,
  };
}

/** The configuration that was chosen so far stays, for both variants or for the control. */
export function withSharedEvaluation(
  { sharedArn, controlArn }: EvaluationValues,
  isShared: boolean,
): EvaluationValues {
  return isShared
    ? { isShared, sharedArn: controlArn, controlArn: '', treatmentArn: '' }
    : { isShared, sharedArn: '', controlArn: sharedArn, treatmentArn: '' };
}

/** The targets of one gateway are not those of another. A bundle belongs to none. */
export function withGateway(
  { control, treatment }: AbTestFormValues,
  gatewayId: string,
): Partial<AbTestFormValues> {
  const keepBundle = (candidate: AbTestCandidate) =>
    candidate.type === 'BUNDLE' ? candidate : NO_CANDIDATE;
  return { gatewayId, control: keepBundle(control), treatment: keepBundle(treatment) };
}

function nameError(name: string): string | undefined {
  if (!name) return 'Enter a name.';
  return NAME_PATTERN.test(name)
    ? undefined
    : 'Start with a letter. Up to 48 letters, numbers and underscores (_).';
}

/** Whether the error of a candidate is about its target, and not about its bundle. */
export function isTargetMissing(candidate: AbTestCandidate): boolean {
  return candidate.type !== 'BUNDLE' && !candidate.targetName;
}

function candidateError(candidate: AbTestCandidate): string | undefined {
  if (isTargetMissing(candidate)) return 'Choose a target.';
  if (candidate.type === 'TARGET') return undefined;
  if (!candidate.bundleArn) return 'Choose a configuration bundle.';
  return candidate.versionId ? undefined : 'Choose a version.';
}

export function percentageError(text: string): string | undefined {
  const isValid =
    WHOLE_NUMBER_PATTERN.test(text.trim()) && Number(text) <= MAX_TREATMENT_PERCENTAGE;
  return isValid ? undefined : 'Enter a whole number from 1 to 99.';
}

function evaluationError(values: EvaluationValues): string | undefined {
  const { isShared, sharedArn, controlArn, treatmentArn } = values;
  const isComplete = isShared ? sharedArn : controlArn && treatmentArn;
  return isComplete ? undefined : 'Please select an evaluation configuration.';
}

export function validateAbTestForm(values: AbTestFormValues): AbTestFormErrors {
  return {
    name: nameError(values.name),
    description:
      values.description.length > MAX_DESCRIPTION_LENGTH ? 'Use up to 200 characters.' : undefined,
    gatewayId: values.gatewayId ? undefined : 'Choose a gateway.',
    control: candidateError(values.control),
    treatment: candidateError(values.treatment),
    treatmentPercentage: percentageError(values.treatmentPercentage),
    targetPath:
      values.targetPath.trim().length > MAX_TARGET_PATH_LENGTH
        ? 'Use up to 500 characters.'
        : undefined,
    evaluation: evaluationError(values.evaluation),
    role: serviceRoleError(values.role),
  };
}

export function hasAbTestErrors(errors: AbTestFormErrors): boolean {
  return Object.values(errors).some(Boolean);
}

function toEvaluation(values: EvaluationValues): AbTestEvaluation {
  const { isShared, sharedArn, controlArn, treatmentArn } = values;
  if (isShared) return { sharedArn: sharedArn || null, controlArn: null, treatmentArn: null };
  return { sharedArn: null, controlArn: controlArn || null, treatmentArn: treatmentArn || null };
}

function toSettings(values: AbTestFormValues): AbTestSettings {
  const { name, description, control, treatment, treatmentPercentage, targetPath } = values;
  return {
    name,
    description,
    variants: { control, treatment, treatmentPercentage: Number(treatmentPercentage) },
    targetPath: targetPath.trim() || null,
    evaluation: toEvaluation(values.evaluation),
  };
}

export function toCreateAbTestInput(values: AbTestFormValues): WithRole<CreateAbTestInput> {
  const { gatewayId, role, isStarted } = values;
  const { description, ...settings } = toSettings(values);
  return { ...settings, ...(description ? { description } : {}), gatewayId, role, isStarted };
}

export function abTestFormValues(test: AbTest): AbTestFormValues {
  const { variants, evaluation } = test;
  return {
    name: test.name,
    description: test.description ?? '',
    gatewayId: test.gatewayId,
    control: variants.control ?? NO_CANDIDATE,
    treatment: variants.treatment ?? NO_CANDIDATE,
    treatmentPercentage: String(variants.treatmentPercentage),
    targetPath: test.targetPath ?? '',
    evaluation: {
      isShared: evaluation.sharedArn !== null,
      sharedArn: evaluation.sharedArn ?? '',
      controlArn: evaluation.controlArn ?? '',
      treatmentArn: evaluation.treatmentArn ?? '',
    },
    role: { mode: 'existing', roleArn: test.roleArn },
    isStarted: test.executionStatus === 'RUNNING',
  };
}

/** What the user changed since the form was opened. Null when the user changed nothing. */
export function abTestChanges(
  opened: AbTest,
  values: AbTestFormValues,
): WithOptionalRole<UpdateAbTestInput> | null {
  const openedValues = abTestFormValues(opened);
  const { role } = changedFields(openedValues, values);
  const settings = changedFields(toSettings(openedValues), toSettings(values));
  const fields = Object.keys(settings) as (keyof AbTestSettings)[];
  if (!role && fields.length === 0) return null;
  return {
    ...settings,
    ...(role ? { role } : {}),
    loaded: {
      ...Object.fromEntries(fields.map((field) => [field, opened[field]])),
      ...(role ? { roleArn: opened.roleArn } : {}),
    },
  };
}

/** The service takes the variants as a whole, so a change of one needs all of them. */
const VARIANT_FIELDS = ['control', 'treatment', 'treatmentPercentage'] as const;

/** A value that was stored when the form was `firstOpened`, or is now (`opened`), blocks nothing. */
export function validateAbTestChanges(
  values: AbTestFormValues,
  firstOpened: AbTestFormValues,
  opened = firstOpened,
): AbTestFormErrors {
  const errors = validateAbTestForm(values);
  return errorsOfEdits(
    { ...errors, description: values.description ? errors.description : DESCRIPTION_REMOVED },
    values,
    storedStates(firstOpened, opened),
    { control: VARIANT_FIELDS, treatment: VARIANT_FIELDS, treatmentPercentage: VARIANT_FIELDS },
  );
}

export function describeBundle({ bundleArn, versionId }: BundleReference): string {
  return bundleArn ? `${idOfArn(bundleArn)}, version ${versionId}` : '';
}

export function describeCandidate(candidate: AbTestCandidate): string {
  switch (candidate.type) {
    case 'TARGET':
      return candidate.targetName;
    case 'BUNDLE':
      return describeBundle(candidate);
    case 'TARGET_AND_BUNDLE':
      return `${candidate.targetName} with ${describeBundle(candidate)}`;
  }
}

function describeEvaluation({ isShared, ...arns }: EvaluationValues): string {
  if (isShared) return idOfArn(arns.sharedArn);
  return `${idOfArn(arns.controlArn)} for the control, ${idOfArn(arns.treatmentArn)} for the variant`;
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeAbTest(values: AbTestFormValues): FieldTexts {
  return {
    Name: values.name,
    Description: values.description,
    Control: describeCandidate(values.control),
    Variant: describeCandidate(values.treatment),
    'Traffic for the variant': `${values.treatmentPercentage}%`,
    'Target path': values.targetPath,
    'Evaluation configuration': describeEvaluation(values.evaluation),
    'Service role': describeServiceRole(values.role),
  };
}
