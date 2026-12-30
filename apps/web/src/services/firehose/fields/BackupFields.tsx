import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { BACKUP_MODE_LABELS } from '../firehose-format';
import type { BackupMode } from '../firehose-types';
import type { BackupValues } from './backup-values';
import { BucketField } from './BucketField';
import { DeliveryOptionsSection } from './DeliveryOptionsSection';
import { PrefixField } from './PrefixField';
import { BACKUP_LIMITS, DEFAULT_BUFFER_SIZE, type S3DeliveryErrors } from './s3-delivery-values';

const S3_MODES: readonly BackupMode[] = ['Disabled', 'Enabled'];
const HTTP_MODES: readonly BackupMode[] = ['FailedDataOnly', 'AllData'];
const BACKUP_STAYS = 'Firehose cannot turn off a backup once it is enabled.';

interface BackupFieldsProps {
  values: BackupValues;
  errors: S3DeliveryErrors;
  isHttpEndpoint: boolean;
  /** For an edit: whether the stream has a backup already. */
  isStored?: boolean;
  onChange: (changes: Partial<BackupValues>) => void;
}

export function BackupFields({
  values,
  errors,
  isHttpEndpoint,
  isStored = false,
  onChange,
}: BackupFieldsProps) {
  const modes = isHttpEndpoint ? HTTP_MODES : S3_MODES;
  return (
    <SpaceBetween size="l">
      <FormField label="Source record backup in Amazon S3" stretch>
        <RadioGroup
          value={values.mode}
          items={modes.map((mode) => {
            const isFixed = isStored && mode === 'Disabled';
            return {
              value: mode,
              label: BACKUP_MODE_LABELS[mode],
              disabled: isFixed,
              description: isFixed ? BACKUP_STAYS : undefined,
            };
          })}
          onChange={({ detail }) => onChange({ mode: detail.value as BackupMode })}
        />
      </FormField>
      {values.mode !== 'Disabled' && (
        <SpaceBetween size="l">
          <BucketField
            label="S3 backup bucket"
            value={values.bucketUri}
            errorText={errors.bucketUri}
            onChange={(bucketUri) => onChange({ bucketUri })}
          />
          <PrefixField
            label="S3 backup bucket prefix"
            description='By default, Amazon Data Firehose appends the prefix "YYYY/MM/dd/HH" (in UTC) to the data it delivers to Amazon S3. You can override this default by specifying a custom prefix.'
            value={values.prefix}
            errorText={errors.prefix}
            onChange={(prefix) => onChange({ prefix })}
          />
          <PrefixField
            label="S3 backup bucket error output prefix"
            description={
              isHttpEndpoint
                ? 'The records that the endpoint did not take go below this prefix.'
                : 'You can specify an S3 bucket error output prefix to be used in error conditions.'
            }
            value={values.errorPrefix}
            errorText={errors.errorPrefix}
            onChange={(errorPrefix) => onChange({ errorPrefix })}
          />
          <DeliveryOptionsSection
            title="Buffer hints, compression and encryption for the backup"
            values={values}
            errors={errors}
            limits={BACKUP_LIMITS}
            recommendedSize={DEFAULT_BUFFER_SIZE}
            onChange={onChange}
          />
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}
