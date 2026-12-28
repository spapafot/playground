import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { NetworkMode } from '../../components/network-values';
import { OptionalLabel } from '../../components/OptionalLabel';
import { VpcFields } from '../../components/VpcFields';
import {
  type AgentFormErrors,
  type AgentFormValues,
  type EnvironmentVariableDraft,
  hasErrors,
  MAX_ENVIRONMENT_VARIABLES,
  runsOnInstances,
} from './agent-form';
import { FormSection } from './FormSection';
import { SessionTimeField } from './SessionTimeField';

interface AdvancedSectionProps {
  values: AgentFormValues;
  /** Shown once the form was submitted. */
  errors: AgentFormErrors | null;
  onChange: (changes: Partial<AgentFormValues>) => void;
}

function NetworkSecurity({ values, errors, onChange }: AdvancedSectionProps) {
  const { network } = values;
  return (
    <SpaceBetween size="l">
      <SpaceBetween size="xxs">
        <Header variant="h3">Security</Header>
        <FormField description="Select a security type">
          <RadioGroup
            ariaLabel="Security type"
            value={network.mode}
            items={[
              {
                value: 'PUBLIC',
                label: 'Public',
                description:
                  'Allow agents to operate in a public environment with internet access, suitable for less sensitive or open-use scenarios.',
              },
              {
                value: 'VPC',
                label: 'VPC (Virtual Private Cloud)',
                description:
                  'Connect your agent runtime to your VPC to securely access private resources in your network.',
              },
            ]}
            onChange={({ detail }) =>
              onChange({ network: { ...network, mode: detail.value as NetworkMode } })
            }
          />
        </FormField>
      </SpaceBetween>
      {network.mode === 'VPC' && (
        <VpcFields
          values={network}
          errors={errors?.network ?? null}
          description="Choose a VPC for your agent to access."
          subnetsDescription="Select the VPC subnets for agent to use to set up your VPC configuration."
          securityGroupsDescription="Choose the VPC security groups for agent to use to set up your VPC configuration."
          onChange={(vpc) => onChange({ network: { ...network, ...vpc } })}
        />
      )}
    </SpaceBetween>
  );
}

function EnvironmentVariables({ values, errors, onChange }: AdvancedSectionProps) {
  const { environmentVariables: variables } = values;
  const remaining = MAX_ENVIRONMENT_VARIABLES - variables.length;

  function update(index: number, changes: Partial<EnvironmentVariableDraft>): void {
    onChange({
      environmentVariables: variables.map((variable, other) =>
        other === index ? { ...variable, ...changes } : variable,
      ),
    });
  }

  return (
    <SpaceBetween size="m">
      <Header
        variant="h3"
        description="Specify key-value pairs to configure the runtime behavior of the agent. These variables can be used to pass settings, credentials, or custom flags to the container at startup."
      >
        Environment variables
      </Header>
      <AttributeEditor
        items={variables}
        addButtonText="Add new variable"
        removeButtonText="Remove"
        disableAddButton={remaining <= 0}
        additionalInfo={`You can add up to ${remaining} more variables out of ${MAX_ENVIRONMENT_VARIABLES}.`}
        empty="No environment variables"
        definition={[
          {
            label: 'Key',
            control: (variable, index) => (
              <Input
                value={variable.key}
                placeholder="Enter value"
                invalid={Boolean(errors?.variableKeys[index])}
                onChange={({ detail }) => update(index, { key: detail.value })}
              />
            ),
            errorText: (_variable, index) => errors?.variableKeys[index],
          },
          {
            label: <OptionalLabel>Value</OptionalLabel>,
            control: (variable, index) => (
              <Input
                value={variable.value}
                placeholder="Enter value"
                invalid={Boolean(errors?.variableValues[index])}
                onChange={({ detail }) => update(index, { value: detail.value })}
              />
            ),
            errorText: (_variable, index) => errors?.variableValues[index],
          },
        ]}
        onAddButtonClick={() =>
          onChange({ environmentVariables: [...variables, { key: '', value: '' }] })
        }
        onRemoveButtonClick={({ detail }) =>
          onChange({
            environmentVariables: variables.filter(
              (_variable, index) => index !== detail.itemIndex,
            ),
          })
        }
      />
    </SpaceBetween>
  );
}

function SessionTimes({ values, errors, onChange }: AdvancedSectionProps) {
  return (
    <SpaceBetween size="l">
      <Header
        variant="h3"
        description="Control how long your runtime sessions stay active and when they're automatically terminated."
      >
        Lifecycle configurations
      </Header>
      <SessionTimeField
        label="Session idle timeout"
        description="Specify the duration of inactivity after which a running session is automatically stopped."
        value={values.idleSessionTimeout}
        errorText={errors?.idleSessionTimeout}
        onChange={(idleSessionTimeout) => onChange({ idleSessionTimeout })}
      />
      <SessionTimeField
        label="Runtime lifecycle"
        description="Specify the maximum duration for this runtime before it is permanently terminated."
        value={values.maxLifetime}
        errorText={errors?.maxLifetime}
        onChange={(maxLifetime) => onChange({ maxLifetime })}
      />
    </SpaceBetween>
  );
}

/** "Advanced configurations": the network, the environment variables and the session times. */
export function AdvancedSection(props: AdvancedSectionProps) {
  const { errors } = props;
  const ownErrors = [
    errors?.network,
    errors?.variableKeys,
    errors?.variableValues,
    errors?.idleSessionTimeout,
    errors?.maxLifetime,
  ];
  return (
    <FormSection
      header="Advanced configurations"
      description="Configure security, environment variables and virtual machine lifecycle."
      hasError={hasErrors(ownErrors)}
    >
      <SpaceBetween size="xl">
        {!runsOnInstances(props.values) && <NetworkSecurity {...props} />}
        <EnvironmentVariables {...props} />
        <SessionTimes {...props} />
      </SpaceBetween>
    </FormSection>
  );
}
