import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../../api/client';
import { useBuckets } from '../../../../api/queries';
import { cloudwatchPaths } from '../../../cloudwatch/cloudwatch-paths';
import { useLogGroups } from '../../../cloudwatch/logs/logs-queries';
import { lookupStatusProps } from '../../../ec2/components/network-select-status';
import { s3Paths } from '../../../s3/s3-paths';
import type { LogDestination } from '../security-types';
import { DESTINATION_LABELS, toLogGroupDestinationArn } from './log-destination';

interface ResourceSelectProps {
  label: string;
  /** What the list holds, for its button and its texts, for example "log groups". */
  resources: string;
  lookup: UseQueryResult<unknown, ApiError>;
  options: { value: string; label: string }[];
  arn: string;
  createHref: string;
  errorText?: string;
  onChange: (arn: string) => void;
}

function ResourceSelect({
  label,
  resources,
  lookup,
  options,
  arn,
  createHref,
  errorText,
  onChange,
}: ResourceSelectProps) {
  // A destination that was deleted, or that a policy hides, is still the saved one
  const selected = arn ? { value: arn, label: arn } : null;
  return (
    <FormField
      label={label}
      errorText={errorText}
      secondaryControl={
        <SpaceBetween direction="horizontal" size="xs">
          <Button
            formAction="none"
            iconName="refresh"
            ariaLabel={`Refresh ${resources}`}
            loading={lookup.isFetching}
            onClick={() => void lookup.refetch()}
          />
          <Button
            href={createHref}
            target="_blank"
            iconName="external"
            iconAlign="right"
            ariaLabel={`Create a ${label}`}
          >
            Create
          </Button>
        </SpaceBetween>
      }
    >
      <Select
        options={options}
        selectedOption={options.find((option) => option.value === arn) ?? selected}
        placeholder={`Choose a ${label}`}
        empty={`No ${resources}`}
        filteringType="auto"
        filteringPlaceholder={`Find ${resources}`}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
        {...lookupStatusProps(lookup, `Loading ${resources}`)}
      />
    </FormField>
  );
}

interface DestinationFieldProps {
  arn: string;
  errorText?: string;
  onChange: (arn: string) => void;
}

function LogGroupField(props: DestinationFieldProps) {
  const logGroups = useLogGroups();
  return (
    <ResourceSelect
      {...props}
      label={DESTINATION_LABELS.LOG_GROUP}
      resources="log groups"
      lookup={logGroups}
      options={(logGroups.data ?? []).map(({ arn, name }) => ({
        value: toLogGroupDestinationArn(arn),
        label: name,
      }))}
      createHref={cloudwatchPaths.createLogGroup}
    />
  );
}

function BucketField(props: DestinationFieldProps) {
  const buckets = useBuckets();
  return (
    <ResourceSelect
      {...props}
      label={DESTINATION_LABELS.S3_BUCKET}
      resources="buckets"
      lookup={buckets}
      options={(buckets.data ?? []).map(({ arn, name }) => ({ value: arn, label: name }))}
      createHref={s3Paths.createBucket}
    />
  );
}

interface LogDestinationFieldProps {
  destination: LogDestination;
  errorText?: string;
  onChange: (arn: string) => void;
}

/** The resource that receives the logs, by the type of the destination. */
export function LogDestinationField({
  destination,
  errorText,
  onChange,
}: LogDestinationFieldProps) {
  const fieldProps = { arn: destination.arn, errorText, onChange };
  if (destination.type === 'LOG_GROUP') return <LogGroupField {...fieldProps} />;
  if (destination.type === 'S3_BUCKET') return <BucketField {...fieldProps} />;
  return (
    <FormField
      label={DESTINATION_LABELS.FIREHOSE_STREAM}
      description="The ARN of an existing stream. Playground has no Amazon Data Firehose pages."
      errorText={errorText}
    >
      <Input
        value={destination.arn}
        placeholder="arn:aws:firehose:us-east-1:000000000000:deliverystream/my-stream"
        onChange={({ detail }) => onChange(detail.value.trim())}
      />
    </FormField>
  );
}
