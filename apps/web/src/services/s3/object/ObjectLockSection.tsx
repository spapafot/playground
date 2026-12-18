import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { SettingsSection } from '../components/SettingsSection';
import {
  formatRetentionMode,
  LEGAL_HOLD_DESCRIPTION,
  RETENTION_DESCRIPTION,
} from '../object-lock-retention';
import { OBJECT_LOCK_DESCRIPTION } from '../properties/property-descriptions';
import { type ObjectSettingId, s3Paths } from '../s3-paths';
import type { BucketProperties, ObjectDetail, ObjectRef } from '../s3-types';

const PAIR_COLUMNS = 3;

interface ObjectLockSectionProps {
  bucketName: string;
  objectRef: ObjectRef;
  object: ObjectDetail;
  objectLock: BucketProperties['objectLock'];
}

function LockSettings({
  bucketName,
  objectRef,
  object,
}: Omit<ObjectLockSectionProps, 'objectLock'>) {
  const navigate = useNavigate();
  const { legalHold, retention } = object;
  const editButton = (settingId: ObjectSettingId, name: string) => (
    <Button
      ariaLabel={`Edit ${name}`}
      onClick={() => navigate(s3Paths.objectSetting(bucketName, settingId, objectRef))}
    >
      Edit
    </Button>
  );
  return (
    <SpaceBetween size="l">
      <SpaceBetween size="s">
        <Header
          variant="h3"
          description={LEGAL_HOLD_DESCRIPTION}
          actions={editButton('legalhold', 'legal hold')}
        >
          Object Lock legal hold
        </Header>
        <KeyValuePairs
          items={[{ label: 'Legal hold', value: legalHold ? 'Enabled' : 'Disabled' }]}
        />
      </SpaceBetween>
      <SpaceBetween size="s">
        <Header
          variant="h3"
          description={RETENTION_DESCRIPTION}
          actions={editButton('retention', 'retention')}
        >
          Object Lock retention
        </Header>
        <KeyValuePairs
          columns={PAIR_COLUMNS}
          items={[
            { label: 'Retention', value: retention ? 'Enabled' : 'Disabled' },
            {
              label: 'Retention mode',
              value: retention ? formatRetentionMode(retention.mode) : EMPTY_VALUE,
            },
            { label: 'Retain until date', value: formatDateTime(retention?.retainUntil) },
          ]}
        />
      </SpaceBetween>
    </SpaceBetween>
  );
}

export function ObjectLockSection({ objectLock, ...props }: ObjectLockSectionProps) {
  const navigate = useNavigate();
  return (
    <Container
      header={
        <Header variant="h2" description={OBJECT_LOCK_DESCRIPTION}>
          Object Lock
        </Header>
      }
    >
      <SettingsSection section={objectLock}>
        {({ enabled }) =>
          enabled ? (
            <LockSettings {...props} />
          ) : (
            <SpaceBetween size="m">
              <KeyValuePairs items={[{ label: 'Object Lock', value: 'Disabled' }]} />
              <Alert
                type="info"
                action={
                  <Button
                    onClick={() => navigate(s3Paths.editSetting(props.bucketName, 'objectlock'))}
                  >
                    Edit Object Lock
                  </Button>
                }
              >
                This bucket doesn&apos;t have Object Lock enabled. You can enable Object Lock for a
                versioned bucket under the bucket&apos;s properties tab.
              </Alert>
            </SpaceBetween>
          )
        }
      </SettingsSection>
    </Container>
  );
}
