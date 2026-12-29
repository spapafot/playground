import Autosuggest from '@cloudscape-design/components/autosuggest';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useBuckets } from '../../../api/queries';
import { ServiceRoleField } from '../../../components/ServiceRoleField';
import type { FlowLogDestinationType, FlowLogDraft, FlowLogErrors } from './flow-log-form';
import { formatFileFormat } from './flow-log-format';
import type { FlowLogFileFormat } from './flow-logs-api';
import { useLogGroups } from './flow-logs-queries';

const FLOW_LOGS_PRINCIPAL = 'vpc-flow-logs.amazonaws.com';

const DESTINATION_ITEMS: Array<{ value: FlowLogDestinationType; label: string }> = [
  { value: 'cloud-watch-logs', label: 'Send to CloudWatch Logs' },
  { value: 's3', label: 'Send to an Amazon S3 bucket' },
];

const FILE_FORMAT_ITEMS = (['plain-text', 'parquet'] satisfies FlowLogFileFormat[]).map(
  (value) => ({ value, label: formatFileFormat(value) }),
);

interface FlowLogDestinationFieldsProps {
  draft: FlowLogDraft;
  errors: FlowLogErrors;
  /** The name a new role starts with. */
  defaultRoleName: string;
  onChange: (changes: Partial<FlowLogDraft>) => void;
}

function CloudWatchLogsFields({
  draft,
  errors,
  defaultRoleName,
  onChange,
}: FlowLogDestinationFieldsProps) {
  const logGroups = useLogGroups();
  return (
    <SpaceBetween size="l">
      <FormField
        label="Destination log group"
        description="Choose a log group, or enter a name to create one."
        errorText={errors.logGroupName}
      >
        <Autosuggest
          value={draft.logGroupName}
          ariaLabel="Destination log group"
          placeholder="/vpc/flow-logs"
          options={(logGroups.data ?? []).map(({ name }) => ({ value: name }))}
          statusType={logGroups.isPending ? 'loading' : logGroups.error ? 'error' : 'finished'}
          loadingText="Loading log groups"
          errorText="The log groups could not be loaded."
          empty="No log groups"
          enteredTextLabel={(text) => `Use: "${text}"`}
          onChange={({ detail }) => onChange({ logGroupName: detail.value })}
        />
      </FormField>
      <ServiceRoleField
        value={draft.role}
        serviceId="vpc"
        servicePrincipal={FLOW_LOGS_PRINCIPAL}
        defaultRoleName={defaultRoleName}
        errorText={errors.role}
        onChange={(role) => onChange({ role })}
      />
    </SpaceBetween>
  );
}

function S3Fields({
  draft,
  errors,
  onChange,
}: Omit<FlowLogDestinationFieldsProps, 'defaultRoleName'>) {
  const buckets = useBuckets();
  return (
    <SpaceBetween size="l">
      <FormField
        label="S3 bucket ARN"
        description="Add a folder to the ARN to keep the log files apart, such as arn:aws:s3:::my-bucket/folder/. A policy that lets the log files in is added to the bucket."
        errorText={errors.bucketArn}
      >
        <Autosuggest
          value={draft.bucketArn}
          ariaLabel="S3 bucket ARN"
          placeholder="arn:aws:s3:::my-bucket/folder/"
          options={(buckets.data ?? []).map(({ name }) => ({ value: `arn:aws:s3:::${name}` }))}
          statusType={buckets.isPending ? 'loading' : buckets.error ? 'error' : 'finished'}
          loadingText="Loading buckets"
          errorText="The buckets could not be loaded."
          empty="No buckets"
          enteredTextLabel={(text) => `Use: "${text}"`}
          onChange={({ detail }) => onChange({ bucketArn: detail.value })}
        />
      </FormField>
      <FormField
        label="Log file format"
        description="Parquet stores the records by column, which is faster to query and takes less space than text."
      >
        <RadioGroup
          value={draft.fileFormat}
          items={FILE_FORMAT_ITEMS}
          onChange={({ detail }) => onChange({ fileFormat: detail.value as FlowLogFileFormat })}
        />
      </FormField>
      <Checkbox
        checked={draft.hiveCompatiblePartitions}
        description="Puts the log files under prefixes such as year=2026/month=01 that Hive-compatible tools read as partitions."
        onChange={({ detail }) => onChange({ hiveCompatiblePartitions: detail.checked })}
      >
        Hive-compatible S3 prefix
      </Checkbox>
      <Checkbox
        checked={draft.perHourPartition}
        description="Starts a new prefix every hour. Otherwise there is one for each day."
        onChange={({ detail }) => onChange({ perHourPartition: detail.checked })}
      >
        Partition logs by hour
      </Checkbox>
    </SpaceBetween>
  );
}

/** "Destination" and the fields that belong to the chosen one. */
export function FlowLogDestinationFields({
  defaultRoleName,
  ...fieldProps
}: FlowLogDestinationFieldsProps) {
  const { draft, onChange } = fieldProps;
  return (
    <SpaceBetween size="l">
      <FormField label="Destination" description="The destination of the flow log data.">
        <RadioGroup
          value={draft.destinationType}
          items={DESTINATION_ITEMS}
          onChange={({ detail }) =>
            onChange({ destinationType: detail.value as FlowLogDestinationType })
          }
        />
      </FormField>
      {draft.destinationType === 's3' ? (
        <S3Fields {...fieldProps} />
      ) : (
        <CloudWatchLogsFields {...fieldProps} defaultRoleName={defaultRoleName} />
      )}
    </SpaceBetween>
  );
}
