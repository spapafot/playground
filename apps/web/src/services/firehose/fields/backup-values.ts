import { errorsOfChanges, type FieldTexts, keepStored } from '../../../utils/edited-form';
import { BACKUP_MODE_LABELS } from '../firehose-format';
import type { Backup, BackupMode } from '../firehose-types';
import {
  BACKUP_LIMITS,
  describeS3Delivery,
  findS3DeliveryErrors,
  NEW_S3_DELIVERY,
  S3_DELIVERY_ERROR_SOURCES,
  type S3DeliveryErrors,
  type S3DeliveryValues,
  toS3Delivery,
  toS3DeliveryValues,
} from './s3-delivery-values';

export interface BackupValues extends S3DeliveryValues {
  mode: BackupMode;
}

export function newBackup(mode: BackupMode): BackupValues {
  return { ...NEW_S3_DELIVERY, mode };
}

export function toBackupValues({ mode, settings }: Backup): BackupValues {
  return { ...(settings ? toS3DeliveryValues(settings) : NEW_S3_DELIVERY), mode };
}

/** Call it only for values without an error. */
export function toBackup(values: BackupValues): Backup {
  return {
    mode: values.mode,
    settings: values.mode === 'Disabled' ? null : toS3Delivery(values),
  };
}

/** The backup to save: what the user left alone stays as it is stored. */
export function toEditedBackup(stored: Backup, opened: BackupValues, values: BackupValues): Backup {
  return keepStored(stored, toBackup(opened), toBackup(values));
}

/** `opened` for an edit: a stored value that the user left alone is no error. */
export function findBackupErrors(values: BackupValues, opened?: BackupValues): S3DeliveryErrors {
  if (values.mode === 'Disabled') return {};
  // A backup that is turned on needs all of its fields
  const compared = opened?.mode === 'Disabled' ? undefined : opened;
  const errors = findS3DeliveryErrors(values, BACKUP_LIMITS);
  return errorsOfChanges(errors, values, compared, S3_DELIVERY_ERROR_SOURCES);
}

export function describeBackup(values: BackupValues): FieldTexts {
  return {
    'Source record backup in Amazon S3': BACKUP_MODE_LABELS[values.mode],
    ...(values.mode !== 'Disabled' && describeS3Delivery(values)),
  };
}
