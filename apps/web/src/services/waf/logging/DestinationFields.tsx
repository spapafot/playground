import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import type { SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { useBuckets } from '../../../api/queries';
import { DialogError } from '../../../components/DialogError';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { useLogGroups } from '../../cloudwatch/logs/logs-queries';
import { firehosePaths } from '../../firehose/firehose-paths';
import { s3Paths } from '../../s3/s3-paths';
import { ValueSelect } from '../components/ValueSelect';
import { useFirehoseDestinations } from '../waf-queries';
import {
  DESTINATION_TYPE_LABELS,
  destinationNameOf,
  type DestinationType,
  LOG_NAME_PREFIX,
} from './logging-draft';

const TYPE_OPTIONS: SelectProps.Option[] = Object.entries(DESTINATION_TYPE_LABELS).map(
  ([value, label]) => ({ value, label }),
);

interface DestinationSelectProps {
  arn: string;
  errorText: string | undefined;
  onChange: (arn: string) => void;
}

interface NamedSelectProps extends DestinationSelectProps {
  label: string;
  description: string;
  /** In lower case, for example "log groups". */
  resources: string;
  lookup: UseQueryResult<unknown, ApiError>;
  options: { value: string; label: string; disabled?: boolean; description?: string }[];
  createHref: string;
}

function NamedSelect({
  arn,
  label,
  description,
  resources,
  lookup,
  options,
  createHref,
  errorText,
  onChange,
}: NamedSelectProps) {
  const usable = options.filter((option) => option.label.startsWith(LOG_NAME_PREFIX));
  const isListed = usable.some(({ value }) => value === arn);
  // A destination that was deleted is still the stored one
  const stored = arn && !isListed ? [{ value: arn, label: destinationNameOf(arn) }] : [];
  return (
    <SpaceBetween size="s">
      <ValueSelect
        label={label}
        description={description}
        value={arn}
        options={[...stored, ...usable]}
        placeholder={`Choose from the ${resources}`}
        hasSearch
        statusType={lookup.isPending ? 'loading' : 'finished'}
        loadingText={`Loading ${resources}`}
        empty={`No ${resources} begin with ${LOG_NAME_PREFIX}`}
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
            <Button href={createHref} target="_blank" iconName="external" iconAlign="right">
              Create new
            </Button>
          </SpaceBetween>
        }
        onChange={onChange}
      />
      {lookup.error && (
        <DialogError
          error={{
            type: 'error',
            header: `Failed to load the ${resources}`,
            content: lookup.error.message,
          }}
        />
      )}
    </SpaceBetween>
  );
}

function LogGroupSelect(props: DestinationSelectProps) {
  const logGroups = useLogGroups();
  return (
    <NamedSelect
      {...props}
      label="Amazon CloudWatch Logs log group"
      description={`Select a log group in your account that begins with '${LOG_NAME_PREFIX}' or create one in the Amazon CloudWatch console. You must use a log group that's associated with your account.`}
      resources="log groups"
      lookup={logGroups}
      options={(logGroups.data ?? []).map(({ arn, name }) => ({
        // CloudWatch Logs lists its ARNs with ":*" at the end
        value: arn.replace(/:\*$/, ''),
        label: name,
      }))}
      createHref={cloudwatchPaths.createLogGroup}
    />
  );
}

function BucketSelect(props: DestinationSelectProps) {
  const buckets = useBuckets();
  return (
    <NamedSelect
      {...props}
      label="Amazon S3 bucket"
      description={`Select a bucket whose name begins with '${LOG_NAME_PREFIX}' or create one in the Amazon S3 console.`}
      resources="buckets"
      lookup={buckets}
      options={(buckets.data ?? []).map(({ arn, name }) => ({ value: arn, label: name }))}
      createHref={s3Paths.createBucket}
    />
  );
}

/** Why a stream can't be chosen. */
function describeStreamStatus(status: string | null): string | undefined {
  switch (status) {
    case 'ACTIVE':
      return undefined;
    case 'CREATING':
      return 'Not active yet';
    case 'CREATING_FAILED':
      return 'Not active: its creation failed';
    case 'DELETING':
      return 'Being deleted';
    default:
      return 'Not active';
  }
}

function StreamSelect(props: DestinationSelectProps) {
  const streams = useFirehoseDestinations();
  return (
    <NamedSelect
      {...props}
      label="Amazon Data Firehose stream"
      description={`Select a stream whose name begins with '${LOG_NAME_PREFIX}' or create one in the Amazon Data Firehose console.`}
      resources="streams"
      lookup={streams}
      options={(streams.data ?? []).map(({ arn, name, status }) => ({
        value: arn,
        label: name,
        disabled: status !== 'ACTIVE',
        description: describeStreamStatus(status),
      }))}
      createHref={firehosePaths.createStream}
    />
  );
}

const SELECTS: Readonly<Record<DestinationType, typeof LogGroupSelect>> = {
  logGroup: LogGroupSelect,
  bucket: BucketSelect,
  stream: StreamSelect,
};

interface DestinationFieldsProps {
  type: DestinationType;
  arn: string;
  errorText: string | undefined;
  onChange: (changes: { destinationType?: DestinationType; destinationArn: string }) => void;
}

/** Where the logs go. */
export function DestinationFields({ type, arn, errorText, onChange }: DestinationFieldsProps) {
  const DestinationSelect = SELECTS[type];
  return (
    <Container header={<Header variant="h2">Logging destination</Header>}>
      <SpaceBetween size="l">
        <ValueSelect
          label="Logging destination type"
          value={type}
          options={TYPE_OPTIONS}
          onChange={(value) =>
            onChange({ destinationType: value as DestinationType, destinationArn: '' })
          }
        />
        <DestinationSelect
          arn={arn}
          errorText={errorText}
          onChange={(destinationArn) => onChange({ destinationArn })}
        />
      </SpaceBetween>
    </Container>
  );
}
