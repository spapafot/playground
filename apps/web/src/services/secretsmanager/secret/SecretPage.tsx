import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useCallback, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import type { PolicyEdit } from '../policy-edit';
import { secretsManagerApi } from '../secretsmanager-api';
import { formatOwningService, formatUtcDateTime } from '../secretsmanager-format';
import {
  DEFAULT_SECRET_TAB,
  SECRET_TAB_IDS,
  SECRET_TAB_SEARCH_PARAM,
  type SecretTabId,
  secretsManagerPaths,
} from '../secretsmanager-paths';
import { useSecret, useSecretsManagerMutation } from '../secretsmanager-queries';
import type { SecretDetail } from '../secretsmanager-types';
import { OverviewTab } from './OverviewTab';
import { ReplicationTab } from './ReplicationTab';
import { RotationTab } from './RotationTab';
import { secretRestrictions } from './secret-restrictions';
import { SecretDetailsContainer } from './SecretDetailsContainer';
import { SecretTagsTab } from './SecretTagsTab';
import { VersionsTab } from './VersionsTab';

function readTab(searchParams: URLSearchParams): SecretTabId {
  const tab = searchParams.get(SECRET_TAB_SEARCH_PARAM);
  return SECRET_TAB_IDS.find((id) => id === tab) ?? DEFAULT_SECRET_TAB;
}

function ScheduledForDeletionAlert({ secret }: { secret: SecretDetail }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const restore = useSecretsManagerMutation(
    () => secretsManagerApi.restoreSecret(secret.name),
    () => [secret.name],
  );

  function cancelDeletion(): void {
    restore.mutate(undefined, {
      onSuccess: () =>
        notify({ type: 'success', content: `Deletion of secret ${secret.name} canceled.` }),
      onError: (error) => reportError(error, 'Failed to cancel deletion'),
    });
  }

  return (
    <Alert
      type="warning"
      action={
        <DoubleClickGuard>
          <Button loading={restore.isPending} onClick={cancelDeletion}>
            Cancel deletion
          </Button>
        </DoubleClickGuard>
      }
    >
      This secret is scheduled for deletion. It was marked for deletion on{' '}
      {formatUtcDateTime(secret.deletedDate)}.
    </Alert>
  );
}

function ManagedSecretAlert({ owningService }: { owningService: string }) {
  const service = formatOwningService(owningService);
  return (
    <Alert type="info">
      This secret is managed by {service}. You can view it, retrieve its value, rotate it
      immediately, replicate it, and change its tags and resource permissions here. Change
      everything else in {service}.
    </Alert>
  );
}

export function SecretPage() {
  const { name = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { data: secret, error, isPending, refetch } = useSecret(name);
  const refresh = useCallback(() => void refetch(), [refetch]);
  const activeTab = readTab(searchParams);
  // Scheduling a deletion refreshes the secret's queries; the policy must not be one of them
  const [isSchedulingDeletion, setIsSchedulingDeletion] = useState(false);
  const [policyEdit, setPolicyEdit] = useState<PolicyEdit | null>(null);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Secret not found"
        message={`The secret ${name} does not exist in this Region.`}
        backHref={secretsManagerPaths.secrets}
        backText="Go to Secrets"
      />
    );
  }

  function renderContent() {
    if (error) {
      return <ResourceErrorAlert error={error} resourceLabel="secret" onRetry={refresh} />;
    }
    if (isPending || !secret) return <LoadingState text="Loading secret" />;
    const restrictions = secretRestrictions(secret);

    return (
      <SpaceBetween size="l">
        {secret.deletedDate && <ScheduledForDeletionAlert secret={secret} />}
        {secret.owningService && <ManagedSecretAlert owningService={secret.owningService} />}
        <SecretDetailsContainer
          secret={secret}
          restrictions={restrictions}
          onRefresh={refresh}
          onSchedulingDeletionChange={setIsSchedulingDeletion}
        />
        <Tabs
          ariaLabel="Secret details tab"
          activeTabId={activeTab}
          onChange={({ detail }) =>
            navigate(secretsManagerPaths.secret(name, detail.activeTabId as SecretTabId), {
              replace: true,
            })
          }
          tabs={[
            {
              id: 'overview',
              label: 'Overview',
              content: (
                <OverviewTab
                  secret={secret}
                  restrictions={restrictions}
                  canReadPolicy={!isSchedulingDeletion}
                  policyEdit={policyEdit}
                  onPolicyEditChange={setPolicyEdit}
                />
              ),
            },
            {
              id: 'rotation',
              label: 'Rotation',
              content: <RotationTab secret={secret} restrictions={restrictions} />,
            },
            { id: 'versions', label: 'Versions', content: <VersionsTab secretName={name} /> },
            {
              id: 'replication',
              label: 'Replication',
              content: (
                <ReplicationTab secret={secret} restrictions={restrictions} onRefresh={refresh} />
              ),
            },
            {
              id: 'tags',
              label: 'Tags',
              content: <SecretTagsTab secret={secret} restrictions={restrictions} />,
            },
          ]}
        />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout header={<Header variant="h1">{name}</Header>}>{renderContent()}</ContentLayout>
  );
}
