import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { EMPTY_VALUE } from '../../../../../config';
import { toKmsKeyArn } from '../../../components/kms-key-draft';
import { GuardrailPolicySections } from '../GuardrailPolicySections';
import { GUARDRAIL_STEP, previewPolicies, type GuardrailFormValues } from '../guardrail-form';
import { DEFAULT_KEY, NOT_ENABLED } from '../guardrail-tiers';

interface GuardrailReviewStepProps {
  values: GuardrailFormValues;
  showTags: boolean;
  onEdit: (step: number) => void;
}

/** Step 8, built without a capture: every step's values, each with Edit. */
export function GuardrailReviewStep({ values, showTags, onEdit }: GuardrailReviewStepProps) {
  const blockedResponses = values.sameMessageForResponses
    ? values.blockedInputMessaging
    : values.blockedOutputsMessaging;
  const policies = previewPolicies(values);
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <Button
                ariaLabel="Edit Guardrail details"
                onClick={() => onEdit(GUARDRAIL_STEP.details)}
              >
                Edit
              </Button>
            }
          >
            Guardrail details
          </Header>
        }
      >
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Name', value: values.name.trim() || EMPTY_VALUE },
            { label: 'Description', value: values.description.trim() || EMPTY_VALUE },
            { label: 'Messaging for blocked prompts', value: values.blockedInputMessaging },
            { label: 'Messaging for blocked responses', value: blockedResponses },
            {
              label: 'Cross-Region inference',
              value: policies.tiers.guardrailProfileId ?? NOT_ENABLED,
            },
            { label: 'KMS key', value: toKmsKeyArn(values.kmsKey) ?? DEFAULT_KEY },
            ...(showTags
              ? [
                  {
                    label: 'Tags',
                    value:
                      values.tags.length > 0
                        ? values.tags.map((tag) => `${tag.key}=${tag.value}`).join(', ')
                        : EMPTY_VALUE,
                  },
                ]
              : []),
          ]}
        />
      </Container>
      <GuardrailPolicySections policies={policies} onEdit={onEdit} />
    </SpaceBetween>
  );
}
