import Autosuggest from '@cloudscape-design/components/autosuggest';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup, { type RadioGroupProps } from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../../api/client';
import { formatDateTime } from '../../../../utils/format';
import { type ContainerImage, listContainerImages } from '../../agentcore-api';
import { agentCoreKeys } from '../../agentcore-queries';
import { S3LocationField } from '../../components/S3LocationField';
import { CODE_RUNTIMES, formatCodeRuntime } from '../runtime-format';
import {
  type AgentSourceErrors,
  type AgentSourceType,
  type AgentSourceValues,
  CONTAINER_URI_CONSTRAINT,
} from './agent-source';

const SOURCE_OPTIONS: RadioGroupProps.RadioButtonDefinition[] = [
  {
    value: 'CONTAINER',
    label: 'Container image',
    description:
      'An image in Amazon ECR. The emulator starts no containers, so the agent is stored but cannot answer.',
  },
  {
    value: 'CODE',
    label: 'Code in Amazon S3',
    description:
      'A .zip file with the code of the agent. The emulator runs Python code, but not Node.js code.',
  },
];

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

function CodeFields({ values, errors, onChange }: AgentSourceFieldsProps) {
  const runtimes = CODE_RUNTIMES.includes(values.codeRuntime)
    ? CODE_RUNTIMES
    : [values.codeRuntime, ...CODE_RUNTIMES];
  return (
    <SpaceBetween size="l">
      <FormField
        label="S3 URI"
        description="The .zip file with the code of the agent and the packages that it needs."
        constraintText="Format: s3://<bucket>/<path>/<file>.zip"
        errorText={errors?.codeUri}
        stretch
      >
        <S3LocationField
          ariaLabel="S3 URI"
          placeholder="s3://bucket/agent.zip"
          value={values.codeUri}
          invalid={Boolean(errors?.codeUri)}
          onChange={(codeUri) => onChange({ codeUri })}
        />
      </FormField>
      <FormField
        label={
          <>
            Object version - <i>optional</i>
          </>
        }
        description="The version ID of the file in a bucket with versioning. Without it the agent gets the latest version."
      >
        <Input
          value={values.codeVersionId}
          placeholder="Enter version ID"
          onChange={({ detail }) => onChange({ codeVersionId: detail.value })}
        />
      </FormField>
      <FormField label="Runtime">
        <Select
          ariaLabel="Runtime"
          selectedOption={{
            value: values.codeRuntime,
            label: formatCodeRuntime(values.codeRuntime),
          }}
          options={runtimes.map((runtime) => ({
            value: runtime,
            label: formatCodeRuntime(runtime),
          }))}
          onChange={({ detail }) =>
            onChange({ codeRuntime: detail.selectedOption.value ?? values.codeRuntime })
          }
        />
      </FormField>
      <FormField
        label="Entry point"
        description="The file in the .zip file that starts the agent."
        constraintText="For example main.py, or opentelemetry-instrument main.py."
        errorText={errors?.entryPoint}
      >
        <Input
          value={values.entryPoint}
          placeholder="main.py"
          invalid={Boolean(errors?.entryPoint)}
          onChange={({ detail }) => onChange({ entryPoint: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

interface AgentSourceFieldsProps {
  values: AgentSourceValues;
  /** Shown once the form was submitted. */
  errors: AgentSourceErrors | null;
  onChange: (changes: Partial<AgentSourceValues>) => void;
}

/** Built without a capture: what an agent runs, an image or a .zip file. */
export function AgentSourceFields({ values, errors, onChange }: AgentSourceFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Source type">
        <RadioGroup
          value={values.type}
          items={SOURCE_OPTIONS}
          onChange={({ detail }) => onChange({ type: detail.value as AgentSourceType })}
        />
      </FormField>
      {values.type === 'CONTAINER' ? (
        <ContainerImageField
          value={values.containerUri}
          onChange={(containerUri) => onChange({ containerUri })}
          errorText={errors?.containerUri}
        />
      ) : (
        <CodeFields values={values} errors={errors} onChange={onChange} />
      )}
    </SpaceBetween>
  );
}
