import { Button, Flex, Grid, Heading } from '@aws-amplify/ui-react';
import { Link, useNavigate } from 'react-router-dom';

import { amplifyPaths } from '../amplify-paths';
import type { AmplifyBranch } from '../amplify-types';
import { EMPTY_VALUE, formatRelativeTime, jobStatusView } from '../deployments/deployment-format';
import { useBranchJobs } from '../deployments/deployments-queries';
import { CardField, DeploymentCard, ExternalLink, Icon, StatusLabel } from '../ui';

export interface BranchCardProps {
  appId: string;
  branch: AmplifyBranch;
  isProduction: boolean;
  /** Shown for apps deployed without Git: a Git app deploys from its repository. */
  onDeployUpdates?: () => void;
}

/** A site URL without its trailing "/", as the console prints the domain. */
export function displayUrl(siteUrl: string): string {
  return siteUrl.replace(/\/$/, '');
}

/** One branch on the overview (capture 10): its latest deployment, domain and actions. */
export function BranchCard({ appId, branch, isProduction, onDeployUpdates }: BranchCardProps) {
  const navigate = useNavigate();
  const jobs = useBranchJobs(appId, branch.branchName);
  const latestJob = jobs.data?.[0];
  const status = latestJob ? jobStatusView(latestJob.status) : null;
  const deploymentsPath = amplifyPaths.deployments(appId, branch.branchName);

  return (
    <DeploymentCard
      status={status?.tone ?? 'neutral'}
      onClick={() => navigate(deploymentsPath)}
      ariaLabel="View branch"
    >
      <Flex direction="column" gap="large">
        <Flex justifyContent="space-between" alignItems="flex-start" gap="medium">
          <Flex direction="column" gap="xxs" minWidth="0">
            <Heading level={2} fontSize="large" isTruncated>
              <Link className="pg-amp-app-title" to={deploymentsPath}>
                {branch.branchName}
              </Link>
            </Heading>
            {status && (
              <span data-testid="branch-card-deploy-status">
                <StatusLabel status={status.tone}>{status.text}</StatusLabel>
              </span>
            )}
          </Flex>
          <Flex alignItems="center" gap="medium">
            {onDeployUpdates && <Button onClick={onDeployUpdates}>Deploy updates</Button>}
            {isProduction && (
              <span className="pg-amp-production">
                <Icon name="star" size={16} />
                Production branch
              </span>
            )}
          </Flex>
        </Flex>
        <Grid templateColumns="minmax(0, 1fr) minmax(0, 2fr)" gap="medium">
          <CardField label="Domain">
            {branch.siteUrl ? (
              <ExternalLink href={branch.siteUrl} icon>
                {displayUrl(branch.siteUrl)}
              </ExternalLink>
            ) : (
              EMPTY_VALUE
            )}
          </CardField>
          <CardField label="Last deployment">
            {formatRelativeTime(latestJob ? (latestJob.endTime ?? latestJob.startTime) : null)}
          </CardField>
        </Grid>
      </Flex>
    </DeploymentCard>
  );
}
