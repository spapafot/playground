import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { KmsKeyField } from '../../../components/KmsKeyField';
import { COMPRESSION_LABELS } from '../firehose-format';
import type { Compression } from '../firehose-types';
import { NumberField } from './NumberField';
import type { BufferLimits, S3DeliveryErrors, S3DeliveryValues } from './s3-delivery-values';

const COMPRESSION_ITEMS = (Object.keys(COMPRESSION_LABELS) as Compression[]).map((value) => ({
  value,
  label: COMPRESSION_LABELS[value],
}));

interface DeliveryOptionsSectionProps {
  title: string;
  values: S3DeliveryValues;
  errors: S3DeliveryErrors;
  limits: BufferLimits;
  recommendedSize: string;
  /** Shown above the buffer size. */
  note?: string;
  /** The error of a field in `children`, which opens the section too. */
  hasOtherError?: boolean;
  /** More fields, after the compression. */
  children?: ReactNode;
  onChange: (changes: Partial<S3DeliveryValues>) => void;
}

/** The part of a delivery to Amazon S3 that is closed at first. An error opens it. */
export function DeliveryOptionsSection({
  title,
  values,
  errors,
  limits,
  recommendedSize,
  note,
  hasOtherError = false,
  children,
  onChange,
}: DeliveryOptionsSectionProps) {
  const [isOpen, setIsOpen] = useState(false);
  const hasError = Boolean(
    errors.bufferSizeMb ?? errors.bufferIntervalSeconds ?? errors.kmsKeyArn ?? hasOtherError,
  );

  return (
    <ExpandableSection
      headerText={title}
      headerDescription="The fields below are pre-populated with the recommended default values for S3."
      expanded={isOpen || hasError}
      onChange={({ detail }) => setIsOpen(detail.expanded)}
    >
      <SpaceBetween size="l">
        <div>
          <Box variant="awsui-key-label">S3 buffer hints</Box>
          <Box variant="small" color="text-body-secondary">
            Amazon Data Firehose buffers incoming records before delivering them to your S3 bucket.
            Record delivery is triggered once the value of either of the specified buffering hints
            is reached.
          </Box>
        </div>
        {note && <Alert type="info">{note}</Alert>}
        <NumberField
          label="Buffer size"
          description="The higher buffer size may be lower in cost with higher latency. The lower buffer size will be faster in delivery with higher cost and less latency."
          unit="MiB"
          range={limits.size}
          recommended={recommendedSize}
          value={values.bufferSizeMb}
          errorText={errors.bufferSizeMb}
          onChange={(bufferSizeMb) => onChange({ bufferSizeMb })}
        />
        <NumberField
          label="Buffer interval"
          description="The higher interval allows more time to collect data and the size of data may be bigger. The lower interval sends the data more frequently and may be more advantageous when looking at shorter cycles of data activity."
          unit="seconds"
          range={limits.interval}
          recommended="300"
          value={values.bufferIntervalSeconds}
          errorText={errors.bufferIntervalSeconds}
          onChange={(bufferIntervalSeconds) => onChange({ bufferIntervalSeconds })}
        />
        <FormField
          label="Compression for data records"
          description="Amazon Data Firehose can compress records before delivering them to your S3 bucket."
          stretch
        >
          <RadioGroup
            value={values.compression}
            items={COMPRESSION_ITEMS}
            onChange={({ detail }) => onChange({ compression: detail.value as Compression })}
          />
        </FormField>
        {children}
        <FormField
          label="Encryption for data records"
          info={<InfoLink topic="Encryption for data records" />}
          description="Record gets encrypted in the S3 bucket using an AWS Key Management Service (KMS) key."
          stretch
        >
          <RadioGroup
            value={values.usesKmsKey ? 'kms' : 'bucket'}
            items={[
              {
                value: 'bucket',
                label: 'Use the encryption setting of the S3 bucket',
                description:
                  'Default encryption for S3 bucket is server-side encryption with Amazon S3 managed keys (SSE-S3).',
              },
              {
                value: 'kms',
                label: 'Use SSE-KMS',
                description: 'Server-side encryption with AWS Key Management Service (KMS) keys.',
              },
            ]}
            onChange={({ detail }) => onChange({ usesKmsKey: detail.value === 'kms' })}
          />
        </FormField>
        {values.usesKmsKey && (
          <KmsKeyField
            value={values.kmsKeyArn}
            description="Choose a key or enter its ARN."
            errorText={errors.kmsKeyArn}
            onChange={(kmsKeyArn) => onChange({ kmsKeyArn })}
          />
        )}
      </SpaceBetween>
    </ExpandableSection>
  );
}
