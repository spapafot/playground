import FormField from '@cloudscape-design/components/form-field';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { dialogFailure } from '../../../../../components/dialog-failure';
import { FormModal } from '../../../../../components/FormModal';
import { useNotifications } from '../../../../../shell/notifications';
import type { PolicyDefinition } from '../../safeguards-types';
import type { NewAnnotation } from './annotations-api';
import { annotationTypeLabel } from './annotation-format';
import { useAddAnnotation } from './annotations-queries';

const MAX_TEXT_LENGTH = 1024;
const ADD_RULE = 'addRuleFromNaturalLanguage';
const RULES_FEEDBACK = 'updateFromRulesFeedback';

function textError(text: string): string | undefined {
  if (text.trim() === '') return 'Enter a text.';
  return text.length > MAX_TEXT_LENGTH ? 'The text can have up to 1,024 characters.' : undefined;
}

interface AddAnnotationModalProps {
  policyId: string;
  workflowId: string;
  rules: PolicyDefinition['rules'];
  onDismiss: () => void;
}

/**
 * "Add annotation" is Playground's own dialog: AWS makes an annotation of every change to a rule.
 * Mount it only while it is open.
 */
export function AddAnnotationModal({
  policyId,
  workflowId,
  rules,
  onDismiss,
}: AddAnnotationModalProps) {
  const { notify } = useNotifications();
  const addAnnotation = useAddAnnotation(policyId, workflowId);
  const [type, setType] = useState<NewAnnotation['type']>(ADD_RULE);
  const [text, setText] = useState('');
  const [ruleIds, setRuleIds] = useState<string[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const error = textError(text);
  const options = rules.map(({ id, expression, alternateExpression }) => ({
    value: id,
    label: id,
    description: alternateExpression ?? expression,
  }));

  function save(): void {
    setHasSubmitted(true);
    if (error) return;
    addAnnotation.mutate(
      type === ADD_RULE ? { type, naturalLanguage: text } : { type, feedback: text, ruleIds },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Annotation added.' });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Add annotation"
      saveLabel="Save annotation"
      saving={addAnnotation.isPending}
      error={dialogFailure(addAnnotation.error, 'Failed to add the annotation')}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Annotation type">
          <RadioGroup
            value={type}
            items={[
              {
                value: ADD_RULE,
                label: annotationTypeLabel(ADD_RULE),
                description: 'Describe a rule that is missing in plain English.',
              },
              {
                value: RULES_FEEDBACK,
                label: annotationTypeLabel(RULES_FEEDBACK),
                description: 'Say what is wrong with one or more rules.',
              },
            ]}
            onChange={({ detail }) => setType(detail.value as NewAnnotation['type'])}
          />
        </FormField>
        {type === RULES_FEEDBACK && (
          <FormField
            label={
              <>
                Rules - <i>optional</i>
              </>
            }
          >
            <Multiselect
              selectedOptions={options.filter(({ value }) => ruleIds.includes(value))}
              options={options}
              placeholder="Choose rules"
              empty="The build has no rules."
              deselectAriaLabel={({ label }) => `Remove ${label}`}
              onChange={({ detail }) =>
                setRuleIds(detail.selectedOptions.map(({ value }) => value ?? ''))
              }
            />
          </FormField>
        )}
        <FormField
          label={type === ADD_RULE ? 'Describe rule' : 'Describe corrections to rule'}
          description={
            type === ADD_RULE
              ? 'Describe rule logic in natural language'
              : 'Describe how to update the rule. You can provide a suggested rewrite of the rule or provide instructions to improve or correct the rule.'
          }
          constraintText={
            type === ADD_RULE
              ? 'The description can have up to 1024 characters.'
              : 'The feedback can have up to 1024 characters.'
          }
          errorText={hasSubmitted ? error : undefined}
        >
          <Textarea
            value={text}
            rows={4}
            placeholder={type === ADD_RULE ? 'Rule description' : 'Rule update feedback'}
            onChange={({ detail }) => setText(detail.value)}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
