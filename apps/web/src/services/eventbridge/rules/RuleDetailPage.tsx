import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs, { type TabsProps } from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { JsonBlock } from '../../../components/JsonBlock';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { RuleStatus } from '../components/RuleStatus';
import { formatRuleType, prettyPrintJson } from '../eventbridge-format';
import { eventbridgePaths } from '../eventbridge-paths';
import { useRule } from '../eventbridge-queries';
import type { RuleDetail } from '../eventbridge-types';
import { DeleteRulesModal } from './DeleteRulesModal';
import { RuleTagsTab } from './RuleTagsTab';
import { TargetsTab } from './TargetsTab';
import { isManagedRule, MANAGED_RULE_REASON } from './managed-rule';
import { nextRuleState, ruleStateActionLabel, useRuleStateToggle } from './use-rule-state-toggle';
import './rules.css';

const DETAIL_COLUMNS = 3;
const TARGETS_STEP = 3;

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

function buildTabs(rule: RuleDetail, onEditTargets: () => void): TabsProps.Tab[] {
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
    { id: 'tags', label: 'Tags', content: <RuleTagsTab rule={rule} /> },
  ];
}

export function RuleDetailPage() {
  const { bus: eventBusName = '', rule: ruleName = '' } = useParams();
  const navigate = useNavigate();
  const { data: rule, error, isPending, refetch } = useRule(eventBusName, ruleName);
  const ruleStateToggle = useRuleStateToggle();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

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

  const toggleState = rule ? nextRuleState([rule]) : 'DISABLED';
  const isManaged = rule !== undefined && isManagedRule(rule);
  const managedReason = isManaged ? MANAGED_RULE_REASON : undefined;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={!rule || isManaged}
                disabledReason={managedReason}
                onClick={() => setIsDeleteOpen(true)}
              >
                Delete
              </Button>
              <Button
                disabled={!rule || isManaged}
                disabledReason={managedReason}
                loading={ruleStateToggle.isPending}
                onClick={() => {
                  if (rule) ruleStateToggle.toggle([rule]);
                }}
              >
                {ruleStateActionLabel(toggleState)}
              </Button>
              <Button
                disabled={!rule || isManaged}
                disabledReason={managedReason}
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
            tabs={buildTabs(rule, () =>
              navigate(eventbridgePaths.editRule(eventBusName, ruleName, TARGETS_STEP)),
            )}
          />
        )}
      </SpaceBetween>
      {isDeleteOpen && (
        <DeleteRulesModal
          rules={[{ eventBusName, name: ruleName }]}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={(deletedRules) => {
            if (deletedRules.length > 0) navigate(eventbridgePaths.rulesOf(eventBusName));
          }}
        />
      )}
    </ContentLayout>
  );
}
