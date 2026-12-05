import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { TagsTable } from '../../../components/TagsTable';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ManageTagsModal } from '../components/ManageTagsModal';
import { RuleStatus } from '../components/RuleStatus';
import {
  formatRuleType,
  prettyPrintJson,
  resourceNameFromArn,
  TARGET_KIND_LABELS,
} from '../eventbridge-format';
import { eventbridgePaths } from '../eventbridge-paths';
import { useRule, useSetRuleTags } from '../eventbridge-queries';
import type { RuleDetail, RuleTarget } from '../eventbridge-types';
import { DeleteRulesModal } from './DeleteRulesModal';
import { nextRuleState, ruleStateActionLabel, useRuleStateToggle } from './use-rule-state-toggle';
import './rules.css';

const DETAIL_COLUMNS = 3;
const TARGETS_STEP = 3;

type OpenModal = 'none' | 'delete' | 'tags';

function DetailsContainer({ rule }: { rule: RuleDetail }) {
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs
        columns={DETAIL_COLUMNS}
        items={[
          { label: 'Rule name', value: rule.name },
          { label: 'Status', value: <RuleStatus state={rule.state} /> },
          { label: 'Type', value: formatRuleType(rule.type) },
          { label: 'Description', value: rule.description ?? EMPTY_VALUE },
          {
            label: 'Event bus',
            value: (
              <RouterLink href={eventbridgePaths.eventBus(rule.eventBusName)}>
                {rule.eventBusName}
              </RouterLink>
            ),
          },
          { label: 'Rule ARN', value: <CopyableValue label="Rule ARN" value={rule.arn} /> },
        ]}
      />
    </Container>
  );
}

function EventPatternTab({ rule }: { rule: RuleDetail }) {
  return (
    <Container header={<Header variant="h2">Event pattern</Header>}>
      {rule.eventPattern ? (
        <JsonBlock label="Event pattern" text={prettyPrintJson(rule.eventPattern)} showCopyButton />
      ) : (
        EMPTY_VALUE
      )}
    </Container>
  );
}

function ScheduleTab({ rule }: { rule: RuleDetail }) {
  return (
    <Container header={<Header variant="h2">Schedule</Header>}>
      <KeyValuePairs
        items={[{ label: 'Schedule expression', value: rule.scheduleExpression ?? EMPTY_VALUE }]}
      />
    </Container>
  );
}

function TargetsTab({ rule, onEdit }: { rule: RuleDetail; onEdit: () => void }) {
  return (
    <Table<RuleTarget>
      items={rule.targets}
      trackBy="id"
      header={
        <Header
          counter={`(${rule.targets.length})`}
          actions={<Button onClick={onEdit}>Edit</Button>}
        >
          Targets
        </Header>
      }
      columnDefinitions={[
        {
          id: 'type',
          header: 'Target type',
          cell: (target) => TARGET_KIND_LABELS[target.kind],
        },
        {
          id: 'target',
          header: 'Target',
          cell: (target) => resourceNameFromArn(target.arn),
          isRowHeader: true,
        },
        {
          id: 'arn',
          header: 'ARN',
          cell: (target) => <CopyableValue label="ARN" value={target.arn} />,
        },
        {
          id: 'messageGroupId',
          header: 'Message group ID',
          cell: (target) => target.sqsMessageGroupId ?? EMPTY_VALUE,
        },
      ]}
      empty={
        <EmptyState
          title="No targets"
          description="This rule has no targets."
          action={<Button onClick={onEdit}>Edit</Button>}
        />
      }
    />
  );
}

function buildTabs(
  rule: RuleDetail,
  onEditTargets: () => void,
  onManageTags: () => void,
): TabsProps.Tab[] {
  const triggerTab: TabsProps.Tab =
    rule.type === 'Scheduled'
      ? { id: 'schedule', label: 'Schedule', content: <ScheduleTab rule={rule} /> }
      : { id: 'event-pattern', label: 'Event pattern', content: <EventPatternTab rule={rule} /> };

  return [
    triggerTab,
    {
      id: 'targets',
      label: 'Targets',
      content: <TargetsTab rule={rule} onEdit={onEditTargets} />,
    },
    {
      id: 'tags',
      label: 'Tags',
      content: (
        <TagsTable
          tags={rule.tags}
          emptyDescription="No tags associated with this resource."
          actions={<Button onClick={onManageTags}>Manage tags</Button>}
        />
      ),
    },
  ];
}

export function RuleDetailPage() {
  const { bus: eventBusName = '', rule: ruleName = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: rule, error, isPending, refetch } = useRule(eventBusName, ruleName);
  const ruleStateToggle = useRuleStateToggle();
  const setRuleTags = useSetRuleTags(eventBusName, ruleName);
  const [openModal, setOpenModal] = useState<OpenModal>('none');

  if (error && isNotFound(error)) {
    return (
      <NotFoundState
        title="Rule not found"
        message={`Rule ${ruleName} doesn't exist on event bus ${eventBusName}.`}
        backHref={eventbridgePaths.rulesOf(eventBusName)}
        backText="Rules"
      />
    );
  }

  function saveTags(tags: Record<string, string>): void {
    setRuleTags.mutate(tags, {
      onSuccess: () => {
        notify({ type: 'success', content: `Tags for rule ${ruleName} were saved.` });
        setOpenModal('none');
      },
      onError: (saveError) => reportError(saveError, 'Failed to save tags'),
    });
  }

  const toggleState = rule ? nextRuleState([rule]) : 'DISABLED';

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={!rule} onClick={() => setOpenModal('delete')}>
                Delete
              </Button>
              <Button
                disabled={!rule}
                loading={ruleStateToggle.isPending}
                onClick={() => {
                  if (rule) ruleStateToggle.toggle([rule]);
                }}
              >
                {ruleStateActionLabel(toggleState)}
              </Button>
              <Button
                disabled={!rule}
                onClick={() => navigate(eventbridgePaths.editRule(eventBusName, ruleName))}
              >
                Edit
              </Button>
            </SpaceBetween>
          }
        >
          {ruleName}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert error={error} resourceLabel="rule" onRetry={() => void refetch()} />
        )}
        {isPending && <LoadingState text="Loading rule" />}
        {rule && <DetailsContainer rule={rule} />}
        {rule && (
          <Tabs
            ariaLabel="Rule settings"
            tabs={buildTabs(
              rule,
              () => navigate(eventbridgePaths.editRule(eventBusName, ruleName, TARGETS_STEP)),
              () => setOpenModal('tags'),
            )}
          />
        )}
      </SpaceBetween>
      {openModal === 'delete' && (
        <DeleteRulesModal
          rules={[{ eventBusName, name: ruleName }]}
          onDismiss={() => setOpenModal('none')}
          onDeleted={(deletedRules) => {
            if (deletedRules.length > 0) navigate(eventbridgePaths.rulesOf(eventBusName));
          }}
        />
      )}
      {openModal === 'tags' && rule && (
        <ManageTagsModal
          tags={rule.tags}
          isSaving={setRuleTags.isPending}
          onSave={saveTags}
          onDismiss={() => setOpenModal('none')}
        />
      )}
    </ContentLayout>
  );
}
