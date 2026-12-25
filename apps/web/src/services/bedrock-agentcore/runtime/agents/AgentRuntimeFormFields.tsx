import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup, { type RadioGroupProps } from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { CapacityProviderField } from '../../capacity-providers/CapacityProviderField';
import { AUTHORIZER_OPTIONS, type AuthorizerInput } from '../../components/jwt-authorizer';
import { JwtAuthorizerFields } from '../../components/JwtAuthorizerFields';
import { ServiceRoleField } from '../../components/ServiceRoleField';
import { VpcFields } from '../../components/VpcFields';
import { SERVER_PROTOCOL_OPTIONS } from '../runtime-format';
import type { AgentRuntime, NetworkMode, ServerProtocol } from '../runtime-types';
import {
  type AgentFormErrors,
  type AgentFormValues,
  type EnvironmentVariableDraft,
  MAX_ENVIRONMENT_VARIABLES,
  NAME_CONSTRAINT,
} from './agent-form';
import { AgentSourceFields } from './AgentSourceFields';

interface AgentRuntimeFormFieldsProps {
  values: AgentFormValues;
  /** The errors to show: null until the first submit. */
  errors: AgentFormErrors | null;
  onChange: (changes: Partial<AgentFormValues>) => void;
  /** On the update form: the version that the form changes. An agent keeps its name. */
  storedRuntime?: AgentRuntime;
  defaultRoleName: string;
}

function optionalLabel(label: string) {
  return (
    <>
      {label} - <i>optional</i>
    </>
  );
}

const NETWORK_MODE_OPTIONS: RadioGroupProps.RadioButtonDefinition[] = [
  {
    value: 'PUBLIC',
    label: 'Public',
    description: 'The agent runtime reaches the internet and public AWS endpoints.',
  },
  {
    value: 'VPC',
    label: 'VPC',
    description: 'The agent runtime reaches the resources in your VPC.',
  },
];

function EnvironmentVariablesEditor({
  variables,
  onChange,
  errors,
}: {
  variables: EnvironmentVariableDraft[];
  onChange: (variables: EnvironmentVariableDraft[]) => void;
  errors: AgentFormErrors | null;
}) {
  const remaining = MAX_ENVIRONMENT_VARIABLES - variables.length;

  function update(index: number, changes: Partial<EnvironmentVariableDraft>): void {
    onChange(
      variables.map((variable, variableIndex) =>
        variableIndex === index ? { ...variable, ...changes } : variable,
      ),
    );
  }

  return (
    <AttributeEditor
      items={variables}
      addButtonText="Add environment variable"
      removeButtonText="Remove"
      disableAddButton={remaining <= 0}
      additionalInfo={`You can add up to ${remaining} more environment variables.`}
      empty="No environment variables."
      definition={[
        {
          label: 'Key',
          control: (variable, index) => (
            <Input
              value={variable.key}
              placeholder="Enter key"
              invalid={Boolean(errors?.variableKeys[index])}
              onChange={({ detail }) => update(index, { key: detail.value })}
            />
          ),
          errorText: (_variable, index) => errors?.variableKeys[index],
        },
        {
          label: 'Value',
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
      onAddButtonClick={() => onChange([...variables, { key: '', value: '' }])}
      onRemoveButtonClick={({ detail }) =>
        onChange(variables.filter((_variable, index) => index !== detail.itemIndex))
      }
    />
  );
}

function SecondsField({
  label,
  description,
  value,
  errorText,
  onChange,
}: {
  label: string;
  description: string;
  value: string;
  errorText: string | null | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <FormField
      label={label}
      description={description}
      constraintText="In seconds, 60 or more."
      errorText={errorText}
    >
      <Input
        type="number"
        inputMode="numeric"
        value={value}
        invalid={Boolean(errorText)}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

/** The containers the deploy and update forms share; built without a capture. */
export function AgentRuntimeFormFields({
  values,
  errors,
  onChange,
  storedRuntime,
  defaultRoleName,
}: AgentRuntimeFormFieldsProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Agent details</Header>}>
        <SpaceBetween size="l">
          {!storedRuntime && (
            <FormField
              label="Agent name"
              constraintText={NAME_CONSTRAINT}
              errorText={errors?.name}
              stretch
            >
              <Input
                value={values.name}
                placeholder="Enter agent name"
                invalid={Boolean(errors?.name)}
                onChange={({ detail }) => onChange({ name: detail.value })}
              />
            </FormField>
          )}
          <FormField
            label={optionalLabel('Description')}
            constraintText="Up to 1,200 characters."
            errorText={errors?.description}
            stretch
          >
            <Textarea
              value={values.description}
              placeholder="Enter description"
              invalid={Boolean(errors?.description)}
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Agent source</Header>}>
        <AgentSourceFields
          values={values.source}
          errors={errors?.source ?? null}
          onChange={(changes) => onChange({ source: { ...values.source, ...changes } })}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="The service role the agent runtime assumes to reach other AWS resources."
          >
            Permissions
          </Header>
        }
      >
        <ServiceRoleField
          value={values.role}
          onChange={(role) => onChange({ role })}
          defaultRoleName={defaultRoleName}
          errorText={errors?.role}
        />
      </Container>
      <Container header={<Header variant="h2">Network and protocol</Header>}>
        <SpaceBetween size="l">
          <FormField label="Network mode">
            <RadioGroup
              value={values.network.mode}
              items={NETWORK_MODE_OPTIONS}
              onChange={({ detail }) =>
                onChange({ network: { ...values.network, mode: detail.value as NetworkMode } })
              }
            />
          </FormField>
          {values.network.mode === 'VPC' && (
            <VpcFields
              values={values.network}
              errors={errors?.network ?? null}
              description="The VPC that the agent runtime connects to."
              onChange={(vpc) => onChange({ network: { ...values.network, ...vpc } })}
            />
          )}
          <FormField label="Server protocol">
            <RadioGroup
              value={values.serverProtocol}
              items={SERVER_PROTOCOL_OPTIONS.map((option) => ({ ...option }))}
              onChange={({ detail }) =>
                onChange({ serverProtocol: detail.value as ServerProtocol })
              }
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Inbound Auth</Header>}>
        <SpaceBetween size="l">
          <RadioGroup
            ariaLabel="Inbound Auth"
            value={values.authorizer.type}
            items={AUTHORIZER_OPTIONS}
            onChange={({ detail }) =>
              onChange({
                authorizer: {
                  ...values.authorizer,
                  type: detail.value as AuthorizerInput['type'],
                },
              })
            }
          />
          {values.authorizer.type === 'CUSTOM_JWT' && (
            <JwtAuthorizerFields
              values={values.authorizer}
              errors={errors?.authorizer ?? null}
              keptClaims={storedRuntime?.jwt?.customClaims}
              onChange={(changes) => onChange({ authorizer: { ...values.authorizer, ...changes } })}
            />
          )}
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header variant="h2" description="How long a session of the agent is kept.">
            Session lifecycle
          </Header>
        }
      >
        <SpaceBetween size="l">
          <SecondsField
            label="Idle session timeout"
            description="A session without requests ends after this time."
            value={values.idleSessionTimeout}
            errorText={errors?.idleSessionTimeout}
            onChange={(idleSessionTimeout) => onChange({ idleSessionTimeout })}
          />
          <SecondsField
            label="Maximum lifetime"
            description="A session ends after this time, also when it is in use."
            value={values.maxLifetime}
            errorText={errors?.maxLifetime}
            onChange={(maxLifetime) => onChange({ maxLifetime })}
          />
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="The EC2 infrastructure that the agent runs on, instead of the one of AgentCore."
          >
            {optionalLabel('Capacity provider')}
          </Header>
        }
      >
        <CapacityProviderField
          value={values.capacityProviderArn}
          onChange={(capacityProviderArn) => onChange({ capacityProviderArn })}
        />
      </Container>
      <Container
        header={
          <Header variant="h2" description="Key-value pairs the agent reads at startup.">
            {optionalLabel('Environment variables')}
          </Header>
        }
      >
        <EnvironmentVariablesEditor
          variables={values.environmentVariables}
          onChange={(environmentVariables) => onChange({ environmentVariables })}
          errors={errors}
        />
      </Container>
    </SpaceBetween>
  );
}
