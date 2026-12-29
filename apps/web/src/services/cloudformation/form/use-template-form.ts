import { useState } from 'react';

import { useWizardSteps, type WizardSteps } from '../../../components/use-wizard-steps';
import type { StackDetail } from '../cloudformation-types';
import {
  type ParameterDraft,
  type ParameterEdits,
  type ParameterField,
  parameterFields,
  validateParameter,
} from './parameter-drafts';
import {
  emptyTemplateDraft,
  type TemplateDraft,
  usePreparedTemplate,
  validateTemplateDraft,
} from './template-draft';

/** The template and its parameters, which the forms for stacks and change sets share. */
export function useTemplateForm(stack: StackDetail | null) {
  const [draft, setDraft] = useState<TemplateDraft>(() =>
    emptyTemplateDraft(stack ? 'previous' : 'url'),
  );
  const [edits, setEdits] = useState<ParameterEdits>({});
  const preparation = usePreparedTemplate(draft, stack?.id ?? null);
  // The fields start from the stack as it is now. Only what the user typed is kept.
  const fields: ParameterField[] = preparation.prepared
    ? parameterFields(preparation.prepared.summary, stack?.parameters ?? [], edits)
    : [];

  return {
    draft,
    setDraft,
    preparation,
    fields,
    editParameter: (key: string, parameterDraft: ParameterDraft) =>
      setEdits((current) => ({ ...current, [key]: parameterDraft })),
    areParametersValid: fields.every((field) => validateParameter(field) === null),
    /** Asks for the template again: the stack may have another one now. */
    restart: () => setDraft((current) => ({ ...current })),
  };
}

export type TemplateForm = ReturnType<typeof useTemplateForm>;

const TEMPLATE_STEP = 0;
const DETAILS_STEP = 1;

/** The steps of these forms. The first one can be left once CloudFormation knows the template. */
export function useStackWizard(
  { draft, preparation }: TemplateForm,
  isLaterStepValid: (stepIndex: number) => boolean,
  lastStepIndex: number,
): WizardSteps {
  const { prepared, prepare } = preparation;
  const steps = useWizardSteps(
    (stepIndex) => (stepIndex === TEMPLATE_STEP ? prepared !== null : isLaterStepValid(stepIndex)),
    lastStepIndex,
  );
  return {
    ...steps,
    activeStepIndex: prepared ? steps.activeStepIndex : TEMPLATE_STEP,
    navigate: (requestedStepIndex) => {
      if (prepared || validateTemplateDraft(draft) !== null) {
        steps.navigate(requestedStepIndex);
        return;
      }
      void prepare(() => steps.setActiveStepIndex(DETAILS_STEP));
    },
  };
}
