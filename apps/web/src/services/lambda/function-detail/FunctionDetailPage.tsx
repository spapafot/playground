import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { AliasesTab } from '../aliases/AliasesTab';
import { ThrottleModal } from '../concurrency/ThrottleModal';
import { CodeTab } from '../code/CodeTab';
import { DurableExecutionsTab } from '../durable-executions/DurableExecutionsTab';
import { ConfigurationTab } from '../configuration/ConfigurationTab';
import { DeleteFunctionModal } from '../functions/DeleteFunctionModal';
import { lambdaPaths, TAB_SEARCH_PARAM, type FunctionTabId } from '../lambda-paths';
import { useFunction } from '../lambda-queries';
import type { FunctionDetail } from '../lambda-types';
import { MonitorTab } from '../monitor/MonitorTab';
import { TestTab } from '../test-tab/TestTab';
import { PublishVersionModal } from '../versions/PublishVersionModal';
import { VersionsTab } from '../versions/VersionsTab';
import { FunctionOverview } from './FunctionOverview';

const PUBLISH_VERSION_ACTION = 'publish-version';
const CREATE_ALIAS_ACTION = 'create-alias';
const DELETE_FUNCTION_ACTION = 'delete-function';
const DEFAULT_TAB: FunctionTabId = 'code';
// A published version has no aliases or versions of its own, and its settings are read-only
const VERSION_TABS: FunctionTabId[] = ['code', 'testing', 'monitoring', 'configure'];

type OpenModal = 'publish' | 'delete' | 'throttle' | null;

function buildTabs(detail: FunctionDetail, version: string | undefined): TabsProps.Tab[] {
  const tabs: TabsProps.Tab[] = [
    {
      id: 'code',
      label: 'Code',
      content: <CodeTab functionDetail={detail} qualifier={version} />,
    },
    {
      id: 'testing',
      label: 'Test',
      content: <TestTab functionDetail={detail} qualifier={version} />,
    },
    {
      id: 'monitoring',
      label: 'Monitor',
      content: <MonitorTab functionDetail={detail} version={version} />,
    },
    {
      id: 'configure',
      label: 'Configuration',
      content: <ConfigurationTab functionDetail={detail} version={version} />,
    },
    { id: 'aliases', label: 'Aliases', content: <AliasesTab functionName={detail.functionName} /> },
    {
      id: 'versions',
      label: 'Versions',
      content: <VersionsTab functionName={detail.functionName} />,
    },
    ...(detail.durable
      ? [
          {
            id: 'durableExecutions',
            label: 'Durable executions',
            content: <DurableExecutionsTab functionName={detail.functionName} />,
          },
        ]
      : []),
  ];
  return version ? tabs.filter((tab) => VERSION_TABS.includes(tab.id as FunctionTabId)) : tabs;
}

/** The function page; with a :version route parameter it shows that published version. */
export function FunctionDetailPage() {
  const { name: functionName = '', version } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: detail, error, isPending, refetch } = useFunction(functionName, version);
  const [openModal, setOpenModal] = useState<OpenModal>(null);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title={version ? 'Version not found' : 'Function not found'}
        message={
          version
            ? `Version ${version} of the function ${functionName} does not exist.`
            : `The function ${functionName} does not exist.`
        }
        backHref={version ? lambdaPaths.function(functionName, 'versions') : lambdaPaths.functions}
        backText={version ? 'Go to Versions' : 'Go to Event Functions'}
      />
    );
  }

  const tabs = detail ? buildTabs(detail, version) : [];
  const requestedTab = searchParams.get(TAB_SEARCH_PARAM) ?? DEFAULT_TAB;
  const activeTabId = tabs.some((tab) => tab.id === requestedTab) ? requestedTab : DEFAULT_TAB;
  const title = version ? `${functionName}:${version}` : functionName;

  function selectTab(tabId: string): void {
    // Each tab keeps its own query parameters, such as the Configuration section
    setSearchParams({ [TAB_SEARCH_PARAM]: tabId });
  }

  function runAction(actionId: string): void {
    if (actionId === PUBLISH_VERSION_ACTION) setOpenModal('publish');
    if (actionId === CREATE_ALIAS_ACTION) navigate(lambdaPaths.createAlias(functionName));
    if (actionId === DELETE_FUNCTION_ACTION) setOpenModal('delete');
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            detail && (
              <SpaceBetween direction="horizontal" size="xs">
                {!version && <Button onClick={() => setOpenModal('throttle')}>Throttle</Button>}
                <CopyToClipboard
                  variant="button"
                  textToCopy={detail.functionArn}
                  textToDisplay="Copy ARN"
                  copyButtonText="Copy ARN"
                  copySuccessText="Function ARN copied"
                  copyErrorText="Failed to copy the function ARN"
                />
                {!version && (
                  <ButtonDropdown
                    items={[
                      { id: PUBLISH_VERSION_ACTION, text: 'Publish new version' },
                      { id: CREATE_ALIAS_ACTION, text: 'Create alias' },
                      { id: DELETE_FUNCTION_ACTION, text: 'Delete function' },
                    ]}
                    onItemClick={({ detail: item }) => runAction(item.id)}
                  >
                    Actions
                  </ButtonDropdown>
                )}
              </SpaceBetween>
            )
          }
        >
          {title}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="function"
            onRetry={() => void refetch()}
          />
        )}
        {isPending && <LoadingState text="Loading function" />}
        {detail && <FunctionOverview functionDetail={detail} isVersion={version !== undefined} />}
        {detail && (
          <Tabs
            tabs={tabs}
            activeTabId={activeTabId}
            ariaLabel="Function tabs"
            onChange={({ detail: change }) => selectTab(change.activeTabId)}
          />
        )}
      </SpaceBetween>
      {openModal === 'publish' && (
        <PublishVersionModal functionName={functionName} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal === 'throttle' && (
        <ThrottleModal functionName={functionName} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal === 'delete' && (
        <DeleteFunctionModal
          functionNames={[functionName]}
          onDismiss={() => setOpenModal(null)}
          onDeleted={() => navigate(lambdaPaths.functions)}
        />
      )}
    </ContentLayout>
  );
}
