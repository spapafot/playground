import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { formatEnabled } from '../../../utils/format';
import { EditSettingButton } from '../components/EditSettingButton';
import { SettingContainer } from '../components/SettingContainer';
import { formatRetentionMode, formatRetentionPeriod } from '../object-lock-retention';
import type { BucketObjectLock, BucketVersioning, Section } from '../s3-types';
import { OBJECT_LOCK_DESCRIPTION } from './property-descriptions';

const NEEDS_VERSIONING = 'Object Lock works only in versioned buckets. Enable versioning first.';

interface ObjectLockSectionProps {
  bucketName: string;
  section: Section<BucketObjectLock>;
  versioning: Section<BucketVersioning>;
}

function toItems(objectLock: BucketObjectLock) {
  const items = [{ label: 'Object Lock', value: formatEnabled(objectLock.enabled) }];
  if (!objectLock.enabled) return items;
  const retention = objectLock.defaultRetention;
  items.push({ label: 'Default retention', value: formatEnabled(retention !== null) });
  if (!retention) return items;
  return [
    ...items,
    { label: 'Default retention mode', value: formatRetentionMode(retention.mode) },
    {
      label: 'Default retention period',
      value: formatRetentionPeriod(retention.period, retention.unit),
    },
  ];
}

export function ObjectLockSection({ bucketName, section, versioning }: ObjectLockSectionProps) {
  const isVersioned = versioning.status !== 'ok' || versioning.value.status === 'Enabled';
  return (
    <SettingContainer
      title="Object Lock"
      description={OBJECT_LOCK_DESCRIPTION}
      section={section}
      actions={
        <EditSettingButton
          bucketName={bucketName}
          settingId="objectlock"
          settingName="Object Lock"
          disabledReason={isVersioned ? undefined : NEEDS_VERSIONING}
        />
      }
    >
      {(objectLock) => <KeyValuePairs items={toItems(objectLock)} />}
    </SettingContainer>
  );
}
