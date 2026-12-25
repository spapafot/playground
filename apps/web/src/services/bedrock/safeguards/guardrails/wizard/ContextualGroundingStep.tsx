import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { GroundingErrors, GuardrailFormValues } from '../guardrail-form';
import { limitText } from '../limited-checks';
import { TierField } from './TierField';

const THRESHOLD_CONSTRAINT = 'Enter a value between 0 and 0.99.';

function thresholdConstraint(
  { limitedChecks }: GuardrailFormValues,
  check: 'GROUNDING' | 'RELEVANCE',
): string {
  const text = limitText(limitedChecks, 'contextualGrounding', check);
  return text ? `${THRESHOLD_CONSTRAINT} ${text}` : THRESHOLD_CONSTRAINT;
}

interface ContextualGroundingStepProps {
  values: GuardrailFormValues;
  errors: GroundingErrors;
  tierError?: string;
  onChange: (change: Partial<GuardrailFormValues>) => void;
}

/** Step 6, built without a capture from the CreateGuardrail contextual grounding policy. */
export function ContextualGroundingStep({
  values,
  errors,
  tierError,
  onChange,
}: ContextualGroundingStepProps) {
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description="Validate that model responses are grounded in the reference source, and block responses below the grounding threshold."
          >
            Grounding
          </Header>
        }
      >
        <SpaceBetween size="m">
          <Checkbox
            checked={values.groundingEnabled}
            onChange={({ detail }) => onChange({ groundingEnabled: detail.checked })}
          >
            Enable grounding check
          </Checkbox>
          {values.groundingEnabled && (
            <FormField
              label="Grounding score threshold"
              constraintText={thresholdConstraint(values, 'GROUNDING')}
              errorText={errors.groundingThreshold}
            >
              <Input
                type="number"
                inputMode="decimal"
                step={0.01}
                value={values.groundingThreshold}
                onChange={({ detail }) => onChange({ groundingThreshold: detail.value })}
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Validate that model responses are relevant to the user's query, and block responses below the relevance threshold."
          >
            Relevance
          </Header>
        }
      >
        <SpaceBetween size="m">
          <Checkbox
            checked={values.relevanceEnabled}
            onChange={({ detail }) => onChange({ relevanceEnabled: detail.checked })}
          >
            Enable relevance check
          </Checkbox>
          {values.relevanceEnabled && (
            <FormField
              label="Relevance score threshold"
              constraintText={thresholdConstraint(values, 'RELEVANCE')}
              errorText={errors.relevanceThreshold}
            >
              <Input
                type="number"
                inputMode="decimal"
                step={0.01}
                value={values.relevanceThreshold}
                onChange={({ detail }) => onChange({ relevanceThreshold: detail.value })}
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
      <TierField
        policy="contextualGrounding"
        value={values.tiers.contextualGrounding}
        errorText={tierError}
        onChange={(contextualGrounding) =>
          onChange({ tiers: { ...values.tiers, contextualGrounding } })
        }
      />
    </SpaceBetween>
  );
}
