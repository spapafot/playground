import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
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
import { IntegrationRequestTab, MethodRequestTab } from '../rest-method/RequestTabs';
import {
  IntegrationResponseTab,
  MethodResponseTab,
  PROXY_RESPONSE_NOTE,
} from '../rest-method/ResponseTabs';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { MethodTestTab } from './MethodTestTab';
import {
  formatApiKeyRequired,
  formatAuthorization,
  formatIntegrationSummary,
} from './rest-api-model';
import { RestApiLayout } from './RestApiLayout';

const EXECUTION_COLUMNS = 4;
/** The open tab is kept in the URL, so the edit pages can return to it. */
const TAB_PARAMETER = 'tab';

function LambdaFunctionLink({ functionArn }: { functionArn: string }) {
  return (
    <RouterLink href={apigatewayPaths.lambdaFunction(functionNameFromArn(functionArn))}>
      {functionArn}
    </RouterLink>
  );
}

function formatStatusCodes(
  responses: { statusCode: string }[],
  integration: RestIntegrationSummary | null,
) {
  if (integration?.proxy) return PROXY_RESPONSE_NOTE;
  return responses.length > 0
    ? responses.map((response) => response.statusCode).join(', ')
    : EMPTY_VALUE;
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
          value: formatStatusCodes(method.integrationResponses, integration),
        },
        {
          label: 'Method response',
          value: formatStatusCodes(method.methodResponses, integration),
        },
      ]}
    />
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
  const methodKey = { apiId, resourceId, httpMethod };
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTabId = searchParams.get(TAB_PARAMETER) ?? 'method-request';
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
        onChange={({ detail }) =>
          setSearchParams({ [TAB_PARAMETER]: detail.activeTabId }, { replace: true })
        }
        ariaLabel="Method settings"
        tabs={[
          {
            id: 'method-request',
            label: 'Method request',
            content: <MethodRequestTab methodKey={methodKey} method={method} />,
          },
          {
            id: 'integration-request',
            label: 'Integration request',
            content: <IntegrationRequestTab methodKey={methodKey} method={method} />,
          },
          {
            id: 'integration-response',
            label: 'Integration response',
            content: <IntegrationResponseTab methodKey={methodKey} method={method} />,
          },
          {
            id: 'method-response',
            label: 'Method response',
            content: <MethodResponseTab methodKey={methodKey} method={method} />,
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

/** Built without a capture: method execution summary, the request and response tabs and Test. */
export function MethodDetailPage() {
  const { apiId = '', resourceId = '', httpMethod = '' } = useParams();

  return (
    <RestApiLayout apiId={apiId}>
      {() => <MethodContent apiId={apiId} resourceId={resourceId} httpMethod={httpMethod} />}
    </RestApiLayout>
  );
}
