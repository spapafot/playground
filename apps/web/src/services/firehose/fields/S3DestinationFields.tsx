import Alert from '@cloudscape-design/components/alert';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { listTimeZones } from '../../eventbridge/scheduler/time-zones';
import { BucketField } from './BucketField';
import { DeliveryOptionsSection } from './DeliveryOptionsSection';
import { limitsOf, type S3DestinationErrors, type S3DestinationValues } from './destination-values';
import { EnabledField } from './EnabledField';
import { NumberField } from './NumberField';
import { DEFAULT_RETRY_SECONDS, RETRY_RANGE } from './number-range';
import { PartitioningFields } from './PartitioningFields';
import { PrefixField } from './PrefixField';
import {
  DEFAULT_BUFFER_SIZE,
  ERROR_TYPE_EXPRESSION,
  MAX_PREFIX_LENGTH,
  PARTITIONED_BUFFER_SIZE,
} from './s3-delivery-values';

const PARTITIONING_IS_FIXED =
  'You can enable dynamic partitioning only when you create a new Firehose stream. You cannot enable dynamic partitioning for an existing Firehose stream.';
const PARTITIONING_STAYS =
  'Once a Firehose stream is created with dynamic partitioning, you cannot disable it.';
const PREFIX_DESCRIPTION =
  'By default, Amazon Data Firehose appends the prefix "YYYY/MM/dd/HH" (in UTC) to the data it delivers to Amazon S3. You can override this default by specifying a custom prefix that includes expressions that are evaluated at runtime.';
const PARTITIONED_PREFIX_DESCRIPTION =
  'For dynamic partitioning, you must use the following expression format in your S3 bucket prefix: !{namespace:value}, where namespace can be either partitionKeyFromQuery or partitionKeyFromLambda, or both. If you are using inline parsing to create the partitioning keys for your source data, you must specify an S3 bucket prefix value that consists of expressions specified in the following format: "!{partitionKeyFromQuery:keyID}". If you are using an AWS Lambda function to create partitioning keys for your source data, you must specify an S3 bucket prefix value that consists of expressions specified in the following format: "!{partitionKeyFromLambda:keyID}".';
const ERROR_PREFIX_DESCRIPTION =
  'You can specify an S3 bucket error output prefix to be used in error conditions. This prefix can include expressions for Amazon Data Firehose to evaluate at runtime.';

const TIME_ZONES = listTimeZones().map((zone) => ({ value: zone, label: zone }));

interface S3DestinationFieldsProps {
  values: S3DestinationValues;
  errors: S3DestinationErrors;
  /** Partitioning is chosen when a stream is created, and stays then. */
  isNew: boolean;
  onChange: (changes: Partial<S3DestinationValues>) => void;
}

function PartitioningChoice({ values, errors, isNew, onChange }: S3DestinationFieldsProps) {
  const fixedReason = values.isPartitioned ? PARTITIONING_STAYS : PARTITIONING_IS_FIXED;

  function choose(isPartitioned: boolean): void {
    // The console proposes another buffer size with partitioning. A typed one stays
    const [proposed, next] = isPartitioned
      ? [DEFAULT_BUFFER_SIZE, PARTITIONED_BUFFER_SIZE]
      : [PARTITIONED_BUFFER_SIZE, DEFAULT_BUFFER_SIZE];
    onChange({ isPartitioned, ...(values.bufferSizeMb === proposed && { bufferSizeMb: next }) });
  }

  return (
    <SpaceBetween size="l">
      <EnabledField
        label="Dynamic partitioning"
        info={<InfoLink topic="Dynamic partitioning" />}
        description="Dynamic partitioning enables you to create targeted data sets by partitioning streaming S3 data based on partitioning keys. You can partition your source data with inline parsing and/or the specified AWS Lambda function. You can enable dynamic partitioning only when you create a new Firehose stream. You cannot enable dynamic partitioning for an existing Firehose stream."
        value={values.isPartitioned}
        fixedReason={isNew ? undefined : fixedReason}
        onChange={choose}
      />
      {isNew && values.isPartitioned && (
        <Alert type="info">
          You are choosing to enable dynamic partitioning for this Firehose stream. Once this
          Firehose stream is created, you will not be able to disable dynamic partitioning for this
          Firehose stream.
        </Alert>
      )}
      {values.isPartitioned && (
        <PartitioningFields values={values} errors={errors} onChange={onChange} />
      )}
    </SpaceBetween>
  );
}

function PrefixFields({ values, errors, onChange }: Omit<S3DestinationFieldsProps, 'isNew'>) {
  const { isPartitioned } = values;
  return (
    <SpaceBetween size="l">
      <PrefixField
        label="S3 bucket prefix"
        isOptional={!isPartitioned}
        description={isPartitioned ? PARTITIONED_PREFIX_DESCRIPTION : PREFIX_DESCRIPTION}
        constraintText={`You can repeat the same keys in your S3 bucket prefix. Maximum S3 bucket prefix characters: ${MAX_PREFIX_LENGTH}.`}
        placeholder={
          isPartitioned
            ? 'Enter partitionKeyFromLambda:keyID and/or partitionKeyFromQuery:keyID'
            : undefined
        }
        value={values.prefix}
        errorText={errors.prefix}
        onChange={(prefix) => onChange({ prefix })}
      />
      <PrefixField
        label="S3 bucket error output prefix"
        isOptional={!isPartitioned}
        description={ERROR_PREFIX_DESCRIPTION}
        constraintText={`Needed when the bucket prefix has expressions. It then has to contain ${ERROR_TYPE_EXPRESSION}.`}
        value={values.errorPrefix}
        errorText={errors.errorPrefix}
        onChange={(errorPrefix) => onChange({ errorPrefix })}
      />
      <FormField
        label="S3 bucket and S3 error output prefix time zone"
        info={<InfoLink topic="S3 prefix time zone" />}
        description="Choose a time zone that you want to use for date and time in S3 prefixes"
      >
        <Select
          selectedOption={{ value: values.timeZone, label: values.timeZone }}
          options={TIME_ZONES}
          filteringType="auto"
          onChange={({ detail }) =>
            onChange({ timeZone: detail.selectedOption.value ?? values.timeZone })
          }
        />
      </FormField>
    </SpaceBetween>
  );
}

export function S3DestinationFields({ values, errors, isNew, onChange }: S3DestinationFieldsProps) {
  const { isPartitioned } = values;
  return (
    <SpaceBetween size="l">
      <BucketField
        label="S3 bucket"
        value={values.bucketUri}
        errorText={errors.bucketUri}
        onChange={(bucketUri) => onChange({ bucketUri })}
      />
      <EnabledField
        label="New line delimiter"
        description="You can configure your Firehose stream to add a new line delimiter between records in objects that are delivered to Amazon S3."
        value={values.newLineDelimiter}
        onChange={(newLineDelimiter) => onChange({ newLineDelimiter })}
      />
      <PartitioningChoice values={values} errors={errors} isNew={isNew} onChange={onChange} />
      <PrefixFields values={values} errors={errors} onChange={onChange} />
      {isPartitioned && (
        <NumberField
          label="Retry duration"
          description="Specify the retry duration to send partitioned data to S3."
          unit="seconds"
          range={RETRY_RANGE}
          recommended={DEFAULT_RETRY_SECONDS}
          value={values.retrySeconds}
          errorText={errors.retrySeconds}
          onChange={(retrySeconds) => onChange({ retrySeconds })}
        />
      )}
      <DeliveryOptionsSection
        title="Buffer hints, compression, file extension and encryption"
        values={values}
        errors={errors}
        limits={limitsOf(values)}
        recommendedSize={isPartitioned ? PARTITIONED_BUFFER_SIZE : DEFAULT_BUFFER_SIZE}
        note={
          isPartitioned
            ? 'For Firehose streams with dynamic partitioning enabled, we recommend a buffer size of 128 MiB for optimized processing of data.'
            : undefined
        }
        hasOtherError={errors.fileExtension !== undefined}
        onChange={onChange}
      >
        <SpaceBetween size="s">
          <FormField
            label={
              <>
                File extension format - <i>optional</i>
              </>
            }
            description="Enter the full extension format. If you want to add 'gzip file extension' for your 'json' files, enter '.json.gz'"
            constraintText="File extension must start with a period and may only contain allowed characters: 0-9a-z!-_.*'(). File extension cannot exceed 128 characters."
            errorText={errors.fileExtension}
          >
            <Input
              value={values.fileExtension}
              placeholder="Enter a file extension (for example, .json, .zip, .json.gz)"
              spellcheck={false}
              onChange={({ detail }) => onChange({ fileExtension: detail.value })}
            />
          </FormField>
          <Alert type="warning">
            If you specify a file extension, it will override the default file extension that Amazon
            Data Firehose adds when compression is enabled.
          </Alert>
        </SpaceBetween>
      </DeliveryOptionsSection>
    </SpaceBetween>
  );
}
