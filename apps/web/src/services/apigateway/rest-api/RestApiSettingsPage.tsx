import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';

import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { formatApiStatus, formatEndpointType, formatIpAddressType } from '../apigateway-format';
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

function ApiDetailsContainer({ api }: { api: RestApiDetail | undefined }) {
  return (
    <Container header={<Header variant="h2">API details</Header>}>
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
        <KeyValue label="API key source">{api?.apiKeySource ?? EMPTY_VALUE}</KeyValue>
        <KeyValue label="API status">{formatApiStatus(api?.apiStatus ?? null)}</KeyValue>
        <KeyValue label="Created">{formatDateTime(api?.createdDate)}</KeyValue>
      </ColumnLayout>
    </Container>
  );
}

/** The REST API's "API settings" page, built without a capture: read-only details and tags. */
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
