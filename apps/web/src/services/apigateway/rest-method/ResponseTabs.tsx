import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import type {
  RestIntegrationResponse,
  RestMethodDetail,
  RestMethodResponse,
} from '../apigateway-types';
import { ConfirmDeleteModal } from '../rest-api/ConfirmDeleteModal';
import { CONTENT_HANDLING_OPTIONS } from './integration-request-model';
import { selectionPatternLabel } from './response-models';
import { useDeleteIntegrationResponse, useDeleteMethodResponse } from './rest-method-queries';
import type { MethodKey } from './rest-method-types';

export const PROXY_RESPONSE_NOTE =
  'Proxy integrations cannot be configured to transform responses.';

interface TabProps {
  methodKey: MethodKey;
  method: RestMethodDetail;
}

/** Keeps the status code in the modal state, so the flash survives the row going away. */
type OpenModal = { kind: 'delete'; statusCode: string } | null;

function listOrDash(values: string[]): string {
  return values.length > 0 ? values.join(', ') : EMPTY_VALUE;
}

function ResponseTable<Response extends { statusCode: string }>({
  title,
  resourceLabel,
  responses,
  columns,
  onCreate,
  onEdit,
  onDelete,
  createDisabled,
}: {
  title: string;
  /** "method response" or "integration response", for the button labels. */
  resourceLabel: string;
  responses: Response[];
  columns: { id: string; header: string; cell: (response: Response) => string }[];
  onCreate: () => void;
  onEdit: (statusCode: string) => void;
  onDelete: (statusCode: string) => void;
  createDisabled?: boolean;
}) {
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const selected = responses.filter((response) => response.statusCode === selectedCode);
  return (
    <Table
      variant="container"
      selectionType="single"
      selectedItems={selected}
      onSelectionChange={({ detail }) =>
        setSelectedCode(detail.selectedItems[0]?.statusCode ?? null)
      }
      trackBy="statusCode"
      items={responses}
      columnDefinitions={columns}
      header={
        <Header
          variant="h2"
          counter={`(${responses.length})`}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                ariaLabel={`Delete ${resourceLabel}`}
                disabled={selected.length === 0}
                onClick={() => selectedCode && onDelete(selectedCode)}
              >
                Delete
              </Button>
              <Button
                ariaLabel={`Edit ${resourceLabel}`}
                disabled={selected.length === 0}
                onClick={() => selectedCode && onEdit(selectedCode)}
              >
                Edit
              </Button>
              <Button variant="primary" disabled={createDisabled} onClick={onCreate}>
                Create response
              </Button>
            </SpaceBetween>
          }
        >
          {title}
        </Header>
      }
      empty={<Box textAlign="center">No responses</Box>}
    />
  );
}

function DeleteResponseModal({
  kind,
  statusCode,
  pending,
  onConfirm,
  onDismiss,
}: {
  kind: string;
  statusCode: string;
  pending: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  return (
    <ConfirmDeleteModal
      title={`Delete ${kind}?`}
      loading={pending}
      onConfirm={onConfirm}
      onDismiss={onDismiss}
    >
      Are you sure you want to delete the {kind} for status code <b>{statusCode}</b>? You can&apos;t
      undo this action.
    </ConfirmDeleteModal>
  );
}

export function MethodResponseTab({ methodKey, method }: TabProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteResponse = useDeleteMethodResponse(methodKey);
  const [modal, setModal] = useState<OpenModal>(null);
  const { apiId, resourceId, httpMethod } = methodKey;

  function confirmDelete(statusCode: string): void {
    deleteResponse.mutate(statusCode, {
      onSuccess: () =>
        notify({ type: 'success', content: `Successfully deleted method response ${statusCode}.` }),
      onError: (error) => reportError(error, `Failed to delete method response ${statusCode}`),
      onSettled: () => setModal(null),
    });
  }

  return (
    <>
      <ResponseTable<RestMethodResponse>
        title="Method responses"
        resourceLabel="method response"
        responses={method.methodResponses}
        columns={[
          { id: 'status', header: 'HTTP status code', cell: (response) => response.statusCode },
          {
            id: 'headers',
            header: 'Response headers',
            cell: (response) => listOrDash(Object.keys(response.headers)),
          },
          {
            id: 'body',
            header: 'Response body',
            cell: (response) =>
              listOrDash(
                Object.entries(response.models).map(([type, model]) => `${type}: ${model}`),
              ),
          },
        ]}
        onCreate={() =>
          navigate(apigatewayPaths.restCreateMethodResponse(apiId, resourceId, httpMethod))
        }
        onEdit={(statusCode) =>
          navigate(
            apigatewayPaths.restEditMethodResponse(apiId, resourceId, httpMethod, statusCode),
          )
        }
        onDelete={(statusCode) => setModal({ kind: 'delete', statusCode })}
      />
      {modal && (
        <DeleteResponseModal
          kind="method response"
          statusCode={modal.statusCode}
          pending={deleteResponse.isPending}
          onConfirm={() => confirmDelete(modal.statusCode)}
          onDismiss={() => setModal(null)}
        />
      )}
    </>
  );
}

export function IntegrationResponseTab({ methodKey, method }: TabProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteResponse = useDeleteIntegrationResponse(methodKey);
  const [modal, setModal] = useState<OpenModal>(null);
  const { apiId, resourceId, httpMethod } = methodKey;

  if (method.integration?.proxy) {
    return <Alert type="info">{PROXY_RESPONSE_NOTE}</Alert>;
  }
  if (!method.integration) {
    return <Alert type="info">Set up an integration request before its responses.</Alert>;
  }

  function confirmDelete(statusCode: string): void {
    deleteResponse.mutate(statusCode, {
      onSuccess: () =>
        notify({
          type: 'success',
          content: `Successfully deleted integration response ${statusCode}.`,
        }),
      onError: (error) => reportError(error, `Failed to delete integration response ${statusCode}`),
      onSettled: () => setModal(null),
    });
  }

  return (
    <>
      <ResponseTable<RestIntegrationResponse>
        title="Integration responses"
        resourceLabel="integration response"
        responses={method.integrationResponses}
        columns={[
          {
            id: 'status',
            header: 'Method response status code',
            cell: (response) => response.statusCode,
          },
          {
            id: 'pattern',
            header: selectionPatternLabel(method.integration.kind),
            cell: (response) => response.selectionPattern ?? 'Default',
          },
          {
            id: 'contentHandling',
            header: 'Content handling',
            cell: (response) =>
              CONTENT_HANDLING_OPTIONS.find(
                (option) => option.value === (response.contentHandling ?? 'PASSTHROUGH'),
              )?.label ?? EMPTY_VALUE,
          },
          {
            id: 'headers',
            header: 'Header mappings',
            cell: (response) =>
              listOrDash(
                Object.entries(response.headerMappings).map(([name, value]) => `${name}: ${value}`),
              ),
          },
          {
            id: 'templates',
            header: 'Mapping templates',
            cell: (response) => listOrDash(Object.keys(response.templates)),
          },
        ]}
        createDisabled={method.methodResponses.length === 0}
        onCreate={() =>
          navigate(apigatewayPaths.restCreateIntegrationResponse(apiId, resourceId, httpMethod))
        }
        onEdit={(statusCode) =>
          navigate(
            apigatewayPaths.restEditIntegrationResponse(apiId, resourceId, httpMethod, statusCode),
          )
        }
        onDelete={(statusCode) => setModal({ kind: 'delete', statusCode })}
      />
      {modal && (
        <DeleteResponseModal
          kind="integration response"
          statusCode={modal.statusCode}
          pending={deleteResponse.isPending}
          onConfirm={() => confirmDelete(modal.statusCode)}
          onDismiss={() => setModal(null)}
        />
      )}
    </>
  );
}
