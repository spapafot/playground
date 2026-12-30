import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { resourceHref } from '../../resource-pages';
import { wafKeyFromArn } from '../../waf/waf-paths';
import { apigatewayPaths } from '../apigateway-paths';
import { useApigatewayAccount } from '../apigateway-queries';
import type { AccountSettings } from '../apigateway-types';
import { CanaryTab } from './CanaryTab';
import { DeploymentHistoryTab } from './DeploymentHistoryTab';
import { useRestStage } from './rest-stages-queries';
import type { RestStageDetail } from './rest-stages-types';
import { formatLoggingLevel } from './stage-form-model';
import { STAGE_TABS } from './stage-tabs';
import { StageVariablesTab } from './StageVariablesTab';

const DETAIL_COLUMNS = 3;
const LOG_COLUMNS = 2;
const TAB_PARAM = 'tab';

function formatOnOff(value: boolean): string {
  return value ? 'On' : 'Off';
}

function throttlingItems(stage: RestStageDetail, account: AccountSettings | undefined) {
  if (!stage.throttling.enabled) {
    return [{ label: 'Throttling', value: 'Off' }];
  }
  const rate = stage.throttling.rateLimit ?? account?.throttling.rateLimit;
  const burst = stage.throttling.burstLimit ?? account?.throttling.burstLimit;
  return [
    { label: 'Rate', value: rate == null ? EMPTY_VALUE : `${rate} requests per second` },
    { label: 'Burst', value: burst == null ? EMPTY_VALUE : `${burst} requests` },
  ];
}

function WebAclValue({ arn }: { arn: string | null }) {
  if (!arn) return EMPTY_VALUE;
  const name = wafKeyFromArn(arn)?.name ?? arn;
  const href = resourceHref(arn);
  return href ? <RouterLink href={href}>{name}</RouterLink> : name;
}

/** Where API Gateway writes a stage's execution logs. */
export function executionLogGroupName(apiId: string, stageName: string): string {
  return `API-Gateway-Execution-Logs_${apiId}/${stageName}`;
}

interface LogsAndTracingTabProps {
  apiId: string;
  stage: RestStageDetail;
  onEdit: () => void;
}

function LogsAndTracingTab({ apiId, stage, onEdit }: LogsAndTracingTabProps) {
  const logGroupName = executionLogGroupName(apiId, stage.name);
  return (
    <Container
      header={
        <Header variant="h2" actions={<Button onClick={onEdit}>Edit</Button>}>
          Logs and tracing
        </Header>
      }
    >
      <KeyValuePairs
        columns={LOG_COLUMNS}
        items={[
          { label: 'CloudWatch logs', value: formatLoggingLevel(stage.logging.level) },
          {
            label: 'Execution log group',
            value:
              stage.logging.level === 'OFF' ? (
                EMPTY_VALUE
              ) : (
                <RouterLink href={apigatewayPaths.logGroup(logGroupName)}>
                  {logGroupName}
                </RouterLink>
              ),
          },
          { label: 'Data tracing', value: formatOnOff(stage.logging.dataTrace) },
          { label: 'Detailed metrics', value: formatOnOff(stage.logging.detailedMetrics) },
          { label: 'X-Ray tracing', value: formatOnOff(stage.tracingEnabled) },
          { label: 'Custom access logging', value: formatOnOff(stage.accessLog !== null) },
          {
            label: 'Access log destination ARN',
            value: stage.accessLog?.destinationArn ?? EMPTY_VALUE,
          },
          {
            label: 'Log format',
            value: stage.accessLog ? <code>{stage.accessLog.format}</code> : EMPTY_VALUE,
          },
        ]}
      />
    </Container>
  );
}

interface StageDetailProps {
  apiId: string;
  stageName: string;
  onDelete: () => void;
}

/** Built without a capture: the console's stage panel with its settings tabs. */
export function StageDetail({ apiId, stageName, onDelete }: StageDetailProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: stage, error, isPending, refetch } = useRestStage(apiId, stageName);
  const account = useApigatewayAccount();
  const activeTab = searchParams.get(TAB_PARAM) ?? STAGE_TABS.logs;
  const editHref = apigatewayPaths.restEditStage(apiId, stageName);

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="stage" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading stage" />;

  function selectTab(tabId: string): void {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set(TAB_PARAM, tabId);
        return next;
      },
      { replace: true },
    );
  }

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button ariaLabel="Delete stage" onClick={onDelete}>
                  Delete
                </Button>
                <Button onClick={() => navigate(editHref)}>Edit</Button>
              </SpaceBetween>
            }
          >
            Stage details
          </Header>
        }
      >
        <KeyValuePairs
          columns={DETAIL_COLUMNS}
          items={[
            { label: 'Stage name', value: stage.name },
            {
              label: 'Invoke URL',
              value: <CopyableValue label="Invoke URL" value={stage.invokeUrl} />,
            },
            { label: 'Active deployment', value: stage.deploymentId ?? EMPTY_VALUE },
            { label: 'Description', value: stage.description ?? EMPTY_VALUE },
            ...throttlingItems(stage, account.data),
            { label: 'X-Ray tracing', value: formatOnOff(stage.tracingEnabled) },
            {
              label: 'Client certificate',
              value: stage.clientCertificateId ? (
                <RouterLink href={apigatewayPaths.clientCertificate(stage.clientCertificateId)}>
                  {stage.clientCertificateId}
                </RouterLink>
              ) : (
                EMPTY_VALUE
              ),
            },
            { label: 'Web ACL', value: <WebAclValue arn={stage.webAclArn} /> },
            { label: 'Canary', value: stage.canary ? 'On' : 'Off' },
            { label: 'Created', value: formatDateTime(stage.createdDate) },
            { label: 'Last updated', value: formatDateTime(stage.lastUpdatedDate) },
          ]}
        />
      </Container>
      <Tabs
        activeTabId={activeTab}
        onChange={({ detail }) => selectTab(detail.activeTabId)}
        tabs={[
          {
            id: STAGE_TABS.logs,
            label: 'Logs and tracing',
            content: (
              <LogsAndTracingTab apiId={apiId} stage={stage} onEdit={() => navigate(editHref)} />
            ),
          },
          {
            id: STAGE_TABS.variables,
            label: 'Stage variables',
            content: <StageVariablesTab apiId={apiId} stage={stage} />,
          },
          {
            id: STAGE_TABS.deployments,
            label: 'Deployment history',
            content: <DeploymentHistoryTab apiId={apiId} stage={stage} />,
          },
          {
            id: STAGE_TABS.canary,
            label: 'Canary',
            content: <CanaryTab apiId={apiId} stage={stage} />,
          },
        ]}
      />
    </SpaceBetween>
  );
}
