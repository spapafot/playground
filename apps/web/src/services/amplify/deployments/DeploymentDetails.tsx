import {
  Alert,
  Button,
  Flex,
  Grid,
  Heading,
  Menu,
  MenuButton,
  MenuItem,
} from '@aws-amplify/ui-react';

import { isUnsupported } from '../../../api/client';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import type { AmplifyApp, AmplifyBranch } from '../amplify-types';
import { errorMessage } from '../create/create-validation';
import { displayUrl } from '../overview/BranchCard';
import {
  CardField,
  DeploymentCard,
  ExternalLink,
  HEADING_FONT_SIZE,
  Icon,
  LogOutput,
  StatusLabel,
  useAmplifyToast,
  type LogOutputSection,
} from '../ui';
import { deploymentsApi } from './deployments-api';
import {
  deploymentName,
  EMPTY_VALUE,
  formatDateTime,
  formatDuration,
  isJobUnfinished,
  jobStatusView,
  stepTitle,
} from './deployment-format';
import { useJob, useJobLog, useStopJob } from './deployments-queries';
import type { Job, JobLogStep, JobSummary } from './deployments-types';

export interface DeploymentDetailsProps {
  app: AmplifyApp;
  branch: AmplifyBranch;
  job: JobSummary;
}

/** "owner/repository" of a Git app, or "<app name>" of an app deployed without Git. */
function repositoryLabel(app: AmplifyApp, branchName: string): string {
  if (!app.repository) {
    return `${app.name}:${branchName}`;
  }
  try {
    const path = new URL(app.repository).pathname.replace(/^\/|\.git$/g, '');
    return `${path || app.repository}:${branchName}`;
  } catch {
    return `${app.repository}:${branchName}`;
  }
}

/** One accordion item per step with a log (the failure reason shows in an alert above). */
function logSections(job: Job | undefined, logSteps: readonly JobLogStep[]): LogOutputSection[] {
  const sections: LogOutputSection[] = [];
  for (const step of job?.steps ?? []) {
    const logged = logSteps.find((candidate) => candidate.stepName === step.stepName);
    const lines = logged?.lines ?? [];
    if (lines.length === 0) {
      continue;
    }
    const view = jobStatusView(step.status);
    const duration = formatDuration(step.startTime, step.endTime);
    sections.push({
      title: stepTitle(step.stepName),
      status: view.tone,
      statusText: duration === EMPTY_VALUE ? view.text : duration,
      lines,
      defaultOpen: sections.length === 0,
    });
  }
  return sections;
}

function failureReason(job: Job | undefined): string | null {
  return (
    job?.steps.find((step) => step.status === 'FAILED' && step.statusReason)?.statusReason ?? null
  );
}

function downloadText(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** The deployment card of capture 11: status, Download, fields, failure and log. */
export function DeploymentDetails({ app, branch, job }: DeploymentDetailsProps) {
  const toast = useAmplifyToast();
  const isUnfinished = isJobUnfinished(job.status);
  const detail = useJob(app.appId, branch.branchName, job.jobId);
  const log = useJobLog(app.appId, branch.branchName, job.jobId, isUnfinished);
  const stopJob = useStopJob(app.appId, branch.branchName);
  const view = jobStatusView(job.status);
  // The list refreshes first; the detail catches up on its next poll.
  const jobDetail = detail.data?.jobId === job.jobId ? detail.data : undefined;
  const reason = job.status === 'FAILED' ? failureReason(jobDetail) : null;

  async function downloadLogs(): Promise<void> {
    try {
      const steps =
        log.data ?? (await deploymentsApi.getJobLog(app.appId, branch.branchName, job.jobId));
      const text = steps.flatMap((step) => step.lines).join('\n');
      downloadText(`${app.appId}-${branch.branchName}-${job.jobId}.txt`, text);
    } catch (error) {
      toast.show({
        type: 'error',
        message: `The logs could not be downloaded: ${errorMessage(error)}`,
      });
    }
  }

  async function downloadArtifacts(): Promise<void> {
    try {
      const artifacts = await deploymentsApi.listArtifacts(app.appId, branch.branchName, job.jobId);
      toast.show({
        type: 'success',
        message:
          artifacts.length > 0
            ? `Artifacts: ${artifacts.map((artifact) => artifact.fileName).join(', ')}`
            : 'This deployment has no artifacts.',
      });
    } catch (error) {
      toast.show({
        type: 'error',
        message: isUnsupported(error)
          ? 'Download artifacts is not supported by the emulator (ListArtifacts).'
          : `The artifacts could not be listed: ${errorMessage(error)}`,
      });
    }
  }

  return (
    <DeploymentCard status={view.tone}>
      <Flex direction="column" gap="medium">
        <Flex justifyContent="space-between" alignItems="flex-start" gap="medium">
          <Flex direction="column" gap="xxs">
            <Heading level={2} fontSize={HEADING_FONT_SIZE[2]} data-testid="deployment-title">
              {deploymentName(job.jobId)}
            </Heading>
            <span data-testid="deployment-status">
              <StatusLabel status={view.tone}>{view.text}</StatusLabel>
            </span>
          </Flex>
          <Flex gap="small">
            {isUnfinished && (
              <DoubleClickGuard>
                <Button
                  isLoading={stopJob.isPending}
                  loadingText="Stopping"
                  onClick={() =>
                    stopJob.mutate(job.jobId, {
                      onError: (error) =>
                        toast.show({ type: 'error', message: errorMessage(error) }),
                    })
                  }
                >
                  Stop deployment
                </Button>
              </DoubleClickGuard>
            )}
            <Menu
              menuAlign="end"
              trigger={
                <MenuButton className="pg-amp-icon-button">
                  <Icon name="file-down" size={16} />
                  <span>Download</span>
                </MenuButton>
              }
            >
              <MenuItem onClick={() => void downloadLogs()}>Download logs</MenuItem>
              <MenuItem onClick={() => void downloadArtifacts()}>Download artifacts</MenuItem>
            </Menu>
          </Flex>
        </Flex>
        <Grid
          templateColumns="minmax(0, 1fr) minmax(0, 1fr) minmax(0, 2fr) minmax(0, 2fr) minmax(0, 1fr)"
          gap="medium"
        >
          <CardField label="Started at">{formatDateTime(job.startTime)}</CardField>
          <CardField label="Build duration">{formatDuration(job.startTime, job.endTime)}</CardField>
          <CardField label="Domain">
            {branch.siteUrl ? (
              <ExternalLink href={branch.siteUrl}>{displayUrl(branch.siteUrl)}</ExternalLink>
            ) : (
              EMPTY_VALUE
            )}
          </CardField>
          <CardField label="Repository">{repositoryLabel(app, branch.branchName)}</CardField>
          <CardField label="Last commit">
            {job.commitMessage || job.commitId || EMPTY_VALUE}
          </CardField>
        </Grid>
        {reason && (
          <Alert variation="error" heading="Deployment failed">
            {reason}
          </Alert>
        )}
        {log.isError && <Alert variation="error">{errorMessage(log.error)}</Alert>}
        <JobLog job={jobDetail} logSteps={log.data ?? []} />
      </Flex>
    </DeploymentCard>
  );
}

function JobLog({ job, logSteps }: { job: Job | undefined; logSteps: readonly JobLogStep[] }) {
  const sections = logSections(job, logSteps);
  if (sections.length === 0) {
    return null;
  }
  // A new key when the job changes reopens the first section of the newly chosen job.
  return <LogOutput key={`${job?.jobId}-${sections.length}`} sections={sections} />;
}
