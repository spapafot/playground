import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useUpdateBucket } from '../storage-queries';
import type { BucketSummary } from '../storage-types';

const STATUS_TEXT: Record<BucketSummary['objectVersioning'], string> = {
  NeverEnabled: 'Object versioning has never been turned on for this bucket.',
  Enabled: 'Previous versions of objects are kept when they are overwritten or deleted.',
  Suspended:
    'Object versioning is suspended: new changes keep no previous version, and the versions kept so far stay in the bucket.',
};

/**
 * Object versioning (built without a capture). Once turned on, versioning can only be suspended:
 * NeverEnabled does not come back.
 */
export function VersioningTab({ bucket }: { bucket: BucketSummary }) {
  const updateBucket = useUpdateBucket();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const isEnabled = bucket.objectVersioning === 'Enabled';

  function change(enabled: boolean): void {
    updateBucket.mutate(
      { name: bucket.name, changes: { versioning: enabled ? 'Enabled' : 'Suspended' } },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: enabled
              ? `Turned on object versioning for ${bucket.name}.`
              : `Suspended object versioning for ${bucket.name}.`,
          }),
        onError: (error) => reportError(error, `Failed to change the versioning of ${bucket.name}`),
      },
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Object versioning keeps the previous versions of an object when it is overwritten or deleted, so you can recover them."
        >
          Object versioning
        </Header>
      }
    >
      <SpaceBetween size="s">
        <DoubleClickGuard>
          <Toggle
            checked={isEnabled}
            disabled={updateBucket.isPending}
            onChange={({ detail }) => change(detail.checked)}
          >
            {isEnabled ? 'Object versioning is on' : 'Object versioning is off'}
          </Toggle>
        </DoubleClickGuard>
        <Box variant="p" color="text-body-secondary">
          {STATUS_TEXT[bucket.objectVersioning]}
        </Box>
      </SpaceBetween>
    </Container>
  );
}
