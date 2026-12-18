import type { WizardProps } from '@cloudscape-design/components/wizard';
import { useState } from 'react';

export const WIZARD_I18N_STRINGS: WizardProps.I18nStrings = {
  stepNumberLabel: (stepNumber) => `Step ${stepNumber}`,
  collapsedStepsLabel: (stepNumber, stepsCount) => `Step ${stepNumber} of ${stepsCount}`,
  navigationAriaLabel: 'Steps',
  cancelButton: 'Cancel',
  previousButton: 'Previous',
  nextButton: 'Next',
  optional: 'optional',
};

export interface WizardSteps {
  activeStepIndex: number;
  setActiveStepIndex: (stepIndex: number) => void;
  /** A step shows its errors once the user has tried to leave it with "Next". */
  showsErrors: (stepIndex: number) => boolean;
  navigate: (requestedStepIndex: number) => void;
  /** Calls onValid, or opens the first step that does not validate. */
  submit: (onValid: () => void) => void;
}

/** Moves through a wizard whose steps can be left only once they are valid. */
export function useWizardSteps(
  isStepValid: (stepIndex: number) => boolean,
  lastStepIndex: number,
  initialStepIndex = 0,
): WizardSteps {
  const [activeStepIndex, setActiveStepIndex] = useState(initialStepIndex);
  const [validatedSteps, setValidatedSteps] = useState<ReadonlySet<number>>(new Set());

  function markValidated(stepIndexes: number[]): void {
    setValidatedSteps((current) => new Set([...current, ...stepIndexes]));
  }

  function findInvalidStep(targetStepIndex: number): number | undefined {
    for (let stepIndex = 0; stepIndex < targetStepIndex; stepIndex += 1) {
      if (!isStepValid(stepIndex)) return stepIndex;
    }
    return undefined;
  }

  return {
    activeStepIndex,
    setActiveStepIndex,
    showsErrors: (stepIndex) => validatedSteps.has(stepIndex),
    navigate: (requestedStepIndex) => {
      if (requestedStepIndex <= activeStepIndex) {
        setActiveStepIndex(requestedStepIndex);
        return;
      }
      markValidated(
        Array.from(
          { length: requestedStepIndex - activeStepIndex },
          (_unused, offset) => activeStepIndex + offset,
        ),
      );
      setActiveStepIndex(findInvalidStep(requestedStepIndex) ?? requestedStepIndex);
    },
    submit: (onValid) => {
      const invalidStep = findInvalidStep(lastStepIndex);
      if (invalidStep === undefined) {
        onValid();
        return;
      }
      markValidated([invalidStep]);
      setActiveStepIndex(invalidStep);
    },
  };
}
