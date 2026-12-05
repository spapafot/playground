import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { functionNameFromArn } from '../apigateway-format';
import { apigatewayPaths } from '../apigateway-paths';
import { useDeleteMethod, useRestMethod, useRestResources } from '../apigateway-queries';
import type { RestIntegrationSummary, RestMethodDetail } from '../apigateway-types';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { MethodTestTab } from './MethodTestTab';
import {
  formatApiKeyRequired,
  formatAuthorization,
  formatBoolean,
  formatIntegrationSummary,
  formatRestIntegrationType,
  formatTimeout,
} from './rest-api-model';
import { RestApiLayout } from './RestApiLayout';

const EXECUTION_COLUMNS = 4;
const SETTINGS_COLUMNS = 3;
const PROXY_RESPONSE_NOTE = 'Proxy integrations cannot be configured to transform responses.';

function LambdaFunctionLink({ functionArn }: { functionArn: string }) {
  return (
    <RouterLink href={apigatewayPaths.lambdaFunction(functionNameFromArn(functionArn))}>
      {functionArn}
    </RouterLink>
  );
}

function formatStatusCodes(statusCodes: string[], integration: RestIntegrationSummary | null) {
  if (integration?.proxy) return PROXY_RESPONSE_NOTE;
  return statusCodes.length > 0 ? statusCodes.join(', ') : EMPTY_VALUE;
}

function MethodExecution({ method }: { method: RestMethodDetail }) {
  const { integration } = method;
  return (
    <KeyValuePairs
      columns={EXECUTION_COLUMNS}
      items={[
        {
          label: 'Method request',
          value: `Authorization: ${formatAuthorization(method.authorizationType)}. API key: ${formatApiKeyRequired(method.apiKeyRequired)}.`,
        },
        {
          label: 'Integration request',
          value: (
            <SpaceBetween size="xxs">
              <span>{formatIntegrationSummary(integration)}</span>
              {integration?.functionArn && (
                <LambdaFunctionLink functionArn={integration.functionArn} />
              )}
              {integration?.kind === 'http' && integration.uri && <span>{integration.uri}</span>}
            </SpaceBetween>
          ),
        },
        {
          label: 'Integration response',
          value: formatStatusCodes(method.integrationResponseStatusCodes, integration),
        },
        {
          label: 'Method response',
          value: formatStatusCodes(method.methodResponseStatusCodes, integration),
        },
      ]}
    />
  );
}

function MethodRequestTab({ method }: { method: RestMethodDetail }) {
  return (
    <Container header={<Header variant="h2">Method request settings</Header>}>
      <KeyValuePairs
        columns={SETTINGS_COLUMNS}
        items={[
          { label: 'Authorization', value: formatAuthorization(method.authorizationType) },
          { label: 'Request validator', value: method.requestValidatorId ?? 'None' },
          { label: 'API key required', value: formatBoolean(method.apiKeyRequired) },
          {
            label: 'SDK operation name',
            value: method.operationName ?? 'Generated based on method and path',
          },
        ]}
      />
    </Container>
  );
}

function integrationItems(integration: RestIntegrationSummary): KeyValuePairsProps.Item[] {
  const items: KeyValuePairsProps.Item[] = [
    { label: 'Integration type', value: formatRestIntegrationType(integration) },
  ];
  if (integration.kind === 'lambda') {
    items.push(
      { label: 'Lambda proxy integration', value: formatBoolean(integration.proxy) },
      {
        label: 'Lambda function',
        value: integration.functionArn ? (
          <LambdaFunctionLink functionArn={integration.functionArn} />
        ) : (
          EMPTY_VALUE
        ),
      },
    );
  }
  if (integration.kind === 'http') {
    items.push(
      { label: 'HTTP proxy integration', value: formatBoolean(integration.proxy) },
      { label: 'HTTP method', value: integration.httpMethod ?? EMPTY_VALUE },
      { label: 'Endpoint URL', value: integration.uri ?? EMPTY_VALUE },
    );
  }
  if (integration.kind === 'aws' || integration.kind === 'other') {
    items.push({ label: 'URI', value: integration.uri ?? EMPTY_VALUE });
  }
  items.push({ label: 'Timeout', value: formatTimeout(integration.timeoutInMillis) });
  return items;
}

function IntegrationRequestTab({ method }: { method: RestMethodDetail }) {
  const { integration } = method;
  if (!integration) {
    return (
      <Alert type="info" header="No integration">
        No integration is set up for this method. Delete the method and create it again with an
        integration.
      </Alert>
    );
  }
  const templates = Object.entries(integration.requestTemplates);
  return (
    <Container header={<Header variant="h2">Integration request settings</Header>}>
      <SpaceBetween size="l">
        <KeyValuePairs columns={SETTINGS_COLUMNS} items={integrationItems(integration)} />
        {templates.map(([contentType, template]) => (
          <FormField key={contentType} label={`Mapping template: ${contentType}`}>
            <JsonBlock text={template} label={`Mapping template ${contentType}`} />
          </FormField>
        ))}
      </SpaceBetween>
    </Container>
  );
}

interface MethodContentProps {
  apiId: string;
  resourceId: string;
  httpMethod: string;
}

function MethodContent({ apiId, resourceId, httpMethod }: MethodContentProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: method, error, isPending, refetch } = useRestMethod(apiId, resourceId, httpMethod);
  const resources = useRestResources(apiId);
  const deleteMethod = useDeleteMethod(apiId, resourceId);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [activeTabId, setActiveTabId] = useState('method-request');
  const path = resources.data?.find((resource) => resource.id === resourceId)?.path ?? resourceId;

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Method not found"
        message={`The resource ${path} has no ${httpMethod} method.`}
        backHref={apigatewayPaths.restResource(apiId, resourceId)}
        backText="Back to the resource"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="method" onRetry={() => void refetch()} />
    );
  }
  if (isPending) {
    return <LoadingState text="Loading method" />;
  }

  function confirmDelete(): void {
    deleteMethod.mutate(httpMethod, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Method ${httpMethod} on ${path} deleted successfully.`,
        });
        navigate(apigatewayPaths.restResource(apiId, resourceId));
      },
      onError: (deleteError) => reportError(deleteError, `Failed to delete method ${httpMethod}`),
      onSettled: () => setIsDeleteOpen(false),
    });
  }

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            actions={<Button onClick={() => setIsDeleteOpen(true)}>Delete</Button>}
          >
            {`${path} - ${httpMethod} - Method execution`}
          </Header>
        }
      >
        <MethodExecution method={method} />
      </Container>
      <Tabs
        activeTabId={activeTabId}
        onChange={({ detail }) => setActiveTabId(detail.activeTabId)}
        ariaLabel="Method settings"
        tabs={[
          {
            id: 'method-request',
            label: 'Method request',
            content: <MethodRequestTab method={method} />,
          },
          {
            id: 'integration-request',
            label: 'Integration request',
            content: <IntegrationRequestTab method={method} />,
          },
          {
            id: 'test',
            label: 'Test',
            content: (
              <MethodTestTab
                apiId={apiId}
                resourceId={resourceId}
                httpMethod={httpMethod}
                path={path}
              />
            ),
          },
        ]}
      />
      {isDeleteOpen && (
        <ConfirmDeleteModal
          title="Delete method?"
          loading={deleteMethod.isPending}
          onConfirm={confirmDelete}
          onDismiss={() => setIsDeleteOpen(false)}
        >
          Are you sure you want to delete the <b>{httpMethod}</b> method of <b>{path}</b>? You
          can&apos;t undo this action.
        </ConfirmDeleteModal>
      )}
    </SpaceBetween>
  );
}

/** Built without a capture: method execution summary, settings tabs and the Test tab. */
export function MethodDetailPage() {
  const { apiId = '', resourceId = '', httpMethod = '' } = useParams();

  return (
    <RestApiLayout apiId={apiId}>
      {() => <MethodContent apiId={apiId} resourceId={resourceId} httpMethod={httpMethod} />}
    </RestApiLayout>
  );
}
