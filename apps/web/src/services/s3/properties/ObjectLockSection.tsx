import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { formatEnabled } from '../../../utils/format';
import { SettingsSection } from '../components/SettingsSection';
import type { BucketObjectLock, Section } from '../s3-types';
import { OBJECT_LOCK_DESCRIPTION } from './property-descriptions';

export function ObjectLockSection({ section }: { section: Section<BucketObjectLock> }) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={OBJECT_LOCK_DESCRIPTION}
          actions={
            <Button disabled ariaLabel="Edit Object Lock">
              Edit
            </Button>
          }
        >
          Object Lock
        </Header>
      }
    >
      <SettingsSection section={section}>
        {(objectLock) => (
          <KeyValuePairs
            items={[{ label: 'Object Lock', value: formatEnabled(objectLock.enabled) }]}
          />
        )}
      </SettingsSection>
    </Container>
  );
}
