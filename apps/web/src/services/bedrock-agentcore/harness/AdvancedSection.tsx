import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useState } from 'react';

import { CollapsibleSection } from '../components/CollapsibleSection';
import { DurationField } from '../components/DurationField';
import type { NetworkMode } from '../components/network-values';
import { VpcFields } from '../components/VpcFields';
import './harness-form.css';
import {
  type HarnessFormErrors,
  type HarnessFormValues,
  MAX_TIMEOUT_SECONDS,
} from './harness-form';

interface AdvancedSectionProps {
  values: HarnessFormValues;
  errors: HarnessFormErrors | null;
  onChange: (changes: Partial<HarnessFormValues>) => void;
}

/** A part of the section, which stays open over a wrong field. */
function Part({
  header,
  hasError,
  children,
}: {
  header: string;
  hasError: boolean;
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(true);
  return (
    <ExpandableSection
      headerText={header}
      expanded={isOpen || hasError}
      onChange={({ detail }) => setIsOpen(detail.expanded)}
    >
      <div className="harness-advanced-part">{children}</div>
    </ExpandableSection>
  );
}

function NetworkFields({ values: { network }, errors, onChange }: AdvancedSectionProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Network Configuration"
        description="Configure your network level for Harness execution to control access, isolate resources, and protect sensitive data. The emulator keeps these settings, but it runs no harness in a VPC."
      >
        <RadioGroup
          value={network.mode}
          items={[
            {
              value: 'PUBLIC',
              label: 'Public',
              description:
                'Allow Harness to operate in a public environment with internet access, suitable for less sensitive or open-use scenarios.',
            },
            {
              value: 'VPC',
              label: 'VPC (Virtual Private Cloud)',
              description:
                'Deploy Harness within a Virtual Private Cloud for secure, private communication and tighter network access control.',
            },
          ]}
          onChange={({ detail }) =>
            onChange({ network: { ...network, mode: detail.value as NetworkMode } })
          }
        />
      </FormField>
      {network.mode === 'VPC' && (
        <VpcFields
          values={network}
          errors={errors?.network ?? null}
          description="The VPC that the harness connects to."
          onChange={(vpc) => onChange({ network: { ...network, ...vpc } })}
        />
      )}
    </SpaceBetween>
  );
}

function LimitFields({ values, errors, onChange }: AdvancedSectionProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Max Iterations"
        description="Maximum number of iterations the Harness can perform."
        errorText={errors?.maxIterations}
      >
        <Input
          value={values.maxIterations}
          inputMode="numeric"
          onChange={({ detail }) => onChange({ maxIterations: detail.value })}
        />
      </FormField>
      <DurationField
        label="Timeout duration"
        description="Maximum time for Harness execution."
        value={values.timeout}
        maxSeconds={MAX_TIMEOUT_SECONDS}
        constraintText={(maximum) => `Maximum is ${maximum}.`}
        errorText={errors?.timeout}
        onChange={(timeout) => onChange({ timeout })}
      />
      <FormField
        label="Max tokens"
        description="The maximum number of tokens the Harness can generate in a single response. Setting a lower value limits output length and controls cost per invocation."
        errorText={errors?.maxTokens}
      >
        <Input
          value={values.maxTokens}
          placeholder="E.g. 4096"
          inputMode="numeric"
          onChange={({ detail }) => onChange({ maxTokens: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

/** "Advanced configurations - optional": the network and the limits of the harness. */
export function AdvancedSection(props: AdvancedSectionProps) {
  const { errors } = props;
  const hasLimitError = Boolean(errors?.maxIterations ?? errors?.timeout ?? errors?.maxTokens);
  return (
    <CollapsibleSection
      header="Advanced configurations"
      isOptional
      startsOpen={false}
      description="Configure execution limits and tool access controls for this Harness. These settings apply across all invocations unless overridden at invocation time."
      hasError={Boolean(errors?.network) || hasLimitError}
    >
      <SpaceBetween size="m">
        <Part header="Network" hasError={Boolean(errors?.network)}>
          <NetworkFields {...props} />
        </Part>
        <Part header="Invocation limits" hasError={hasLimitError}>
          <LimitFields {...props} />
        </Part>
      </SpaceBetween>
    </CollapsibleSection>
  );
}
