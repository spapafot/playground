import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';
import { useState } from 'react';

import { ResourceArnField } from '../../components/ResourceArnField';
import { resourceName } from '../../resource-links';
import { OptionalLabel } from '../OptionalLabel';
import type { SourceFormProps } from './source-form';
import { permissionNote, SourceFormFrame } from './SourceFormFrame';

const BUCKET_ARN_PREFIX = 'arn:aws:s3:::';
const ALL_CREATE_EVENTS = { value: 's3:ObjectCreated:*', label: 'All object create events' };
const EVENT_OPTIONS: MultiselectProps.Options = [
  ALL_CREATE_EVENTS,
  { value: 's3:ObjectCreated:Put', label: 'PUT' },
  { value: 's3:ObjectCreated:Post', label: 'POST' },
  { value: 's3:ObjectCreated:Copy', label: 'COPY' },
  { value: 's3:ObjectCreated:CompleteMultipartUpload', label: 'Multipart upload completed' },
  { value: 's3:ObjectRemoved:*', label: 'All object delete events' },
  { value: 's3:ObjectRemoved:Delete', label: 'Permanently deleted' },
  { value: 's3:ObjectRemoved:DeleteMarkerCreated', label: 'Delete marker created' },
];

export function S3SourceForm({ onSubmit }: SourceFormProps) {
  const [bucketArn, setBucketArn] = useState('');
  const [events, setEvents] = useState<MultiselectProps.Options>([ALL_CREATE_EVENTS]);
  const [prefix, setPrefix] = useState('');
  const [suffix, setSuffix] = useState('');
  const [isAcknowledged, setIsAcknowledged] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const hasBucket = bucketArn.startsWith(BUCKET_ARN_PREFIX);

  function submit(): void {
    setIsSubmitted(true);
    if (!hasBucket || events.length === 0 || !isAcknowledged) return;
    const input = {
      source: 's3' as const,
      bucketArn,
      events: events.flatMap(({ value }) => value ?? []),
      prefix: prefix || undefined,
      suffix: suffix || undefined,
    };
    onSubmit({ kind: 'push', input }, resourceName(bucketArn));
  }

  return (
    <SourceFormFrame note={permissionNote('Amazon S3')} onSubmit={submit}>
      <ResourceArnField
        type="buckets"
        label="Bucket"
        description="Choose or enter the ARN of an S3 bucket that serves as the event source."
        errorText={isSubmitted && !hasBucket ? 'Enter the ARN of an S3 bucket.' : undefined}
        value={bucketArn}
        onChange={setBucketArn}
      />
      <FormField
        label="Event types"
        description="Select the events that you want to have trigger the Lambda function. Two triggers of one bucket cannot have overlapping event types, prefixes and suffixes."
        errorText={isSubmitted && events.length === 0 ? 'Choose an event type.' : undefined}
      >
        <Multiselect
          selectedOptions={events}
          options={EVENT_OPTIONS}
          ariaLabel="Event types"
          placeholder="Choose event types"
          deselectAriaLabel={({ label }) => `Remove ${label}`}
          onChange={({ detail }) => setEvents(detail.selectedOptions)}
        />
      </FormField>
      <FormField
        label={<OptionalLabel text="Prefix" />}
        description="Limit the notifications to objects with keys that start with these characters."
      >
        <Input
          value={prefix}
          ariaLabel="Prefix"
          placeholder="e.g. images/"
          onChange={({ detail }) => setPrefix(detail.value)}
        />
      </FormField>
      <FormField
        label={<OptionalLabel text="Suffix" />}
        description="Limit the notifications to objects with keys that end with these characters."
      >
        <Input
          value={suffix}
          ariaLabel="Suffix"
          placeholder="e.g. .jpg"
          onChange={({ detail }) => setSuffix(detail.value)}
        />
      </FormField>
      <FormField
        label="Recursive invocation"
        description="If your function writes objects to an S3 bucket, use different buckets for input and output. Writing to the same bucket can make the function invoke itself again and again."
        errorText={isSubmitted && !isAcknowledged ? 'Select the check box to continue.' : undefined}
      >
        <Checkbox
          checked={isAcknowledged}
          onChange={({ detail }) => setIsAcknowledged(detail.checked)}
        >
          I acknowledge that using the same S3 bucket for both input and output is not recommended.
        </Checkbox>
      </FormField>
    </SourceFormFrame>
  );
}
