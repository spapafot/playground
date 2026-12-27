import SpaceBetween from '@cloudscape-design/components/space-between';
import Wizard, { type WizardProps } from '@cloudscape-design/components/wizard';
import { type ReactNode, useState } from 'react';

import { DoubleClickGuard } from '../../../../../components/DoubleClickGuard';
import type { TieredPolicy } from '../../safeguards-types';
import {
  GUARDRAIL_STEP,
  GUARDRAIL_STEP_TITLES,
  isStepValid,
  validateDetails,
  validateGrounding,
  validateReasoning,
  validateSensitiveInformation,
  validateTier,
  validateWords,
  type GuardrailFormValues,
} from '../guardrail-form';
import { AutomatedReasoningStep } from './AutomatedReasoningStep';
import { ContentFiltersStep } from './ContentFiltersStep';
import { ContextualGroundingStep } from './ContextualGroundingStep';
import { DeniedTopicsStep } from './DeniedTopicsStep';
import { GuardrailDetailsStep } from './GuardrailDetailsStep';
import { GuardrailReviewStep } from './GuardrailReviewStep';
import { SensitiveInformationStep } from './SensitiveInformationStep';
import { WordFiltersStep } from './WordFiltersStep';

const I18N_STRINGS: WizardProps.I18nStrings = {
  stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
  collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
  skipToButtonLabel: (step) => `Skip to ${step.title}`,
  navigationAriaLabel: 'Steps',
  cancelButton: 'Cancel',
  previousButton: 'Previous',
  nextButton: 'Next',
  optional: 'optional',
};

export type GuardrailWizardMode = 'create' | 'edit';

interface GuardrailWizardProps {
  mode: GuardrailWizardMode;
  initialValues: GuardrailFormValues;
  initialStepIndex?: number;
  isSubmitting: boolean;
  /** Why the last save failed, above the buttons of the last step. */
  errorText?: string;
  /** Shown at the end of the last step, such as a change made elsewhere. */
  renderNotice?: (values: GuardrailFormValues) => ReactNode;
  /** Called with values that passed every step's validation. */
  onSubmit: (values: GuardrailFormValues) => void;
  onCancel: () => void;
}

function stepTitles(mode: GuardrailWizardMode): string[] {
  const titles = [...GUARDRAIL_STEP_TITLES];
  if (mode === 'edit') titles[GUARDRAIL_STEP.review] = 'Review and save';
  return titles;
}

/**
 * The "Create guardrail" wizard (34-create-guardrail.html; steps after the first are built
 * without a capture). Editing reuses it on the working draft.
 */
export function GuardrailWizard({
  mode,
  initialValues,
  initialStepIndex = GUARDRAIL_STEP.details,
  isSubmitting,
  errorText,
  renderNotice,
  onSubmit,
  onCancel,
}: GuardrailWizardProps) {
  const [values, setValues] = useState(initialValues);
  const [activeStepIndex, setActiveStepIndex] = useState(initialStepIndex);
  // A step's errors show once the user has tried to leave it
  const [checkedSteps, setCheckedSteps] = useState<ReadonlySet<number>>(new Set());
  const titles = stepTitles(mode);
  const showTags = mode === 'create';
  const openedValues = mode === 'edit' ? initialValues : undefined;

  function change(update: Partial<GuardrailFormValues>): void {
    setValues((current) => ({ ...current, ...update }));
  }

  function check(step: number): void {
    setCheckedSteps((current) => new Set([...current, step]));
  }

  /** The first step before `end` whose fields are not valid, or null. */
  function firstInvalidStep(end: number): number | null {
    for (let step = 0; step < end; step += 1) {
      if (!isStepValid(step, values, openedValues)) return step;
    }
    return null;
  }

  function navigate({ requestedStepIndex }: WizardProps.NavigateDetail): void {
    if (requestedStepIndex > activeStepIndex) {
      const invalid = firstInvalidStep(requestedStepIndex);
      if (invalid !== null) {
        check(invalid);
        setActiveStepIndex(invalid);
        return;
      }
    }
    setActiveStepIndex(requestedStepIndex);
  }

  function submit(): void {
    const invalid = firstInvalidStep(GUARDRAIL_STEP.review);
    if (invalid !== null) {
      check(invalid);
      setActiveStepIndex(invalid);
      return;
    }
    onSubmit(values);
  }

  const isChecked = (step: number) => checkedSteps.has(step);
  const tierError = (step: number, policy: TieredPolicy) =>
    isChecked(step) ? validateTier(policy, values, openedValues) : undefined;
  const steps: WizardProps.Step[] = [
    {
      title: titles[GUARDRAIL_STEP.details] ?? '',
      content: (
        <GuardrailDetailsStep
          values={values}
          errors={
            isChecked(GUARDRAIL_STEP.details) ? validateDetails(values, openedValues) : { tags: [] }
          }
          showTags={showTags}
          onChange={change}
        />
      ),
    },
    {
      title: titles[GUARDRAIL_STEP.contentFilters] ?? '',
      isOptional: true,
      content: (
        <ContentFiltersStep
          values={values}
          tierError={tierError(GUARDRAIL_STEP.contentFilters, 'contentFilters')}
          onChange={change}
        />
      ),
    },
    {
      title: titles[GUARDRAIL_STEP.deniedTopics] ?? '',
      isOptional: true,
      content: (
        <DeniedTopicsStep
          values={values}
          tierError={tierError(GUARDRAIL_STEP.deniedTopics, 'deniedTopics')}
          onChange={change}
        />
      ),
    },
    {
      title: titles[GUARDRAIL_STEP.wordFilters] ?? '',
      isOptional: true,
      content: (
        <WordFiltersStep
          values={values}
          wordErrors={
            isChecked(GUARDRAIL_STEP.wordFilters) ? validateWords(values, openedValues) : []
          }
          onChange={change}
        />
      ),
    },
    {
      title: titles[GUARDRAIL_STEP.sensitiveInformation] ?? '',
      isOptional: true,
      content: (
        <SensitiveInformationStep
          values={values}
          errors={
            isChecked(GUARDRAIL_STEP.sensitiveInformation)
              ? validateSensitiveInformation(values, openedValues)
              : { piiEntities: [], regexes: [] }
          }
          onChange={change}
        />
      ),
    },
    {
      title: titles[GUARDRAIL_STEP.contextualGrounding] ?? '',
      isOptional: true,
      content: (
        <ContextualGroundingStep
          values={values}
          errors={
            isChecked(GUARDRAIL_STEP.contextualGrounding)
              ? validateGrounding(values, openedValues)
              : {}
          }
          tierError={tierError(GUARDRAIL_STEP.contextualGrounding, 'contextualGrounding')}
          onChange={change}
        />
      ),
    },
    {
      title: titles[GUARDRAIL_STEP.automatedReasoning] ?? '',
      isOptional: true,
      content: (
        <AutomatedReasoningStep
          values={values}
          errors={
            isChecked(GUARDRAIL_STEP.automatedReasoning) ? validateReasoning(values) : { rows: [] }
          }
          onChange={change}
        />
      ),
    },
    {
      title: titles[GUARDRAIL_STEP.review] ?? '',
      errorText,
      content: (
        <SpaceBetween size="l">
          <GuardrailReviewStep values={values} showTags={showTags} onEdit={setActiveStepIndex} />
          {renderNotice?.(values)}
        </SpaceBetween>
      ),
    },
  ];

  return (
    <DoubleClickGuard active={activeStepIndex === GUARDRAIL_STEP.review}>
      <Wizard
        steps={steps}
        activeStepIndex={activeStepIndex}
        // The console's create wizard has no "Skip to" (34-create-guardrail.html); editing an
        // existing draft one section at a time does
        allowSkipTo={mode === 'edit'}
        i18nStrings={I18N_STRINGS}
        submitButtonText={mode === 'create' ? 'Create guardrail' : 'Save changes'}
        isLoadingNextStep={isSubmitting}
        onNavigate={({ detail }) => navigate(detail)}
        onCancel={onCancel}
        onSubmit={submit}
      />
    </DoubleClickGuard>
  );
}
