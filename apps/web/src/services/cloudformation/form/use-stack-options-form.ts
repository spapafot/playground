import { useQueryClient } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { useEditForm } from '../../../api/use-edit-form';
import type { WizardSteps } from '../../../components/use-wizard-steps';
import { cloudformationKeys } from '../cloudformation-queries';
import type { StackDetail } from '../cloudformation-types';
import { describeOptions, reapplyOptions, toStackOptions } from './stack-options';
import type { TemplateForm } from './use-template-form';

/**
 * The options of a stack that exists, for an update and for a change set. Both send every option,
 * so the API refuses them when the stack was changed elsewhere since the form was opened.
 */
export function useStackOptionsForm(openedWith: StackDetail) {
  const queryClient = useQueryClient();
  return useEditForm(
    cloudformationKeys.stack(openedWith.id),
    openedWith,
    // The update form has read the policy before, and a refused update reads it again
    (stack) =>
      toStackOptions(
        stack,
        queryClient.getQueryData<string | null>(cloudformationKeys.policy(stack.id)) ?? null,
      ),
    { reapply: reapplyOptions, describe: describeOptions },
  );
}

export type StackOptionsForm = ReturnType<typeof useStackOptionsForm>;

/** After a request that was refused as the stack was changed elsewhere: begins with step 1. */
export function restartAfter(
  error: ApiError,
  optionsForm: StackOptionsForm,
  templateForm: TemplateForm,
  steps: WizardSteps,
): void {
  if (!optionsForm.reloadAfter(error)) return;
  // The template can be another one too
  templateForm.restart();
  steps.setActiveStepIndex(0);
}
