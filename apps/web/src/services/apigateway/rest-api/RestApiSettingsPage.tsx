import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import {
  formatApiKeySource,
  formatApiStatus,
  formatEndpointType,
  formatIpAddressType,
} from '../apigateway-format';
import { apigatewayPaths } from '../apigateway-paths';
import type { RestApiDetail } from '../apigateway-types';
import { ApiTags } from '../ApiTags';
import { RestApiLayout } from './RestApiLayout';

function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Box variant="awsui-key-label">{label}</Box>
      <div>{children}</div>
    </div>
  );
}

function formatCompression(api: RestApiDetail | undefined): string {
  if (!api) return EMPTY_VALUE;
  if (api.minimumCompressionSize === null) return 'Off';
  return `From ${api.minimumCompressionSize} bytes`;
}

function ApiDetailsContainer({ api }: { api: RestApiDetail | undefined }) {
  const navigate = useNavigate();
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            api && (
              <Button
                ariaLabel="Edit API settings"
                onClick={() => navigate(apigatewayPaths.restEditSettings(api.id))}
              >
                Edit
              </Button>
            )
          }
        >
          API details
        </Header>
      }
    >
      <ColumnLayout columns={3} variant="text-grid">
        <KeyValue label="API name">{api?.name ?? EMPTY_VALUE}</KeyValue>
        <KeyValue label="API ID">{api?.id ?? EMPTY_VALUE}</KeyValue>
        <KeyValue label="Description">{api?.description ?? EMPTY_VALUE}</KeyValue>
        <KeyValue label="API endpoint type">
          {formatEndpointType(api?.endpointType ?? null)}
        </KeyValue>
        <KeyValue label="IP address type">
          {formatIpAddressType(api?.ipAddressType ?? null)}
        </KeyValue>
        <KeyValue label="Security policy">{api?.securityPolicy ?? EMPTY_VALUE}</KeyValue>
        <KeyValue label="API key source">{formatApiKeySource(api?.apiKeySource ?? null)}</KeyValue>
        <KeyValue label="API status">{formatApiStatus(api?.apiStatus ?? null)}</KeyValue>
        <KeyValue label="Created">{formatDateTime(api?.createdDate)}</KeyValue>
        <KeyValue label="Default endpoint">
          {api ? (api.disableExecuteApiEndpoint ? 'Inactive' : 'Active') : EMPTY_VALUE}
        </KeyValue>
        <KeyValue label="Content encoding">{formatCompression(api)}</KeyValue>
        <KeyValue label="Binary media types">
          {api && api.binaryMediaTypes.length > 0 ? api.binaryMediaTypes.join(', ') : EMPTY_VALUE}
        </KeyValue>
      </ColumnLayout>
    </Container>
  );
}

/** The REST API's "API settings" page, built without a capture: details with Edit, and tags. */
export function RestApiSettingsPage() {
  const apiId = useParams().apiId ?? '';

  return (
    <RestApiLayout apiId={apiId}>
      {({ api }) => (
        <SpaceBetween size="l">
          <ApiDetailsContainer api={api} />
          <ApiTags kind="rest" apiId={apiId} apiName={api?.name ?? apiId} />
        </SpaceBetween>
      )}
    </RestApiLayout>
  );
}
