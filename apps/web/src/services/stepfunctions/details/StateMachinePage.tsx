import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../components/RouterLink';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { AliasesTab } from '../aliases/AliasesTab';
import { DeleteStateMachineModal } from '../DeleteStateMachineModal';
import { ExecutionsTable } from '../executions/ExecutionsTable';
import { ExpressExecutions } from '../executions/ExpressExecutions';
import { StartExecutionModal, type StartExecutionTarget } from '../executions/StartExecutionModal';
import { StateMachineNotFound } from '../StateMachineNotFound';
import { startTargetOf } from '../start-target';
import { STATE_MACHINE_TABS, stepFunctionsPaths } from '../stepfunctions-paths';
import { isDeleting, useStateMachine } from '../stepfunctions-queries';
import type { StateMachineDetail } from '../stepfunctions-types';
import { PublishVersionModal } from '../versions/PublishVersionModal';
import { VersionsTab } from '../versions/VersionsTab';
import { DefinitionContainer } from './DefinitionContainer';
import { LoggingConfiguration } from './LoggingConfiguration';
import { MonitoringTab } from './MonitoringTab';
import { StateMachineDetails } from './StateMachineDetails';
import { TagsTab } from './TagsTab';

type Dialog = 'start' | 'publish' | 'delete';

interface StateMachineActionsProps {
  stateMachine: StateMachineDetail;
  onOpen: (dialog: Dialog) => void;
}

function StateMachineActions({ stateMachine, onOpen }: StateMachineActionsProps) {
  const followLink = useFollowLink();
  const { name, logging } = stateMachine;
  const isGoing = isDeleting(stateMachine);
  const hasLogs = logging.level !== 'OFF' && logging.logGroupName !== null;
  return (
    <SpaceBetween direction="horizontal" size="s">
      <Button
        disabled={isGoing}
        href={stepFunctionsPaths.editStateMachine(name)}
        onFollow={followLink}
      >
        Edit
      </Button>
      <ButtonDropdown
        items={[
          { id: 'copy', text: 'Copy to new', href: stepFunctionsPaths.copyStateMachine(name) },
          { id: 'publish', text: 'Publish version', disabled: isGoing },
          {
            id: 'logs',
            text: 'View logs in CloudWatch',
            disabled: !hasLogs,
            disabledReason: 'Logging is off.',
            href: hasLogs ? cloudwatchPaths.logGroup(logging.logGroupName ?? '') : undefined,
          },
          { id: 'delete', text: 'Delete state machine', disabled: isGoing },
        ]}
        onItemFollow={followLink}
        onItemClick={({ detail }) => {
          if (detail.id === 'publish' || detail.id === 'delete') onOpen(detail.id);
        }}
      >
        Actions
      </ButtonDropdown>
      <Button disabled={isGoing} onClick={() => onOpen('start')}>
        Start execution
      </Button>
    </SpaceBetween>
  );
}

interface StateMachineTabsProps {
  stateMachine: StateMachineDetail;
  target: StartExecutionTarget;
}

function StateMachineTabs({ stateMachine, target }: StateMachineTabsProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab') ?? '';
  const tabIds: string[] = Object.values(STATE_MACHINE_TABS);
  return (
    <Tabs
      ariaLabel="State machine"
      activeTabId={tabIds.includes(requestedTab) ? requestedTab : STATE_MACHINE_TABS.executions}
      onChange={({ detail }) => setSearchParams({ tab: detail.activeTabId }, { replace: true })}
      tabs={[
        {
          id: STATE_MACHINE_TABS.executions,
          label: 'Executions',
          content: target.isExpress ? (
            <ExpressExecutions target={target} />
          ) : (
            <ExecutionsTable target={target} />
          ),
        },
        {
          id: STATE_MACHINE_TABS.monitoring,
          label: 'Monitoring',
          content: (
            <MonitoringTab stateMachineName={stateMachine.name} isExpress={target.isExpress} />
          ),
        },
        {
          id: STATE_MACHINE_TABS.logging,
          label: 'Logging',
          content: <LoggingConfiguration logging={stateMachine.logging} />,
        },
        {
          id: STATE_MACHINE_TABS.definition,
          label: 'Definition',
          content: <DefinitionContainer definition={stateMachine.definition} />,
        },
        {
          id: STATE_MACHINE_TABS.aliases,
          label: 'Aliases',
          content: <AliasesTab target={target} />,
        },
        {
          id: STATE_MACHINE_TABS.versions,
          label: 'Versions',
          content: <VersionsTab target={target} />,
        },
        {
          id: STATE_MACHINE_TABS.tags,
          label: 'Tags',
          content: <TagsTab stateMachine={stateMachine} />,
        },
      ]}
    />
  );
}

export function StateMachinePage() {
  const { stateMachineName = '' } = useParams();
  const navigate = useNavigate();
  const { data: stateMachine, error, refetch } = useStateMachine(stateMachineName);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const isGone = isNotFound(error);

  // The page can learn of its own deletion before the open dialog does, which then reports it
  if (isGone && dialog !== 'delete') return <StateMachineNotFound name={stateMachineName} />;

  const errorAlert = error && !isGone && (
    <ResourceErrorAlert
      error={error}
      resourceLabel="state machine"
      onRetry={() => void refetch()}
    />
  );
  if (!stateMachine) return errorAlert || <LoadingState text="Loading state machine" />;

  const target = startTargetOf(stateMachine);
  const closeDialog = () => setDialog(null);
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={<StateMachineActions stateMachine={stateMachine} onOpen={setDialog} />}
        >
          {stateMachine.name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {errorAlert}
        {isDeleting(stateMachine) && (
          <Alert type="info" header="This state machine is being deleted">
            It goes away once its running executions have ended.
          </Alert>
        )}
        <StateMachineDetails stateMachine={stateMachine} />
        <StateMachineTabs stateMachine={stateMachine} target={target} />
      </SpaceBetween>
      {dialog === 'start' && <StartExecutionModal target={target} onDismiss={closeDialog} />}
      {dialog === 'publish' && (
        <PublishVersionModal stateMachineName={stateMachine.name} onDismiss={closeDialog} />
      )}
      {dialog === 'delete' && (
        <DeleteStateMachineModal
          name={stateMachine.name}
          onDismiss={closeDialog}
          onDeleted={() => navigate(stepFunctionsPaths.stateMachines)}
        />
      )}
    </ContentLayout>
  );
}
