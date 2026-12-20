import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { type ReactNode, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { formatIpAddressType, formatProtocol } from '../apigateway-format';
import { apigatewayPaths } from '../apigateway-paths';
import { useHttpApi, useHttpStages } from '../apigateway-queries';
import type { HttpApiDetail, HttpStage } from '../apigateway-types';
import { ApiTags } from '../ApiTags';
import { DeleteApisModal } from '../apis/DeleteApisModal';
import { HttpApiLayout } from './HttpApiLayout';
import { StageInvokeUrl } from './StageInvokeUrl';

function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Box variant="awsui-key-label">{label}</Box>
      <div>{children}</div>
    </div>
  );
}

const STAGE_COLUMNS: TableProps.ColumnDefinition<HttpStage>[] = [
  { id: 'name', header: 'Stage name', cell: (stage) => stage.name, isRowHeader: true },
  { id: 'invokeUrl', header: 'Invoke URL', cell: (stage) => <StageInvokeUrl stage={stage} /> },
  {
    id: 'autoDeploy',
    header: 'Auto-deploy',
    cell: (stage) => (stage.autoDeploy ? 'Enabled' : 'Disabled'),
  },
  {
    id: 'deployment',
    header: 'Attached deployment',
    cell: (stage) => stage.deploymentId ?? EMPTY_VALUE,
  },
  {
    id: 'lastUpdated',
    header: 'Last updated',
    cell: (stage) => formatDateTime(stage.lastUpdatedDate),
  },
];

function ApiDetailsContainer({ api }: { api: HttpApiDetail | undefined }) {
  return (
    <Container header={<Header variant="h2">API details</Header>}>
      <ColumnLayout columns={3} variant="text-grid">
        <KeyValue label="API ID">{api?.id ?? EMPTY_VALUE}</KeyValue>
        <KeyValue label="Protocol">{api ? formatProtocol(api.protocol) : EMPTY_VALUE}</KeyValue>
        <KeyValue label="Created">{formatDateTime(api?.createdDate)}</KeyValue>
        <KeyValue label="Default endpoint">
          {api?.apiEndpoint && !api.disableExecuteApiEndpoint ? (
            <CopyableValue label="Default endpoint" value={api.apiEndpoint} />
          ) : (
            EMPTY_VALUE
          )}
        </KeyValue>
        <KeyValue label="Default endpoint status">
          {api ? (api.disableExecuteApiEndpoint ? 'Inactive' : 'Active') : EMPTY_VALUE}
        </KeyValue>
        <KeyValue label="IP address type">
          {formatIpAddressType(api?.ipAddressType ?? null)}
        </KeyValue>
        <KeyValue label="Description">{api?.description ?? EMPTY_VALUE}</KeyValue>
      </ColumnLayout>
    </Container>
  );
}

function StagesSummary({ apiId, apiName }: { apiId: string; apiName: string }) {
  const { data: stages, error, isPending, refetch } = useHttpStages(apiId);

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="stages" onRetry={() => void refetch()} />
    );
  }
  return (
    <Table
      items={stages ?? []}
      columnDefinitions={STAGE_COLUMNS}
      variant="container"
      wrapLines
      loading={isPending}
      loadingText="Loading stages"
      trackBy="name"
      empty={
        <Box textAlign="center" color="inherit">
          <b>No stages</b>
          <Box variant="p" color="inherit">
            Create a stage to deploy the API.
          </Box>
        </Box>
      }
      header={<Header counter={`(${stages?.length ?? 0})`}>Stages for {apiName}</Header>}
    />
  );
}

/** Built without a capture, from console conventions. */
export function HttpApiDetailPage() {
  const apiId = useParams().apiId ?? '';
  const navigate = useNavigate();
  const { data: api } = useHttpApi(apiId);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const apiName = api?.name ?? apiId;

  return (
    <>
      <HttpApiLayout
        apiId={apiId}
        extraActions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button ariaLabel="Delete API" onClick={() => setIsDeleteOpen(true)}>
              Delete
            </Button>
            <Button
              ariaLabel="Edit API"
              onClick={() => navigate(apigatewayPaths.httpEditApi(apiId))}
            >
              Edit
            </Button>
          </SpaceBetween>
        }
      >
        {(loadedApi) => (
          <SpaceBetween size="l">
            <ApiDetailsContainer api={loadedApi} />
            <StagesSummary apiId={apiId} apiName={apiName} />
            <ApiTags kind="http" apiId={apiId} apiName={apiName} />
          </SpaceBetween>
        )}
      </HttpApiLayout>
      {isDeleteOpen && (
        <DeleteApisModal
          apis={[{ id: apiId, name: apiName, protocol: 'HTTP' }]}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={() => navigate(apigatewayPaths.apis)}
        />
      )}
    </>
  );
}
