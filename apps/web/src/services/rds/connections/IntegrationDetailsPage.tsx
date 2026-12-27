import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsTable } from '../../../components/TagsTable';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { RdsStatusIndicator } from '../components/RdsStatusIndicator';
import { rdsPaths } from '../rds-paths';
import { arnAccount, formatDestinationType } from './connections-format';
import { isChangingStatus, useIntegration } from './connections-queries';
import { DeleteIntegrationModal } from './zero-etl/DeleteIntegrationModal';

function copyable(label: string, value: string | null) {
  return value ? <CopyableValue label={label} value={value} /> : EMPTY_VALUE;
}

function EncryptionContext({ pairs }: { pairs: Readonly<Record<string, string>> }) {
  const lines = Object.entries(pairs).map(([key, value]) => `${key}: ${value}`);
  if (lines.length === 0) return <>{EMPTY_VALUE}</>;
  return (
    <>
      {lines.map((line) => (
        <div key={line}>{line}</div>
      ))}
    </>
  );
}

/** Integration details (built without a capture). */
export function IntegrationDetailsPage() {
  const { id: name = '' } = useParams();
  const navigate = useNavigate();
  const integration = useIntegration(name);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  if (integration.isPending) return <LoadingState text="Loading integration" />;
  if (isNotFound(integration.error)) {
    return (
      <NotFoundState
        title="Integration not found"
        message={`The zero-ETL integration ${name} doesn't exist or was deleted.`}
        backHref={rdsPaths.zeroEtl}
        backText="Go to zero-ETL integrations"
      />
    );
  }
  if (integration.error) {
    return (
      <ResourceErrorAlert
        error={integration.error}
        resourceLabel="integration"
        onRetry={() => void integration.refetch()}
      />
    );
  }
  const details = integration.data;
  // ModifyIntegration and DeleteIntegration need an active integration
  const isBusy = isChangingStatus(details.status);

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={isBusy} onClick={() => setIsDeleteOpen(true)}>
              Delete
            </Button>
            <Button
              variant="primary"
              disabled={isBusy}
              onClick={() => navigate(rdsPaths.editIntegration(details.name))}
            >
              Modify
            </Button>
          </SpaceBetween>
        }
      >
        {details.name}
      </Header>
      {details.errors.length > 0 && (
        <Alert type="error" header="Errors">
          {details.errors
            .map((error) => `${error.code ?? ''} ${error.message ?? ''}`.trim())
            .join('; ')}
        </Alert>
      )}
      <Container header={<Header variant="h2">Details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Integration name', value: details.name },
            { label: 'Status', value: <RdsStatusIndicator status={details.status} /> },
            { label: 'Description', value: details.description ?? EMPTY_VALUE },
            { label: 'Integration ARN', value: copyable('Integration ARN', details.arn) },
            { label: 'Creation date', value: formatDateTime(details.createdAt) },
            { label: 'Source ARN', value: copyable('Source ARN', details.sourceArn) },
            { label: 'Destination ARN', value: copyable('Destination ARN', details.targetArn) },
            { label: 'Destination type', value: formatDestinationType(details.targetArn) },
            { label: 'Destination AWS account', value: arnAccount(details.targetArn) },
            { label: 'Data filter', value: details.dataFilter ?? EMPTY_VALUE },
            {
              label: 'KMS key',
              value: details.kmsKeyId ? copyable('KMS key', details.kmsKeyId) : 'AWS owned key',
            },
            {
              label: 'Encryption context',
              value: <EncryptionContext pairs={details.encryptionContext} />,
            },
          ]}
        />
      </Container>
      <TagsTable tags={Object.fromEntries(details.tags.map((tag) => [tag.key, tag.value]))} />
      {isDeleteOpen && (
        <DeleteIntegrationModal
          name={details.name}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={() => navigate(rdsPaths.zeroEtl)}
        />
      )}
    </SpaceBetween>
  );
}
