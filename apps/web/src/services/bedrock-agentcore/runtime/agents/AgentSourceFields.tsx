import Alert from '@cloudscape-design/components/alert';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup, { type RadioGroupProps } from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { DEFAULT_REGION } from '../../../../config';
import { CODE_RUNTIMES, formatCodeRuntime } from '../runtime-format';
import {
  type AgentSourceErrors,
  type AgentSourceType,
  type AgentSourceValues,
  type CodeOrigin,
} from './agent-source';
import { CodeLocationFields } from './CodeLocationFields';
import { ContainerImageField } from './ContainerImageField';
import { UploadFields } from './UploadFields';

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

/** What an agent runs: a .zip file, or an image. */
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
