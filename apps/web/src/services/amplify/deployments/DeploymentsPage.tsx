import { Alert, Badge, Flex, Heading, SearchField, Tabs, Text } from '@aws-amplify/ui-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { amplifyPaths } from '../amplify-paths';
import { useAmplifyApp, useAmplifyBranch } from '../amplify-queries';
import type { AmplifyApp, AmplifyBranch } from '../amplify-types';
import {
  AmplifyLayout,
  AmplifyTable,
  ErrorState,
  HEADING_FONT_SIZE,
  LoadingState,
  PageHeading,
  StatusLabel,
  type AmplifyTableColumn,
} from '../ui';
import { DeploymentDetails } from './DeploymentDetails';
import {
  deploymentName,
  EMPTY_VALUE,
  formatDateTime,
  formatDuration,
  jobStatusView,
} from './deployment-format';
import { useBranchJobs } from './deployments-queries';
import type { JobSummary } from './deployments-types';
import '../overview/overview.css';

const HISTORY_TAB = 'history';

function durationMs(job: JobSummary): number | null {
  if (!job.startTime || !job.endTime) {
    return null;
  }
  return new Date(job.endTime).getTime() - new Date(job.startTime).getTime();
}

const HISTORY_COLUMNS: readonly AmplifyTableColumn<JobSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (job) => deploymentName(job.jobId),
    sortValue: (job) => Number(job.jobId),
  },
  {
    id: 'status',
    header: 'Status',
    cell: (job) => {
      const view = jobStatusView(job.status);
      return <StatusLabel status={view.tone}>{view.text}</StatusLabel>;
    },
    sortValue: (job) => jobStatusView(job.status).text,
  },
  {
    id: 'build duration',
    header: 'Build duration',
    cell: (job) => formatDuration(job.startTime, job.endTime),
    sortValue: durationMs,
  },
  {
    id: 'commit message',
    header: 'Commit message',
    cell: (job) => job.commitMessage || EMPTY_VALUE,
    sortValue: (job) => job.commitMessage,
  },
  {
    id: 'started at',
    header: 'Started at',
    cell: (job) => formatDateTime(job.startTime),
    sortValue: (job) => job.startTime,
  },
];

/** A branch's deployments (capture 11): the chosen deployment with its log, and the history. */
export function DeploymentsPage() {
  const { appId = '', branch: branchName = '' } = useParams();
  const app = useAmplifyApp(appId);
  const branch = useAmplifyBranch(appId, branchName);
  const appName = app.data?.name ?? appId;

  return (
    <AmplifyLayout
      nav="branch"
      appId={appId}
      branchName={branchName}
      breadcrumbs={[
        { text: appName, href: amplifyPaths.overview(appId) },
        { text: `${branchName}: Deployments` },
      ]}
    >
      <div className="pg-amp-page">
        <PageHeading title="Deployments" />
        {(app.isPending || branch.isPending) && <LoadingState text="Loading deployments" />}
        {app.isError && <ErrorState error={app.error} onRetry={() => void app.refetch()} />}
        {app.data && branch.isError && (
          <BranchError appId={appId} branchName={branchName} error={branch.error} />
        )}
        {app.data && branch.data && <Deployments app={app.data} branch={branch.data} />}
      </div>
    </AmplifyLayout>
  );
}

function BranchError({
  appId,
  branchName,
  error,
}: {
  appId: string;
  branchName: string;
  error: unknown;
}) {
  if (!isNotFound(error)) {
    return <ErrorState error={error} />;
  }
  return (
    <Alert variation="error" heading="Branch not found">
      <Flex direction="column" gap="small" alignItems="flex-start">
        <span>The branch {branchName} does not exist in this app.</span>
        <Link
          className="amplify-button playground-amplify-link-button"
          to={amplifyPaths.overview(appId)}
        >
          View app overview
        </Link>
      </Flex>
    </Alert>
  );
}

function matchesSearch(job: JobSummary, query: string): boolean {
  if (!query) {
    return true;
  }
  const haystack = [
    deploymentName(job.jobId),
    jobStatusView(job.status).text,
    job.commitMessage ?? '',
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(query);
}

function Deployments({ app, branch }: { app: AmplifyApp; branch: AmplifyBranch }) {
  const jobs = useBranchJobs(app.appId, branch.branchName);
  const [selectedJobId, setSelectedJobId] = useState<string | undefined>();
  const [search, setSearch] = useState('');

  if (jobs.isPending) {
    return <LoadingState text="Loading deployments" />;
  }
  if (jobs.isError) {
    return <ErrorState error={jobs.error} onRetry={() => void jobs.refetch()} />;
  }
  const selected = jobs.data.find((job) => job.jobId === selectedJobId) ?? jobs.data[0];
  const query = search.trim().toLowerCase();
  const shownJobs = jobs.data.filter((job) => matchesSearch(job, query));

  return (
    <>
      {selected ? (
        <DeploymentDetails app={app} branch={branch} job={selected} />
      ) : (
        <Text>No deployments yet.</Text>
      )}
      <Tabs.Container defaultValue={HISTORY_TAB}>
        <Tabs.List>
          <Tabs.Item value={HISTORY_TAB}>Deployment history</Tabs.Item>
        </Tabs.List>
        <Tabs.Panel value={HISTORY_TAB}>
          <Flex direction="column" gap="medium" paddingTop="medium">
            <Flex alignItems="center" gap="medium">
              <Flex alignItems="center" gap="small">
                <Heading level={2} fontSize={HEADING_FONT_SIZE[2]}>
                  Deployment history
                </Heading>
                <Badge size="large" aria-label={`Deployments count ${jobs.data.length}`}>
                  {jobs.data.length}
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
            </Flex>
            <AmplifyTable
              look="tanstack"
              ariaLabel="Deployment history"
              columns={HISTORY_COLUMNS}
              items={shownJobs}
              getRowId={(job) => job.jobId}
              getRowLabel={(job) => `deployment ${job.jobId}`}
              selection="single"
              selectedIds={selected ? [selected.jobId] : []}
              onSelectionChange={(ids) => setSelectedJobId(ids[0])}
              emptyText={query ? 'No deployments match your search.' : 'No deployments'}
            />
          </Flex>
        </Tabs.Panel>
      </Tabs.Container>
    </>
  );
}
