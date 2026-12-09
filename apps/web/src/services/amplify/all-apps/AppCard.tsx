import { Flex, Heading } from '@aws-amplify/ui-react';
import { Link, useNavigate } from 'react-router-dom';

import { amplifyPaths } from '../amplify-paths';
import { useAmplifyBranches } from '../amplify-queries';
import type { AmplifyApp } from '../amplify-types';
import { EMPTY_VALUE, formatRelativeTime, jobStatusView } from '../deployments/deployment-format';
import { useBranchJobs } from '../deployments/deployments-queries';
import { productionBranchOf } from '../overview/production-branch';
import { CardField, DeploymentCard, Icon, StatusLabel } from '../ui';

/** One app on All apps (capture 32): its production branch's latest deployment. */
export function AppCard({ app }: { app: AmplifyApp }) {
  const navigate = useNavigate();
  const branches = useAmplifyBranches(app.appId);
  const productionBranch = branches.data ? productionBranchOf(app, branches.data) : undefined;
  const jobs = useBranchJobs(app.appId, productionBranch?.branchName);
  const latestJob = jobs.data?.[0];
  const status = latestJob ? jobStatusView(latestJob.status) : null;
  const overviewPath = amplifyPaths.overview(app.appId);

  return (
    <DeploymentCard
      status={status?.tone ?? 'neutral'}
      onClick={() => navigate(overviewPath)}
      ariaLabel="View app"
    >
      <Flex direction="column" gap="large">
        <Flex justifyContent="space-between" alignItems="flex-start" gap="medium">
          <Flex direction="column" gap="xxs" minWidth="0">
            <Heading level={2} fontSize="large" isTruncated>
              <Link className="pg-amp-app-title" to={overviewPath}>
                {app.name}
              </Link>
            </Heading>
            {status && <StatusLabel status={status.tone}>{status.text}</StatusLabel>}
          </Flex>
          <span className="pg-amp-app-cloud">
            <Icon name="cloud" size={28} />
          </span>
        </Flex>
        <Flex gap="xxl" wrap="wrap">
          <CardField label="Prod branch">{productionBranch?.branchName ?? EMPTY_VALUE}</CardField>
          <CardField label="Last update">{formatRelativeTime(app.updateTime)}</CardField>
          <CardField label="Firewall protections">
            {app.wafConfiguration?.webAclArn ? 'Enabled' : 'Not enabled'}
          </CardField>
        </Flex>
      </Flex>
    </DeploymentCard>
  );
}
