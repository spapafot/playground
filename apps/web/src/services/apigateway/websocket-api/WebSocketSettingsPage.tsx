import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { ApiTags } from '../ApiTags';
import { EditWebSocketApiModal } from './EditWebSocketApiModal';
import { WebSocketApiLayout } from './WebSocketApiLayout';

const IP_ADDRESS_TYPE_LABELS: Record<string, string> = { ipv4: 'IPv4', dualstack: 'Dualstack' };

/**
 * Built without a capture: the API's details, with "Edit" for the ones that can change, and its
 * tags (WebSocket APIs share the HTTP API tag routes).
 */
export function WebSocketSettingsPage() {
  const apiId = useParams().apiId ?? '';
  const [isEditing, setIsEditing] = useState(false);

  return (
    <WebSocketApiLayout apiId={apiId}>
      {(api) => (
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                actions={
                  <Button disabled={!api} onClick={() => setIsEditing(true)}>
                    Edit
                  </Button>
                }
              >
                API details
              </Header>
            }
          >
            <KeyValuePairs
              columns={3}
              items={[
                { label: 'API name', value: api?.name ?? EMPTY_VALUE },
                { label: 'API ID', value: apiId },
                { label: 'Description', value: api?.description ?? EMPTY_VALUE },
                {
                  label: 'Route selection expression',
                  value: api?.routeSelectionExpression || EMPTY_VALUE,
                },
                {
                  label: 'API key selection expression',
                  value: api?.apiKeySelectionExpression || EMPTY_VALUE,
                },
                {
                  label: 'API endpoint',
                  value: api?.apiEndpoint ? (
                    <CopyableValue label="API endpoint" value={api.apiEndpoint} />
                  ) : (
                    EMPTY_VALUE
                  ),
                },
                {
                  label: 'IP address type',
                  value: IP_ADDRESS_TYPE_LABELS[api?.ipAddressType ?? ''] ?? EMPTY_VALUE,
                },
                { label: 'Created', value: formatDateTime(api?.createdDate) },
              ]}
            />
          </Container>
          {api && <ApiTags kind="http" apiId={apiId} apiName={api.name} />}
          {isEditing && api && (
            <EditWebSocketApiModal api={api} onDismiss={() => setIsEditing(false)} />
          )}
        </SpaceBetween>
      )}
    </WebSocketApiLayout>
  );
}
