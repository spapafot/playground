import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../../components/RouterLink';
import { TagsTable } from '../../../../components/TagsTable';
import { cloudwatchPaths, LOG_GROUP_TAB_SEARCH_PARAM } from '../../cloudwatch-paths';
import { DeleteLogGroupsModal } from '../log-groups/DeleteLogGroupsModal';
import { EditRetentionModal } from '../log-groups/EditRetentionModal';
import { FIXED_RETENTION_REASON, hasFixedRetention } from '../logs-format';
import { useLogGroup } from '../logs-queries';
import { EditDeletionProtectionModal } from './EditDeletionProtectionModal';
import { BearerTokenModal } from './ingestion/BearerTokenModal';
import { SyslogIngestionModal } from './ingestion/SyslogIngestionModal';
import { LogGroupDetailsSection } from './LogGroupDetailsSection';
import { LogStreamsTab } from './LogStreamsTab';
import { ManageLogGroupTagsModal } from './ManageLogGroupTagsModal';
import { useLogGroupSettings } from './settings/log-settings-queries';
import { logGroupSettingsTabs } from './settings/LogGroupSettingsTabs';

import '../logs.css';

type OpenModal =
  'retention' | 'deletion-protection' | 'bearer-token' | 'syslog' | 'delete' | 'tags' | null;

const EDIT_RETENTION_ACTION = 'edit-retention';
const EDIT_DELETION_PROTECTION_ACTION = 'edit-deletion-protection';
const EDIT_BEARER_TOKEN_ACTION = 'edit-bearer-token';
const SYSLOG_ACTION = 'syslog-ingestion';
const DELETE_ACTION = 'delete';
const DEFAULT_TAB = 'log-streams';

export function LogGroupDetailPage() {
  const { group: logGroupName = '' } = useParams();
  const navigate = useNavigate();
  const followLink = useFollowLink();
  const { data: logGroup, error, isPending, refetch } = useLogGroup(logGroupName);
  const { data: settings } = useLogGroupSettings(logGroupName);
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTabId = searchParams.get(LOG_GROUP_TAB_SEARCH_PARAM) ?? DEFAULT_TAB;

  function openTab(tabId: string): void {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set(LOG_GROUP_TAB_SEARCH_PARAM, tabId);
        return next;
      },
      { replace: true },
    );
  }
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const closeModal = () => setOpenModal(null);
  const isRetentionFixed = logGroup !== undefined && hasFixedRetention(logGroup);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Log group not found"
        message={`The log group ${logGroupName} does not exist.`}
        backHref={cloudwatchPaths.logGroups}
        backText="Go to Log management"
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <ButtonDropdown
                disabled={!logGroup}
                items={[
                  {
                    id: EDIT_RETENTION_ACTION,
                    text: 'Edit retention setting',
                    disabled: isRetentionFixed,
                    disabledReason: isRetentionFixed ? FIXED_RETENTION_REASON : undefined,
                  },
                  { id: EDIT_DELETION_PROTECTION_ACTION, text: 'Edit deletion protection' },
                  {
                    id: EDIT_BEARER_TOKEN_ACTION,
                    text: 'Edit bearer token authentication',
                    disabled: !settings,
                  },
                  { id: SYSLOG_ACTION, text: 'Manage syslog ingestion' },
                  { id: DELETE_ACTION, text: 'Delete log group' },
                ]}
                onItemClick={({ detail }) => {
                  if (detail.id === EDIT_RETENTION_ACTION) setOpenModal('retention');
                  if (detail.id === EDIT_DELETION_PROTECTION_ACTION) {
                    setOpenModal('deletion-protection');
                  }
                  if (detail.id === EDIT_BEARER_TOKEN_ACTION) setOpenModal('bearer-token');
                  if (detail.id === SYSLOG_ACTION) setOpenModal('syslog');
                  if (detail.id === DELETE_ACTION) setOpenModal('delete');
                }}
              >
                Actions
              </ButtonDropdown>
              <Button href={cloudwatchPaths.logsInsightsFor([logGroupName])} onFollow={followLink}>
                View in Logs Insights
              </Button>
              <Button
                href={cloudwatchPaths.liveTailFor({ logGroupNames: [logGroupName] })}
                onFollow={followLink}
              >
                Start tailing
              </Button>
              <Button
                variant="primary"
                href={cloudwatchPaths.searchLogGroup(logGroupName)}
                onFollow={followLink}
              >
                Search log group
              </Button>
            </SpaceBetween>
          }
        >
          {logGroupName}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="log group"
            onRetry={() => void refetch()}
          />
        )}
        {isPending && <LoadingState text="Loading log group" />}
        {logGroup && (
          <LogGroupDetailsSection logGroup={logGroup} settings={settings} onOpenTab={openTab} />
        )}
        {logGroup && (
          <Tabs
            ariaLabel="Log group tabs"
            activeTabId={activeTabId}
            onChange={({ detail }) => openTab(detail.activeTabId)}
            tabs={[
              {
                id: 'log-streams',
                label: 'Log streams',
                content: <LogStreamsTab logGroupName={logGroupName} />,
              },
              {
                id: 'tags',
                label: 'Tags',
                content: (
                  <TagsTable
                    tags={logGroup.tags}
                    emptyDescription="No tags are associated with this log group."
                    actions={<Button onClick={() => setOpenModal('tags')}>Manage tags</Button>}
                  />
                ),
              },
              ...logGroupSettingsTabs(logGroupName, logGroup.logGroupClass),
            ]}
          />
        )}
      </SpaceBetween>
      {logGroup && openModal === 'retention' && (
        <EditRetentionModal
          logGroupNames={[logGroupName]}
          initialRetentionInDays={logGroup.retentionInDays}
          onDismiss={closeModal}
        />
      )}
      {logGroup && openModal === 'deletion-protection' && (
        <EditDeletionProtectionModal
          logGroupName={logGroupName}
          isEnabled={logGroup.deletionProtection}
          onDismiss={closeModal}
        />
      )}
      {settings && openModal === 'bearer-token' && (
        <BearerTokenModal
          logGroupName={logGroupName}
          isEnabled={settings.bearerTokenAuthentication}
          onDismiss={closeModal}
        />
      )}
      {logGroup && openModal === 'syslog' && (
        <SyslogIngestionModal logGroupName={logGroupName} onDismiss={closeModal} />
      )}
      {openModal === 'delete' && (
        <DeleteLogGroupsModal
          logGroupNames={[logGroupName]}
          onDeleted={(deletedNames) => {
            if (deletedNames.includes(logGroupName)) navigate(cloudwatchPaths.logGroups);
          }}
          onDismiss={closeModal}
        />
      )}
      {logGroup && openModal === 'tags' && (
        <ManageLogGroupTagsModal logGroup={logGroup} onDismiss={closeModal} />
      )}
    </ContentLayout>
  );
}
