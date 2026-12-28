import Alert from '@cloudscape-design/components/alert';
import Autosuggest from '@cloudscape-design/components/autosuggest';
import FileUpload from '@cloudscape-design/components/file-upload';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup, { type RadioGroupProps } from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../../api/client';
import { DEFAULT_REGION } from '../../../../config';
import { fileUploadStrings } from '../../../bedrock/components/file-upload-strings';
import { formatDateTime } from '../../../../utils/format';
import { type ContainerImage, listContainerImages } from '../../agentcore-api';
import { agentCoreKeys } from '../../agentcore-queries';
import { CODE_RUNTIMES, formatCodeRuntime } from '../runtime-format';
import {
  type AgentSourceErrors,
  type AgentSourceType,
  type AgentSourceValues,
  type CodeOrigin,
  CONTAINER_URI_CONSTRAINT,
} from './agent-source';
import { BucketSelect } from './BucketSelect';
import { CodeLocationFields } from './CodeLocationFields';

const SOURCE_TILES = [
  {
    value: 'CODE',
    label: 'S3 Source',
    description: 'Upload or choose an agent directly from an S3 bucket.',
  },
  {
    value: 'CONTAINER',
    label: 'ECR Container',
    description: 'Deploy your agent using an Amazon ECR container image.',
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

const CODE_ORIGINS: RadioGroupProps.RadioButtonDefinition[] = [
  {
    value: 'UPLOAD',
    label: 'Upload to S3',
    description:
      "Directly upload your agent zip file from your local system to an S3 bucket. Simplifies the process if you haven't pre-stored your agent in S3.",
  },
  {
    value: 'BUCKET',
    label: 'Choose from an existing S3 bucket',
    description:
      'Select and use an agent zip file already stored in one of your S3 buckets. Ideal for pre-prepared or previously uploaded agents.',
  },
];

/** Built without a capture: the file, and the bucket that it goes to. */
function UploadFields({ values, errors, onChange }: AgentSourceFieldsProps) {
  const { uploadFile, uploadBucket } = values;
  return (
    <SpaceBetween size="l">
      <FormField
        label="Agent zip file"
        constraintText="The file is uploaded when you save, to a new folder with the name of the agent."
        errorText={errors?.uploadFile}
      >
        <FileUpload
          value={uploadFile ? [uploadFile] : []}
          accept=".zip"
          showFileSize
          i18nStrings={fileUploadStrings('Choose file')}
          onChange={({ detail }) => onChange({ uploadFile: detail.value[0] ?? null })}
        />
      </FormField>
      <BucketSelect
        value={uploadBucket}
        errorText={errors?.uploadBucket}
        onChange={(bucket) => onChange({ uploadBucket: bucket })}
      />
    </SpaceBetween>
  );
}

function CodeFields({ values, errors, onChange }: AgentSourceFieldsProps) {
  const runtimes = CODE_RUNTIMES.includes(values.codeRuntime)
    ? CODE_RUNTIMES
    : [values.codeRuntime, ...CODE_RUNTIMES];
  return (
    <SpaceBetween size="l">
      <FormField label="S3 configuration">
        <RadioGroup
          value={values.codeOrigin}
          items={CODE_ORIGINS}
          onChange={({ detail }) => onChange({ codeOrigin: detail.value as CodeOrigin })}
        />
      </FormField>
      {/* The two fields without a label give their content the width of the other fields */}
      <FormField>
        <Alert type="warning">
          Select an S3 bucket in {DEFAULT_REGION} to ensure successful runtime creation.
          Cross-region buckets and zip files are not supported.
        </Alert>
      </FormField>
      <FormField
        label="Language runtime version"
        description="Choose the language in which the agent was written. The emulator runs Python code, but not Node.js code."
      >
        <Select
          ariaLabel="Language runtime version"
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
      {values.codeOrigin === 'UPLOAD' ? (
        <UploadFields values={values} errors={errors} onChange={onChange} />
      ) : (
        <FormField>
          <CodeLocationFields values={values} errors={errors} onChange={onChange} />
        </FormField>
      )}
      <FormField
        label="Agent entry point"
        description="Specify the path to your main Python file within the zip archive (e.g., agent.py or src/main.py). This file contains your agent's core implementation."
        errorText={errors?.entryPoint}
      >
        <Input
          value={values.entryPoint}
          placeholder="Enter entry point"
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

/** What an agent runs: a .zip file, or an image. The field of the image has no capture. */
export function AgentSourceFields({ values, errors, onChange }: AgentSourceFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Source type">
        <Tiles
          ariaLabel="Source type"
          columns={2}
          value={values.type}
          items={SOURCE_TILES}
          onChange={({ detail }) => onChange({ type: detail.value as AgentSourceType })}
        />
      </FormField>
      {values.type === 'CONTAINER' ? (
        <SpaceBetween size="l">
          <Alert type="info">
            The emulator starts no containers. It keeps an agent with an image, but the agent cannot
            answer.
          </Alert>
          <ContainerImageField
            value={values.containerUri}
            onChange={(containerUri) => onChange({ containerUri })}
            errorText={errors?.containerUri}
          />
        </SpaceBetween>
      ) : (
        <CodeFields values={values} errors={errors} onChange={onChange} />
      )}
    </SpaceBetween>
  );
}
