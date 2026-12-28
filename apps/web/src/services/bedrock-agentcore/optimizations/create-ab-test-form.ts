import {
  type AbTestFormErrors,
  type AbTestFormValues,
  type EvaluationValues,
  newAbTestValues,
  percentageError,
  validateAbTestForm,
  withCandidateType,
  withSharedEvaluation,
} from './ab-test-form';

/** The console compares two bundles or two targets, never one with the other. */
export type AbTestKind = 'BUNDLE' | 'TARGET';

export interface CreateAbTestForm extends AbTestFormValues {
  kind: AbTestKind;
  controlPercentage: string;
}

type TrafficField = 'controlPercentage' | 'treatmentPercentage';

const ALL_TRAFFIC = 100;
const NAME_SUFFIX_LENGTH = 12;

export const STEP_INDEX = { details: 0, variants: 1, review: 2 } as const;
export const STEP_TITLES = [
  'Define A/B test details',
  'Define control and variant',
  'Review and create',
] as const;

const STEP_FIELDS: Record<number, readonly (keyof AbTestFormValues)[]> = {
  [STEP_INDEX.details]: ['name', 'description', 'role'],
  [STEP_INDEX.variants]: [
    'gatewayId',
    'control',
    'treatment',
    'treatmentPercentage',
    'targetPath',
    'evaluation',
  ],
};

/** For example "exp_285a04d22600", as the console suggests. */
function suggestAbTestName(): string {
  return `exp_${crypto.randomUUID().replaceAll('-', '').slice(0, NAME_SUFFIX_LENGTH)}`;
}

export function newCreateAbTestForm(defaultRoleName: string): CreateAbTestForm {
  const values = newAbTestValues(defaultRoleName);
  return {
    ...values,
    ...withKind('BUNDLE', values.evaluation),
    name: suggestAbTestName(),
    isStarted: true,
    controlPercentage: '80',
    treatmentPercentage: '20',
  };
}

/** Bundles share one evaluation configuration, targets have one each. */
export function withKind(
  kind: AbTestKind,
  evaluation: EvaluationValues,
): Pick<CreateAbTestForm, 'kind' | 'control' | 'treatment' | 'targetPath' | 'evaluation'> {
  const isShared = kind === 'BUNDLE';
  return {
    kind,
    control: withCandidateType(kind),
    treatment: withCandidateType(kind),
    targetPath: '',
    evaluation:
      evaluation.isShared === isShared ? evaluation : withSharedEvaluation(evaluation, isShared),
  };
}

/** The two weights add up to 100, so a valid one sets the other. */
export function withTraffic(field: TrafficField, text: string): Partial<CreateAbTestForm> {
  const otherField = field === 'controlPercentage' ? 'treatmentPercentage' : 'controlPercentage';
  const isValid = percentageError(text) === undefined;
  return {
    [field]: text,
    ...(isValid ? { [otherField]: String(ALL_TRAFFIC - Number(text)) } : {}),
  };
}

export interface CreateAbTestErrors extends AbTestFormErrors {
  controlPercentage?: string;
}

export function validateCreateAbTestForm(form: CreateAbTestForm): CreateAbTestErrors {
  return {
    ...validateAbTestForm(form),
    controlPercentage: percentageError(form.controlPercentage),
  };
}

export function isStepValid(form: CreateAbTestForm, stepIndex: number): boolean {
  const errors = validateCreateAbTestForm(form);
  const fields = STEP_FIELDS[stepIndex] ?? [];
  const isTrafficValid = stepIndex !== STEP_INDEX.variants || !errors.controlPercentage;
  return isTrafficValid && fields.every((field) => !errors[field]);
}
