import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { SettingsSection } from '../components/SettingsSection';
import { s3Paths } from '../s3-paths';
import type { BucketProperties, ObjectDetail } from '../s3-types';

const PAIR_COLUMNS = 3;

/** S3 reports the states in capitals. */
const REPLICATION_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pending',
  COMPLETED: 'Completed',
  FAILED: 'Failed',
  REPLICA: 'Replica',
};

function formatReplicationStatus(status: string | null): string {
  if (!status) return EMPTY_VALUE;
  return REPLICATION_STATUS_LABELS[status] ?? status;
}

interface ManagementOverviewSectionProps {
  bucketName: string;
  versioning: BucketProperties['versioning'];
  object: ObjectDetail;
}

export function ManagementOverviewSection({
  bucketName,
  versioning,
  object,
}: ManagementOverviewSectionProps) {
  const navigate = useNavigate();
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={
            'The following bucket properties and object management configurations impact the ' +
            'behavior of this object.'
          }
        >
          Object management overview
        </Header>
      }
    >
      <SpaceBetween size="l">
        <SpaceBetween size="m">
          <Header variant="h3">Bucket properties</Header>
          <SettingsSection section={versioning}>
            {({ status }) => (
              <SpaceBetween size="m">
                <KeyValuePairs items={[{ label: 'Bucket Versioning', value: status }]} />
                {status !== 'Enabled' && (
                  <Alert
                    type="info"
                    header={`Bucket "${bucketName}" doesn't have Bucket Versioning enabled`}
                    action={
                      <Button
                        onClick={() => navigate(s3Paths.editSetting(bucketName, 'versioning'))}
                      >
                        Enable Bucket Versioning
                      </Button>
                    }
                  >
                    We recommend that you enable Bucket Versioning to help protect against
                    unintentionally overwriting or deleting objects.
                  </Alert>
                )}
              </SpaceBetween>
            )}
          </SettingsSection>
        </SpaceBetween>
        <SpaceBetween size="m">
          <Header variant="h3">Management configurations</Header>
          <KeyValuePairs
            columns={PAIR_COLUMNS}
            items={[
              {
                label: 'Replication status',
                value: formatReplicationStatus(object.replicationStatus),
              },
              {
                label: 'Replication rules',
                value: (
                  <RouterLink href={s3Paths.bucketTab(bucketName, 'management')}>
                    View replication rules
                  </RouterLink>
                ),
              },
              { label: 'Expiration rule', value: object.expiration?.ruleName ?? EMPTY_VALUE },
              { label: 'Expiration date', value: formatDateTime(object.expiration?.date) },
            ]}
          />
        </SpaceBetween>
      </SpaceBetween>
    </Container>
  );
}
