import { useState } from 'react';

import { useEditForm } from '../../../../../api/use-edit-form';
import { saveFailure } from '../../../../../api/use-loaded-state';
import { useNotifications } from '../../../../../shell/notifications';
import { isSameValue } from '../../../../../utils/changed-fields';
import type { FieldTexts } from '../../../../../utils/edited-form';
import { policyKeys, useUpdatePolicyDefinition } from '../../safeguards-queries';
import type { PolicyDefinition } from '../../safeguards-types';
import { definitionInput } from '../policy-form';

/** What the dialog of a rule, a variable or a custom type gets from the page. */
export interface DefinitionItemModalProps<Item> {
  policyId: string;
  /** The stored definition, which the dialog changes in one place. */
  definition: PolicyDefinition;
  /** Undefined to add a new one. */
  item: Item | undefined;
  onDismiss: () => void;
}

interface DefinitionItemFormOptions<Values, Errors> {
  policyId: string;
  definition: PolicyDefinition;
  isNew: boolean;
  /** The fields for the item as this definition has it. */
  toValues: (definition: PolicyDefinition) => Values;
  /** What the fields say, to name what a second save replaces. */
  describe: (values: Values) => FieldTexts;
  validate: (values: Values, definition: PolicyDefinition) => Errors;
  /** The definition with the item as the fields have it. */
  apply: (definition: PolicyDefinition, values: Values) => PolicyDefinition;
  savedText: (values: Values) => string;
  onDismiss: () => void;
}

/** The form of one rule, variable or type. Bedrock saves a definition only as a whole. */
export function useDefinitionItemForm<Values extends object, Errors extends object>({
  policyId,
  definition,
  isNew,
  toValues,
  describe,
  validate,
  apply,
  savedText,
  onDismiss,
}: DefinitionItemFormOptions<Values, Errors>) {
  const { notify } = useNotifications();
  const updateDefinition = useUpdatePolicyDefinition(policyId);
  const form = useEditForm(policyKeys.definition(policyId), definition, toValues, { describe });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors: Partial<Errors> = hasSubmitted ? validate(form.values, form.state) : {};

  function save(): void {
    setHasSubmitted(true);
    if (Object.values(validate(form.values, form.state)).some(Boolean)) return;
    if (!isNew && isSameValue(form.values, form.opened)) {
      onDismiss();
      return;
    }
    updateDefinition.mutate(
      { definition: definitionInput(apply(form.state, form.values)), loaded: form.state },
      {
        onSuccess: () => {
          notify({ type: 'success', content: savedText(form.values) });
          onDismiss();
        },
        onError: (error) => form.reloadAfter(error),
      },
    );
  }

  return {
    values: form.values,
    change: form.change,
    errors,
    hasChanged: form.hasChanged,
    replaced: form.replaced,
    modalProps: {
      saving: updateDefinition.isPending,
      error: saveFailure(updateDefinition.error, 'Failed to save the definition'),
      onSave: save,
      onDismiss,
    },
  };
}
