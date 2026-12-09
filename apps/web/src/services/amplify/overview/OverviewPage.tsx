import { Badge, Button, Flex, Heading, SearchField, Text } from '@aws-amplify/ui-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { useAmplifyApp, useAmplifyBranches } from '../amplify-queries';
import type { AmplifyApp, AmplifyBranch } from '../amplify-types';
import {
  AmplifyLayout,
  AppNotFound,
  CopyCode,
  ErrorState,
  HEADING_FONT_SIZE,
  Icon,
  LoadingState,
  PageHeading,
} from '../ui';
import { AddBranchDialog } from './AddBranchDialog';
import { BranchCard } from './BranchCard';
import { DeployUpdatesDialog } from './DeployUpdatesDialog';
import { GetToProductionCard } from './GetToProductionCard';
import { useDomainCount } from './overview-queries';
import { productionBranchOf } from './production-branch';
import './overview.css';

/** The app overview (capture 10): production steps and the branch cards. */
export function OverviewPage() {
  const { appId = '' } = useParams();
  const app = useAmplifyApp(appId);
  const appName = app.data?.name;

  return (
    <AmplifyLayout
      nav="app"
      appId={appId}
      appName={appName}
      breadcrumbs={[{ text: `${appName ?? appId}: Overview` }]}
    >
      {app.isPending && <LoadingState text="Loading app" />}
      {app.isError &&
        (isNotFound(app.error) ? (
          <AppNotFound appId={appId} />
        ) : (
          <ErrorState error={app.error} onRetry={() => void app.refetch()} />
        ))}
      {app.data && <Overview app={app.data} />}
    </AmplifyLayout>
  );
}

function Overview({ app }: { app: AmplifyApp }) {
  const branches = useAmplifyBranches(app.appId);
  const domainCount = useDomainCount(app.appId);
  const [isAddBranchOpen, setIsAddBranchOpen] = useState(false);
  const [deployTarget, setDeployTarget] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const branchList = branches.data ?? [];
  const productionBranch = productionBranchOf(app, branchList);
  const siteUrl = productionBranch?.siteUrl;

  return (
    <>
      <PageHeading
        title={app.name}
        description={<CopyCode label="App ID:" value={app.appId} />}
        actions={
          siteUrl && (
            <a
              className="amplify-button amplify-button--primary playground-amplify-link-button"
              href={siteUrl}
              target="_blank"
              rel="noreferrer"
            >
              Visit deployed URL
              <Icon name="external-link" size={16} label="(opens in a new tab)" />
            </a>
          )
        }
      />
      <GetToProductionCard
        appId={app.appId}
        hasDomain={(domainCount.data ?? 0) > 0}
        hasFirewall={Boolean(app.wafConfiguration?.webAclArn)}
        hasSeveralBranches={branchList.length > 1}
        onConnectBranch={() => setIsAddBranchOpen(true)}
      />
      <Flex direction="column" gap="medium">
        <Flex alignItems="center" gap="medium">
          <Flex alignItems="center" gap="small">
            <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
              Branches
            </Heading>
            <Badge size="large" aria-label={`Branches count ${branchList.length}`}>
              {branchList.length}
            </Badge>
          </Flex>
          <SearchField
            label="Search"
            placeholder="Search..."
            hasSearchButton={false}
            hasSearchIcon
            name="q"
            flex="1"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onClear={() => setSearch('')}
          />
          <Button className="pg-amp-icon-button" onClick={() => setIsAddBranchOpen(true)}>
            <Icon name="plus" size={16} />
            <span>Add branch</span>
          </Button>
        </Flex>
        {branches.isPending && <LoadingState text="Loading branches" />}
        {branches.isError && (
          <ErrorState
            heading="Failed to load branches"
            error={branches.error}
            onRetry={() => void branches.refetch()}
          />
        )}
        {branches.data && (
          <BranchCards
            app={app}
            branches={branches.data}
            search={search}
            productionBranchName={productionBranch?.branchName}
            onDeployUpdates={setDeployTarget}
          />
        )}
      </Flex>
      <AddBranchDialog
        appId={app.appId}
        open={isAddBranchOpen}
        onClose={() => setIsAddBranchOpen(false)}
      />
      <DeployUpdatesDialog
        appId={app.appId}
        branchName={deployTarget ?? ''}
        open={deployTarget !== null}
        onClose={() => setDeployTarget(null)}
      />
    </>
  );
}

interface BranchCardsProps {
  app: AmplifyApp;
  branches: readonly AmplifyBranch[];
  search: string;
  productionBranchName: string | undefined;
  onDeployUpdates: (branchName: string) => void;
}

function BranchCards({
  app,
  branches,
  search,
  productionBranchName,
  onDeployUpdates,
}: BranchCardsProps) {
  if (branches.length === 0) {
    return <Text>No branches yet. Add a branch to deploy this app.</Text>;
  }
  const query = search.trim().toLowerCase();
  const shown = branches.filter((branch) => branch.branchName.toLowerCase().includes(query));
  if (shown.length === 0) {
    return <Text>No branches match your search.</Text>;
  }
  // Manual apps deploy through "Deploy updates"; a Git app builds from its repository.
  const canDeployUpdates = app.repository === null;
  return (
    <div className="pg-amp-branch-list">
      {shown.map((branch) => (
        <BranchCard
          key={branch.branchName}
          appId={app.appId}
          branch={branch}
          isProduction={branch.branchName === productionBranchName}
          onDeployUpdates={canDeployUpdates ? () => onDeployUpdates(branch.branchName) : undefined}
        />
      ))}
    </div>
  );
}
