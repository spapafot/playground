import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { type ReactNode, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatTime } from '../cloudformation-format';
import { cloudformationPaths, TAB_SEARCH_PARAM } from '../cloudformation-paths';
import { useChangeSet, useChangeSetTemplate, useStack } from '../cloudformation-queries';
import type { ChangeSetDetail } from '../cloudformation-types';
import { ListTable } from '../components/ListTable';
import { ParametersTable } from '../components/ParametersTable';
import {
  KeyValue,
  NotificationSection,
  RollbackSection,
  TagsSection,
} from '../components/StackSettings';
import { StackStatus } from '../components/StackStatus';
import { TemplateSection } from '../components/TemplateSection';
import { TemplateView } from '../components/TemplateView';
import { ValidationFailuresTable } from '../components/ValidationFailuresTable';
import { DeleteChangeSetModal } from '../dialogs/DeleteChangeSetModal';
import { ExecuteChangeSetModal } from '../dialogs/ExecuteChangeSetModal';
import { changesNoResource, executionBlocker } from './change-set-state';
import { ResourceChangesTab } from './ResourceChangesTab';

const TAB_TITLES = {
  changes: 'Resource changes',
  input: 'Input',
  template: 'Template',
  json: 'JSON changes',
  validation: 'Validation results',
} as const;
type TabId = keyof typeof TAB_TITLES;
const JSON_INDENT = 2;

function readTab(searchParams: URLSearchParams): TabId {
  const tab = searchParams.get(TAB_SEARCH_PARAM);
  return tab !== null && Object.hasOwn(TAB_TITLES, tab) ? (tab as TabId) : 'changes';
}

/** What the status of the change set means for the user. */
function ChangeSetStateAlert({ changeSet }: { changeSet: ChangeSetDetail }) {
  if (changeSet.isEmpty) {
    return (
      <Alert type="info" header="This change set has no changes">
        The template and the parameters are the same as those of the stack, so there is nothing to
        execute. Delete the change set, or create one with another template or other values.
      </Alert>
    );
  }
  if (changesNoResource(changeSet)) {
    return (
      <Alert type="info" header="No resource changes">
        This change set changes no resource. It can still change other parts of the stack, such as
        parameters and outputs.
      </Alert>
    );
  }
  if (changeSet.status !== 'FAILED') return null;
  return (
    <Alert type="error" header="The change set was not created">
      {changeSet.statusReason ?? 'CloudFormation gave no reason.'}
    </Alert>
  );
}

interface OverviewProps {
  changeSet: ChangeSetDetail;
  isFetching: boolean;
  onRefresh: () => void;
}

function Overview({ changeSet, isFetching, onRefresh }: OverviewProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button
              iconName="refresh"
              ariaLabel="Refresh overview"
              loading={isFetching}
              onClick={onRefresh}
            />
          }
        >
          Overview
        </Header>
      }
    >
      <ColumnLayout columns={4} variant="text-grid">
        <SpaceBetween size="l">
          <KeyValue label="Change set ID">
            <CopyableValue label="Change set ID" value={changeSet.id} />
          </KeyValue>
          <KeyValue label="Created time">{formatTime(changeSet.createdTime)}</KeyValue>
        </SpaceBetween>
        <SpaceBetween size="l">
          <KeyValue label="Description">{changeSet.description ?? EMPTY_VALUE}</KeyValue>
          <KeyValue label="Change set type">Standard change set</KeyValue>
        </SpaceBetween>
        <SpaceBetween size="l">
          <KeyValue label="Behavior on provisioning failure">
            {changeSet.disableRollback
              ? 'Preserve successfully provisioned resources'
              : 'Roll back all stack resources'}
          </KeyValue>
          <KeyValue label="Change sets for nested stacks">
            {changeSet.includeNestedStacks ? 'Activated' : 'Deactivated'}
          </KeyValue>
        </SpaceBetween>
        <SpaceBetween size="l">
          <KeyValue label="Change set status">
            <StackStatus status={changeSet.status} />
          </KeyValue>
          <KeyValue label="Change set status reason">
            {changeSet.statusReason ?? EMPTY_VALUE}
          </KeyValue>
          <KeyValue label="Execution status">
            <StackStatus status={changeSet.executionStatus} />
          </KeyValue>
        </SpaceBetween>
      </ColumnLayout>
    </Container>
  );
}

function InputTab({ changeSet }: { changeSet: ChangeSetDetail }) {
  return (
    <SpaceBetween size="l">
      <ParametersTable source={{ data: changeSet.parameters }} />
      <TagsSection
        tags={changeSet.tags}
        description="Stack-level tags will apply to all supported resources in your stack. You can add up to 50 unique tags for each stack."
      />
      <RollbackSection
        configuration={changeSet.rollbackConfiguration}
        description="Specifies alarms for CloudFormation to monitor when creating and updating the stack. If the operation breaches an alarm threshold, CloudFormation rolls it back."
      />
      <NotificationSection
        topicArns={changeSet.notificationArns}
        description="Specifies where notifications about stack actions will be sent."
      />
      <ListTable
        title="Capabilities"
        label="capabilities"
        source={{ data: changeSet.capabilities.map((name) => ({ name })) }}
        columns={[
          {
            id: 'name',
            header: 'Name',
            cell: ({ name }) => name,
            sortingField: 'name',
            isRowHeader: true,
          },
        ]}
        getKey={({ name }) => name}
        getSearchTexts={({ name }) => [name]}
        searchPlaceholder="Search capabilities"
        emptyTitle="No capabilities"
        emptyDescription="There are no capabilities acknowledged for this change set"
        hidesPreferences
      />
    </SpaceBetween>
  );
}

function TemplateTab({ changeSet }: { changeSet: ChangeSetDetail }) {
  return <TemplateSection query={useChangeSetTemplate(changeSet.stackId, changeSet.id)} />;
}

function JsonChangesTab({ changeSet }: { changeSet: ChangeSetDetail }) {
  return (
    <Container header={<Header variant="h2">JSON changes</Header>}>
      <TemplateView
        body={JSON.stringify(changeSet.changes, null, JSON_INDENT)}
        label="JSON changes"
      />
    </Container>
  );
}

function ValidationTab({ changeSet }: { changeSet: ChangeSetDetail }) {
  const { validationFailures, status } = changeSet;
  if (validationFailures.length === 0 && status === 'CREATE_COMPLETE') {
    return (
      <Alert type="success" header="All deployment validations have passed.">
        This change set passed all supported validations or was created before validation was
        available.
        {executionBlocker(changeSet) === null && ' You can continue to execute the change set.'}
      </Alert>
    );
  }
  return (
    <Container
      header={
        <Header
          variant="h2"
          counter={validationFailures.length > 0 ? `(${validationFailures.length})` : undefined}
        >
          Validation results
        </Header>
      }
    >
      {validationFailures.length > 0 ? (
        <ValidationFailuresTable failures={validationFailures} />
      ) : (
        <EmptyState
          title="No validation results"
          description="The status of the change set above says how far it came."
        />
      )}
    </Container>
  );
}

export function ChangeSetPage() {
  const { stackId = '', changeSetId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const changeSetQuery = useChangeSet(stackId, changeSetId);
  const stackQuery = useStack(stackId);
  const [dialog, setDialog] = useState<'delete' | 'execute' | null>(null);
  const tab = readTab(searchParams);
  const { data: changeSet, error, isFetching, refetch } = changeSetQuery;
  const stack = stackQuery.data;

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Change set not found"
        message="It was deleted, or the stack was changed since: CloudFormation then deletes the other change sets of the stack."
        backHref={cloudformationPaths.stack(stackId, 'change-sets')}
        backText="View the change sets of the stack"
      />
    );
  }
  const errorAlert = error && (
    <ResourceErrorAlert
      error={error}
      resourceLabel="the change set"
      onRetry={() => void refetch()}
    />
  );
  if (!changeSet) return errorAlert ?? <LoadingState text="Loading change set" />;

  const blocker = executionBlocker(changeSet);
  const contents: Record<TabId, () => ReactNode> = {
    changes: () => (
      <ResourceChangesTab
        changeSet={changeSet}
        error={null}
        isFetching={isFetching}
        refetch={refetch}
      />
    ),
    input: () => <InputTab changeSet={changeSet} />,
    template: () => <TemplateTab changeSet={changeSet} />,
    json: () => <JsonChangesTab changeSet={changeSet} />,
    validation: () => <ValidationTab changeSet={changeSet} />,
  };

  return (
    <SpaceBetween size="m">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={() => setDialog('delete')}>Delete change set</Button>
            <Button
              variant="primary"
              disabled={blocker !== null || !stack}
              disabledReason={blocker ?? undefined}
              onClick={() => setDialog('execute')}
            >
              Execute change set
            </Button>
          </SpaceBetween>
        }
      >
        {changeSet.name}
      </Header>
      {errorAlert}
      {stackQuery.error && (
        <ResourceErrorAlert
          error={stackQuery.error}
          resourceLabel="the stack"
          onRetry={() => void stackQuery.refetch()}
        />
      )}
      <ChangeSetStateAlert changeSet={changeSet} />
      <Overview changeSet={changeSet} isFetching={isFetching} onRefresh={() => void refetch()} />
      <Tabs
        ariaLabel={`Change set ${changeSet.name}`}
        activeTabId={tab}
        onChange={({ detail }) =>
          setSearchParams({ [TAB_SEARCH_PARAM]: detail.activeTabId }, { replace: true })
        }
        tabs={(Object.keys(TAB_TITLES) as TabId[]).map((id) => ({
          id,
          label: TAB_TITLES[id],
          content: id === tab ? contents[id]() : null,
        }))}
      />
      {dialog === 'delete' && (
        <DeleteChangeSetModal
          stackId={stackId}
          changeSet={changeSet}
          onDismiss={() => setDialog(null)}
          onDeleted={() => navigate(cloudformationPaths.stack(stackId, 'change-sets'))}
        />
      )}
      {dialog === 'execute' && stack && (
        <ExecuteChangeSetModal
          stack={stack}
          changeSetId={changeSet.id}
          changeSetName={changeSet.name}
          onDismiss={() => setDialog(null)}
        />
      )}
    </SpaceBetween>
  );
}
