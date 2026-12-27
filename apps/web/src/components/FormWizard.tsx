import Wizard, { type WizardProps } from '@cloudscape-design/components/wizard';

import { DoubleClickGuard } from './DoubleClickGuard';

interface FormWizardProps extends WizardProps {
  activeStepIndex: number;
  /** The first step whose button saves something, when that is not the last step. */
  firstSavingStepIndex?: number;
}

/**
 * The Cloudscape wizard without its double click fault: the second click on "Next" can land on the
 * button that saves, and create a resource before anyone has seen the review.
 */
export function FormWizard({ firstSavingStepIndex, ...wizard }: FormWizardProps) {
  const savesFrom = firstSavingStepIndex ?? wizard.steps.length - 1;
  return (
    <DoubleClickGuard active={wizard.activeStepIndex >= savesFrom}>
      <Wizard {...wizard} />
    </DoubleClickGuard>
  );
}
