import Alert from '@cloudscape-design/components/alert';
import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Autosuggest from '@cloudscape-design/components/autosuggest';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup, { type RadioGroupProps } from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../../api/client';
import { formatDateTime } from '../../../../utils/format';
import { type ContainerImage, listContainerImages } from '../../agentcore-api';
import { agentCoreKeys } from '../../agentcore-queries';
import { ServiceRoleField } from '../../components/ServiceRoleField';
import { SERVER_PROTOCOL_OPTIONS } from '../runtime-format';
import type {
  AgentRuntime,
  CodeArtifact,
  NetworkMode,
  RuntimeVpc,
  ServerProtocol,
} from '../runtime-types';
import {
  type AgentFormErrors,
  type AgentFormValues,
  CONTAINER_URI_CONSTRAINT,
  type EnvironmentVariableDraft,
  MAX_ENVIRONMENT_VARIABLES,
  NAME_CONSTRAINT,
} from './agent-form';

interface AgentRuntimeFormFieldsProps {
  values: AgentFormValues;
  /** The errors to show: null until the first submit. */
  errors: AgentFormErrors | null;
  onChange: (changes: Partial<AgentFormValues>) => void;
  /** On the update form: the version that the form changes. An agent keeps its name. */
  storedRuntime?: AgentRuntime;
  defaultRoleName: string;
}

function imageDescription(image: ContainerImage): string {
  return image.pushedAt
    ? `${image.repositoryName}, pushed ${formatDateTime(image.pushedAt)}`
    : image.repositoryName;
}

/** The account's tagged ECR images as suggestions; any other URI can be typed. */
function ContainerImageField({
  value,
  onChange,
  errorText,
}: {
  value: string;
  onChange: (value: string) => void;
  errorText: string | null | undefined;
}) {
  const {
    data: images,
    isPending,
    error,
  } = useQuery<ContainerImage[], ApiError>({
    queryKey: agentCoreKeys.containerImages,
    queryFn: listContainerImages,
  });
  return (
    <FormField
      label="Container image URI"
      description="The Amazon ECR image the runtime runs. Choose a tagged image from your repositories or enter a URI."
      constraintText={CONTAINER_URI_CONSTRAINT}
      errorText={errorText}
      stretch
    >
      <Autosuggest
        value={value}
        onChange={({ detail }) => onChange(detail.value)}
        options={(images ?? []).map((image) => ({
          value: image.uri,
          description: imageDescription(image),
        }))}
        placeholder="Enter or choose an image URI"
        enteredTextLabel={(text) => `Use: "${text}"`}
        empty="No tagged images in Amazon ECR"
        statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
        loadingText="Loading images"
        errorText="The images could not be loaded."
        invalid={Boolean(errorText)}
      />
    </FormField>
  );
}

/** An agent that was deployed from code elsewhere: the form can only give it an image instead. */
function StoredCodeAlert({ code }: { code: CodeArtifact }) {
  return (
    <Alert type="info">
      This agent runs the code in s3://{code.bucket}/{code.key} ({code.runtime}), and saving keeps
      it. If you enter an image, the agent runs that image instead.
    </Alert>
  );
}

const PUBLIC_OPTION: RadioGroupProps.RadioButtonDefinition = {
  value: 'PUBLIC',
  label: 'Public',
  description: 'The agent runtime reaches the internet and public AWS endpoints.',
};

/** VPC can only be kept: the form has no fields for subnets and security groups. */
function networkModeOptions(storedVpc: RuntimeVpc | null): RadioGroupProps.RadioButtonDefinition[] {
  if (!storedVpc) return [PUBLIC_OPTION];
  const subnets = storedVpc.subnetIds.join(', ');
  const securityGroups = storedVpc.securityGroupIds.join(', ');
  return [
    PUBLIC_OPTION,
    {
      value: 'VPC',
      label: 'VPC',
      description: `Subnets: ${subnets}. Security groups: ${securityGroups}.`,
    },
  ];
}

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
            label={
              <>
                Description - <i>optional</i>
              </>
            }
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
        <SpaceBetween size="l">
          {storedRuntime?.code && <StoredCodeAlert code={storedRuntime.code} />}
          <ContainerImageField
            value={values.containerUri}
            onChange={(containerUri) => onChange({ containerUri })}
            errorText={errors?.containerUri}
          />
        </SpaceBetween>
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
              value={values.networkMode}
              items={networkModeOptions(storedRuntime?.vpc ?? null)}
              onChange={({ detail }) => onChange({ networkMode: detail.value as NetworkMode })}
            />
          </FormField>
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
      <Container
        header={
          <Header
            variant="h2"
            description="Key-value pairs the agent's container reads at startup."
          >
            Environment variables - <i>optional</i>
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
