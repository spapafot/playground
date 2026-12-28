import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { ChangedFieldsAlert } from '../../../../../components/ChangedFieldsAlert';
import { FormModal } from '../../../../../components/FormModal';
import type { PolicyDefinition } from '../../safeguards-types';
import {
  type DefinitionRule,
  descriptionError,
  MAX_EXPRESSION_LENGTH,
  newRuleId,
  withRule,
} from './definition-items';
import { type DefinitionItemModalProps, useDefinitionItemForm } from './use-definition-item-form';

interface RuleValues {
  expression: string;
  plainText: string;
}

function validateRule({ expression, plainText }: RuleValues) {
  let expressionError: string | undefined;
  if (!expression.trim()) expressionError = 'Enter the expression.';
  else if (expression.trim().length > MAX_EXPRESSION_LENGTH) {
    expressionError = 'Use up to 2,048 characters.';
  }
  return { expression: expressionError, plainText: descriptionError(plainText.trim()) };
}

/** Adds or edits one rule; built without a capture. Mount it only while it is open. */
export function RuleModal({
  policyId,
  definition,
  item: rule,
  onDismiss,
}: DefinitionItemModalProps<DefinitionRule>) {
  const [ruleId] = useState(() => rule?.id ?? newRuleId());
  const form = useDefinitionItemForm({
    policyId,
    definition,
    isNew: !rule,
    toValues: ({ rules }: PolicyDefinition): RuleValues => {
      const stored = rules.find(({ id }) => id === ruleId) ?? rule;
      return {
        expression: stored?.expression ?? '',
        plainText: stored?.alternateExpression ?? '',
      };
    },
    describe: ({ expression, plainText }) => ({
      Expression: expression,
      'Rule in plain words': plainText,
    }),
    validate: validateRule,
    apply: (current, { expression, plainText }) =>
      withRule(current, {
        id: ruleId,
        expression: expression.trim(),
        alternateExpression: plainText.trim() || null,
      }),
    savedText: () => `Rule ${ruleId} was ${rule ? 'updated' : 'added'}.`,
    onDismiss,
  });

  return (
    <FormModal
      size="large"
      header={rule ? `Edit rule ${ruleId}` : 'Add rule'}
      saveLabel={rule ? undefined : 'Add rule'}
      {...form.modalProps}
    >
      <SpaceBetween size="l">
        <FormField
          stretch
          label="Expression"
          description="The logic of the rule in SMT-LIB. It uses the variables and the values of the policy."
          constraintText="For example (=> isContractor (not mayWorkRemotely))"
          errorText={form.errors.expression}
        >
          <Textarea
            spellcheck={false}
            rows={4}
            value={form.values.expression}
            onChange={({ detail }) => form.change({ expression: detail.value })}
          />
        </FormField>
        <FormField
          stretch
          label={
            <>
              Rule in plain words <i>- optional</i>
            </>
          }
          description="The text that the list of rules shows. Change it too when you change the expression."
          errorText={form.errors.plainText}
        >
          <Textarea
            rows={3}
            value={form.values.plainText}
            onChange={({ detail }) => form.change({ plainText: detail.value })}
          />
        </FormField>
        {form.hasChanged && (
          <ChangedFieldsAlert setting="The definition" replaced={form.replaced} />
        )}
      </SpaceBetween>
    </FormModal>
  );
}
