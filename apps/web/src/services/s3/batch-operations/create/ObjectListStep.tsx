import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { BucketSelect } from '../../shared/BucketSelect';
import type { BatchJobForm, BatchJobStepProps } from './batch-job-form';

function GeneratedListFields({ form, errors, onChange }: BatchJobStepProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="S3 lists the objects of the source bucket that match every filter. The emulator lists up to 1,000 objects."
        >
          Object list
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Source bucket" errorText={errors.sourceBucket}>
          <BucketSelect
            value={form.sourceBucket}
            onChange={(sourceBucket) => onChange({ sourceBucket })}
            ariaLabel="Source bucket"
          />
        </FormField>
        <FormField
          label={
            <>
              Object key prefix - <i>optional</i>
            </>
          }
        >
          <Input
            value={form.keyPrefix}
            placeholder="logs/"
            ariaLabel="Object key prefix"
            onChange={({ detail }) => onChange({ keyPrefix: detail.value })}
          />
        </FormField>
        <FormField
          label={
            <>
              Object key suffix - <i>optional</i>
            </>
          }
        >
          <Input
            value={form.keySuffix}
            placeholder=".txt"
            ariaLabel="Object key suffix"
            onChange={({ detail }) => onChange({ keySuffix: detail.value })}
          />
        </FormField>
        <FormField
          label={
            <>
              Object key substring - <i>optional</i>
            </>
          }
        >
          <Input
            value={form.keySubstring}
            ariaLabel="Object key substring"
            onChange={({ detail }) => onChange({ keySubstring: detail.value })}
          />
        </FormField>
        <Checkbox
          checked={form.savesObjectList}
          onChange={({ detail }) => onChange({ savesObjectList: detail.checked })}
        >
          Save generated object list
        </Checkbox>
        {form.savesObjectList && (
          <FormField label="Object list destination" errorText={errors.objectListBucket}>
            <BucketSelect
              value={form.objectListBucket}
              onChange={(objectListBucket) => onChange({ objectListBucket })}
              ariaLabel="Object list destination"
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}

function CsvManifestFields({ form, errors, onChange }: BatchJobStepProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="A CSV object without a header row. Each row names a bucket and a URL-encoded object key."
        >
          Manifest
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Manifest object" errorText={errors.manifestUri}>
          <Input
            value={form.manifestUri}
            placeholder="s3://bucket/manifest.csv"
            onChange={({ detail }) => onChange({ manifestUri: detail.value })}
          />
        </FormField>
        <Checkbox
          checked={form.hasVersionIds}
          description="The third column of each row holds the version ID."
          onChange={({ detail }) => onChange({ hasVersionIds: detail.checked })}
        >
          Manifest includes version IDs
        </Checkbox>
      </SpaceBetween>
    </Container>
  );
}

export function ObjectListStep(props: BatchJobStepProps) {
  const { form, onChange } = props;
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Object list source</Header>}>
        <Tiles
          ariaLabel="Object list source"
          value={form.manifestSource}
          onChange={({ detail }) =>
            onChange({ manifestSource: detail.value as BatchJobForm['manifestSource'] })
          }
          items={[
            {
              value: 'generated',
              label: 'Generate an object list based on a prefix filter',
              description: 'S3 creates the list from a source bucket when the job is created.',
            },
            {
              value: 'csv',
              label: 'Use an existing manifest file (CSV)',
              description: 'The job reads the objects from a CSV object you created.',
            },
          ]}
        />
      </Container>
      {form.manifestSource === 'generated' ? (
        <GeneratedListFields {...props} />
      ) : (
        <CsvManifestFields {...props} />
      )}
    </SpaceBetween>
  );
}
