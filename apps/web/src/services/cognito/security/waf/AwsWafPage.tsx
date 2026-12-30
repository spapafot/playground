import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { WebAclLink } from '../../../../components/WebAclLink';
import { SettingsContainer } from '../../authentication/components/SettingsContainer';
import { PoolSecurityPageLayout } from '../PoolSecurityPageLayout';
import { securityPaths } from '../security-paths';
import { useWebAcl } from '../security-queries';

function WebAclStatus({ poolId }: { poolId: string }) {
  const { data: webAcl, error, refetch } = useWebAcl(poolId);
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="web ACL" onRetry={() => void refetch()} />
    );
  }
  if (webAcl === undefined) return <LoadingState text="Loading web ACL" />;
  if (!webAcl) {
    const status = <StatusIndicator type="stopped">Inactive</StatusIndicator>;
    return <KeyValuePairs items={[{ label: 'Status', value: status }]} />;
  }
  return (
    <KeyValuePairs
      columns={2}
      items={[
        { label: 'Status', value: <StatusIndicator>Active</StatusIndicator> },
        { label: 'Web ACL', value: <WebAclLink arn={webAcl.arn} /> },
      ]}
    />
  );
}

export function AwsWafPage() {
  return (
    <PoolSecurityPageLayout title="AWS WAF">
      {(pool) => (
        <SettingsContainer
          title="WAF settings"
          description="Use AWS WAF web ACLs to monitor requests to your user pool."
          edit={{ href: securityPaths.editWebAcl(pool.id), ariaLabel: 'Edit AWS WAF' }}
        >
          <WebAclStatus poolId={pool.id} />
        </SettingsContainer>
      )}
    </PoolSecurityPageLayout>
  );
}
