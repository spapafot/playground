import Alert from '@cloudscape-design/components/alert';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useCallback, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import type { PolicyEdit } from '../policy-edit';
import { formatOwningService } from '../secretsmanager-format';
import {
  DEFAULT_SECRET_TAB,
  SECRET_TAB_IDS,
  SECRET_TAB_SEARCH_PARAM,
  type SecretTabId,
  secretsManagerPaths,
} from '../secretsmanager-paths';
import { useSecret } from '../secretsmanager-queries';
import { OverviewTab } from './OverviewTab';
import { ReplicationTab } from './ReplicationTab';
import { RotationTab } from './RotationTab';
import { SecretDetailsContainer } from './SecretDetailsContainer';
import { SecretTagsTab } from './SecretTagsTab';
import { VersionsTab } from './VersionsTab';

function readTab(searchParams: URLSearchParams): SecretTabId {
  const tab = searchParams.get(SECRET_TAB_SEARCH_PARAM);
  return SECRET_TAB_IDS.find((id) => id === tab) ?? DEFAULT_SECRET_TAB;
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

  // A link can name the secret by its ARN. The dialogs refresh the secret by its name
  if (secret && secret.name !== name) {
    return <Navigate to={secretsManagerPaths.secret(secret.name, activeTab)} replace />;
  }

  function renderContent() {
    if (error) {
      return <ResourceErrorAlert error={error} resourceLabel="secret" onRetry={refresh} />;
    }
    if (isPending || !secret) return <LoadingState text="Loading secret" />;
    const details = (
      <SecretDetailsContainer
        secret={secret}
        onRefresh={refresh}
        onSchedulingDeletionChange={setIsSchedulingDeletion}
      />
    );
    if (secret.deletedDate) {
      // The emulator refuses everything that the tabs offer, and the console has none either
      return (
        <SpaceBetween size="l">
          <Alert type="info">This secret has been scheduled for deletion.</Alert>
          {details}
        </SpaceBetween>
      );
    }

    return (
      <SpaceBetween size="l">
        {secret.owningService && <ManagedSecretAlert owningService={secret.owningService} />}
        {details}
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
                  canReadPolicy={!isSchedulingDeletion}
                  policyEdit={policyEdit}
                  onPolicyEditChange={setPolicyEdit}
                />
              ),
            },
            {
              id: 'rotation',
              label: 'Rotation',
              content: <RotationTab secret={secret} />,
            },
            { id: 'versions', label: 'Versions', content: <VersionsTab secretName={name} /> },
            {
              id: 'replication',
              label: 'Replication',
              content: <ReplicationTab secret={secret} onRefresh={refresh} />,
            },
            {
              id: 'tags',
              label: 'Tags',
              content: <SecretTagsTab secret={secret} />,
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
