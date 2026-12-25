import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { SettingsContainer } from '../../authentication/components/SettingsContainer';
import { PlusPlanOffer } from '../PlusPlanOffer';
import { PoolSecurityPageLayout } from '../PoolSecurityPageLayout';
import { securityPaths } from '../security-paths';
import { useUserActivityLogs } from '../security-queries';
import type { LogDestination } from '../security-types';
import { describeDestination, DESTINATION_LABELS } from './log-destination';

function DestinationLink({ destination }: { destination: LogDestination }) {
  const { name, href } = describeDestination(destination);
  return href ? <RouterLink href={href}>{name}</RouterLink> : <>{name}</>;
}

function UserActivityLogStatus({ poolId }: { poolId: string }) {
  const { data: logs, error, refetch } = useUserActivityLogs(poolId);
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="user activity logs"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!logs) return <LoadingState text="Loading user activity logs" />;
  const { destination } = logs;
  if (!destination) {
    const status = <StatusIndicator type="stopped">Inactive</StatusIndicator>;
    return <KeyValuePairs items={[{ label: 'Logging status', value: status }]} />;
  }
  return (
    <KeyValuePairs
      columns={2}
      items={[
        { label: 'Logging status', value: <StatusIndicator>Active</StatusIndicator> },
        {
          label: DESTINATION_LABELS[destination.type],
          value: <DestinationLink destination={destination} />,
        },
      ]}
    />
  );
}

/** Captured for a user pool without the Plus plan. The settings are built without a capture. */
export function LogStreamingPage() {
  return (
    <PoolSecurityPageLayout title="Log streaming">
      {(pool) =>
        pool.tier === 'PLUS' ? (
          <SettingsContainer
            title="Export user activity logs"
            description="Send the details and the risk ratings of user authentication activity to another AWS service. Cognito rates the activity while threat protection is on."
            edit={{
              href: securityPaths.editLogStreaming(pool.id),
              ariaLabel: 'Edit user activity log export',
            }}
          >
            <UserActivityLogStatus poolId={pool.id} />
          </SettingsContainer>
        ) : (
          <PlusPlanOffer pool={pool} purpose="to export user activity logs!" />
        )
      }
    </PoolSecurityPageLayout>
  );
}
