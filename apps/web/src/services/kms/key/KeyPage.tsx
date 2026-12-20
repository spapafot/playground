import Alert from '@cloudscape-design/components/alert';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useEffect } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { KeyActions } from '../keys/KeyActions';
import { GrantsTab } from '../grants/GrantsTab';
import { KeyMaterialTab } from '../key-material/KeyMaterialTab';
import {
  KEY_TAB_SEARCH_PARAM,
  KEY_TAB_TITLES,
  keyManagerOfPath,
  keyTabsFor,
  kmsPaths,
  readKeyTab,
  type KeyTabId,
} from '../kms-paths';
import { useKey } from '../kms-queries';
import type { KeyDetail } from '../kms-types';
import { AliasesTab } from './AliasesTab';
import { CryptographicConfigurationTab } from './CryptographicConfigurationTab';
import { GeneralConfiguration } from './GeneralConfiguration';
import { KeyPolicyTab } from './KeyPolicyTab';
import { KeyRotationTab } from './KeyRotationTab';
import { KeyTagsTab } from './KeyTagsTab';
import { PublicKeyTab } from './PublicKeyTab';

const AWS_MANAGED_KEYS_HELP_URL =
  'https://docs.aws.amazon.com/kms/latest/developerguide/concepts.html#aws-managed-key';

function tabContent(tab: KeyTabId, keyDetail: KeyDetail, editable: boolean) {
  switch (tab) {
    case 'keyPolicy':
      return (
        <KeyPolicyTab
          keyId={keyDetail.keyId}
          viewOnly={keyDetail.keyManager === 'AWS'}
          editable={editable}
        />
      );
    case 'cryptographicConfiguration':
      return <CryptographicConfigurationTab keySummary={keyDetail} />;
    case 'publicKey':
      return (
        <PublicKeyTab
          keyId={keyDetail.keyId}
          pendingDeletion={keyDetail.keyState === 'PendingDeletion'}
        />
      );
    case 'keyMaterial':
      return <KeyMaterialTab keySummary={keyDetail} editable={editable} />;
    case 'tags':
      return <KeyTagsTab keyId={keyDetail.keyId} editable={editable} />;
    case 'keyRotation':
      return (
        <KeyRotationTab
          keyId={keyDetail.keyId}
          editable={editable}
          keyEnabled={keyDetail.keyState === 'Enabled'}
        />
      );
    case 'aliases':
      return <AliasesTab keyId={keyDetail.keyId} editable={editable} />;
    case 'grants':
      return <GrantsTab keySummary={keyDetail} editable={editable} />;
  }
}

/**
 * A key's page. AWS managed keys are view-only, as captured on aws/sns, whatever list the route
 * belongs to; the customer managed page adds its actions and tabs (built without a capture).
 */
export function KeyPage() {
  const { keyId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { data: keyDetail, error, isPending, refetch } = useKey(keyId);
  const requestedTab = searchParams.get(KEY_TAB_SEARCH_PARAM);

  // Move a key to its own manager's list and to a tab its page has, so the breadcrumbs, the side
  // navigation and the document title match what the page shows
  useEffect(() => {
    if (!keyDetail) return;
    const manager = keyDetail.keyManager;
    const tabExists = keyTabsFor(keyDetail).some((id) => id === requestedTab);
    if (keyManagerOfPath(pathname) === manager && (requestedTab === null || tabExists)) return;
    const tab = tabExists ? (requestedTab as KeyTabId) : undefined;
    navigate(kmsPaths.key(keyDetail.keyId, manager, tab), { replace: true });
  }, [keyDetail, pathname, requestedTab, navigate]);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Key not found"
        message={`The key ${keyId} does not exist in this Region.`}
        backHref={kmsPaths.customerKeys}
        backText="Go to Customer managed keys"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="key" onRetry={() => void refetch()} />
      );
    }
    if (isPending || !keyDetail) return <LoadingState text="Loading key" />;

    const isAwsManaged = keyDetail.keyManager === 'AWS';
    // Every change to a key pending deletion is refused by KMS
    const editable = !isAwsManaged && keyDetail.keyState !== 'PendingDeletion';
    const tabIds = keyTabsFor(keyDetail);
    const activeTab = readKeyTab(searchParams, keyDetail);
    const tabs: TabsProps.Tab[] = tabIds.map((id) => ({
      id,
      label: KEY_TAB_TITLES[id],
      content: tabContent(id, keyDetail, editable),
    }));

    return (
      <SpaceBetween size="l">
        {isAwsManaged && (
          <Alert type="info">
            This AWS managed key is created, managed and used on your behalf by an AWS service. You
            have permission to view the AWS managed keys in your account and audit their use in AWS
            CloudTrail logs. However, you cannot change any properties of AWS managed keys, rotate
            them, change their key policies, or schedule them for deletion.{' '}
            <Link external href={AWS_MANAGED_KEYS_HELP_URL}>
              Learn more
            </Link>
          </Alert>
        )}
        <GeneralConfiguration
          keyDetail={keyDetail}
          canEditDescription={!isAwsManaged}
          editable={editable}
        />
        <Tabs
          activeTabId={activeTab}
          onChange={({ detail }) =>
            navigate(
              kmsPaths.key(keyDetail.keyId, keyDetail.keyManager, detail.activeTabId as KeyTabId),
              { replace: true },
            )
          }
          tabs={tabs}
        />
      </SpaceBetween>
    );
  }

  const showsActions = keyDetail !== undefined && keyDetail.keyManager === 'CUSTOMER';

  return (
    <ContentLayout
      header={
        <Header variant="h1" actions={showsActions ? <KeyActions keys={[keyDetail]} /> : undefined}>
          {keyId}
        </Header>
      }
    >
      {renderContent()}
    </ContentLayout>
  );
}
