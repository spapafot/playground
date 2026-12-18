import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { ConfirmModal } from '../components/ConfirmModal';
import { formatRelativeTime } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { useDeleteFunctionUrl, useFunctionUrl } from '../lambda-queries';
import type { FunctionDetail, FunctionUrlCors } from '../lambda-types';

function RelativeTime({ value }: { value: string | null }) {
  return <span title={formatDateTime(value)}>{formatRelativeTime(value)}</span>;
}

function listOrEmpty(values: string[]): string {
  return values.length > 0 ? values.join(', ') : EMPTY_VALUE;
}

function corsItems(cors: FunctionUrlCors) {
  return [
    { label: 'Allow origin', value: listOrEmpty(cors.allowOrigins) },
    { label: 'Allow methods', value: listOrEmpty(cors.allowMethods) },
    { label: 'Allow headers', value: listOrEmpty(cors.allowHeaders) },
    { label: 'Expose headers', value: listOrEmpty(cors.exposeHeaders) },
    { label: 'Max age', value: cors.maxAge === null ? EMPTY_VALUE : `${cors.maxAge} seconds` },
    { label: 'Allow credentials', value: cors.allowCredentials ? 'Yes' : 'No' },
  ];
}

export function FunctionUrlSection({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { functionName } = functionDetail;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: urlConfig, error, isPending, refetch } = useFunctionUrl(functionName);
  const deleteUrl = useDeleteFunctionUrl(functionName);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const goToEdit = () => navigate(lambdaPaths.editFunctionUrl(functionName));

  function confirmDelete(): void {
    deleteUrl.mutate(undefined, {
      onSuccess: () =>
        notify({ type: 'success', content: `Function URL deleted for function ${functionName}.` }),
      onError: (deleteError) => reportError(deleteError, 'Failed to delete the function URL'),
      onSettled: () => setIsDeleteOpen(false),
    });
  }

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="function URL"
          onRetry={() => void refetch()}
        />
      )}
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Function URL" />}
            actions={
              urlConfig && (
                <SpaceBetween direction="horizontal" size="xs">
                  <Button onClick={() => setIsDeleteOpen(true)}>Delete</Button>
                  <Button onClick={goToEdit}>Edit</Button>
                </SpaceBetween>
              )
            }
          >
            Function URL
          </Header>
        }
      >
        {isPending && <LoadingState text="Loading function URL" />}
        {!isPending && !urlConfig && !error && (
          <EmptyState
            title="No Function URL"
            description="No Function URL is configured for this function."
            action={<Button onClick={goToEdit}>Create function URL</Button>}
          />
        )}
        {urlConfig && (
          <SpaceBetween size="l">
            <KeyValuePairs
              columns={3}
              items={[
                {
                  label: 'Function URL',
                  value: (
                    <Link external href={urlConfig.functionUrl}>
                      {urlConfig.functionUrl}
                    </Link>
                  ),
                },
                { label: 'Auth type', value: urlConfig.authType },
                {
                  label: 'Invoke mode',
                  info: <InfoLink topic="Invoke mode" />,
                  value: urlConfig.invokeMode ?? EMPTY_VALUE,
                },
                { label: 'Creation time', value: <RelativeTime value={urlConfig.creationTime} /> },
                {
                  label: 'Last modified',
                  value: <RelativeTime value={urlConfig.lastModifiedTime} />,
                },
                { label: 'CORS', value: urlConfig.cors ? 'Enabled' : 'Not enabled' },
                ...(urlConfig.cors ? corsItems(urlConfig.cors) : []),
              ]}
            />
            <Alert type="info">
              The emulator serves function URLs over HTTPS with its own certificate authority, so
              the browser warns until that CA is trusted.
            </Alert>
          </SpaceBetween>
        )}
      </Container>
      {isDeleteOpen && (
        <ConfirmModal
          title="Delete function URL"
          confirmLabel="Delete"
          loading={deleteUrl.isPending}
          onConfirm={confirmDelete}
          onDismiss={() => setIsDeleteOpen(false)}
        >
          The URL stops working right away. A new URL created later gets a different address.
        </ConfirmModal>
      )}
    </SpaceBetween>
  );
}
