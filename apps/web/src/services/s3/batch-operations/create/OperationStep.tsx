import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { LambdaFunctionField } from '../../../../components/LambdaFunctionField';
import { TagsEditor } from '../../../../components/TagsEditor';
import { validateTags } from '../../../../utils/tags';
import type { BatchOperationInput } from '../batch-jobs-types';
import type { BatchJobStepProps } from './batch-job-form';
import { STORAGE_CLASS_OPTIONS } from './storage-class-options';

const MAX_OBJECT_TAGS = 10;

function CopySettings({ form, errors, onChange }: BatchJobStepProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Copy destination"
        description="A general purpose bucket, with an optional prefix that is put in front of each key."
        errorText={errors.targetUri}
      >
        <Input
          value={form.targetUri}
          placeholder="s3://bucket/prefix"
          onChange={({ detail }) => onChange({ targetUri: detail.value })}
        />
      </FormField>
      <FormField label="Storage class">
        <Select
          ariaLabel="Storage class"
          selectedOption={
            STORAGE_CLASS_OPTIONS.find((option) => option.value === form.storageClass) ?? null
          }
          options={STORAGE_CLASS_OPTIONS}
          onChange={({ detail }) => onChange({ storageClass: detail.selectedOption.value ?? '' })}
        />
      </FormField>
    </SpaceBetween>
  );
}

function ObjectTagsSettings({ form, errors, showErrors, onChange }: BatchJobStepProps) {
  return (
    <FormField
      label="Tags"
      description="The new tags replace every tag the objects have now."
      errorText={errors.objectTags}
      stretch
    >
      <TagsEditor
        tags={form.objectTags}
        keyErrors={showErrors ? validateTags(form.objectTags) : []}
        onChange={(objectTags) => onChange({ objectTags })}
        maxTags={MAX_OBJECT_TAGS}
      />
    </FormField>
  );
}

export function OperationStep(props: BatchJobStepProps) {
  const { form, errors, onChange } = props;
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header variant="h2" description="Only the operations that the emulator runs are listed.">
            Operation type
          </Header>
        }
      >
        <RadioGroup
          ariaLabel="Operation type"
          value={form.operation}
          onChange={({ detail }) =>
            onChange({ operation: detail.value as BatchOperationInput['type'] })
          }
          items={[
            {
              value: 'copy',
              label: 'Copy',
              description: 'Copies each object to the destination bucket.',
            },
            {
              value: 'invokeLambda',
              label: 'Invoke AWS Lambda function',
              description: 'Invokes a Lambda function for each object.',
            },
            {
              value: 'replaceTags',
              label: 'Replace all object tags',
              description: 'Replaces the tags of each object with the tags you enter.',
            },
            {
              value: 'deleteTags',
              label: 'Delete all object tags',
              description: 'Removes every tag of each object.',
            },
          ]}
        />
      </Container>
      {form.operation !== 'deleteTags' && (
        <Container header={<Header variant="h2">Operation settings</Header>}>
          {form.operation === 'copy' && <CopySettings {...props} />}
          {form.operation === 'replaceTags' && <ObjectTagsSettings {...props} />}
          {form.operation === 'invokeLambda' && (
            <LambdaFunctionField
              value={form.functionArn}
              onChange={(functionArn) => onChange({ functionArn })}
              description="Choose a function or enter its ARN. Batch Operations invokes it once for each object."
              placeholder="Enter function ARN"
              errorText={errors.functionArn}
            />
          )}
        </Container>
      )}
    </SpaceBetween>
  );
}
