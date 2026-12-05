import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { JsonBlock } from '../../../components/JsonBlock';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsTable } from '../../../components/TagsTable';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { buildRuleColumns } from '../components/rule-columns';
import { ManageTagsModal } from '../components/ManageTagsModal';
import { prettyPrintJson } from '../eventbridge-format';
import { eventbridgePaths, TAB_QUERY_PARAMETER } from '../eventbridge-paths';
import { useRules, useSetEventBusTags } from '../eventbridge-queries';
import type { EventBusDetail } from '../eventbridge-types';

const RULES_TAB_ID = 'rules';
const POLICY_TAB_ID = 'resource-based-policy';
const TAGS_TAB_ID = 'tags';
const TAB_IDS = [RULES_TAB_ID, POLICY_TAB_ID, TAGS_TAB_ID];
const RULE_COLUMNS = buildRuleColumns({ includeEventBus: false });

function EventBusRulesTab({ eventBusName }: { eventBusName: string }) {
  const navigate = useNavigate();
  const { data: rules, error, isPending, refetch } = useRules(eventBusName);
  const createRuleButton = (
    <Button variant="primary" onClick={() => navigate(eventbridgePaths.createRule(eventBusName))}>
      Create rule
    </Button>
  );
  const { items, collectionProps } = useCollection(rules ?? [], {
    sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
  });

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="rules" onRetry={() => void refetch()} />
    );
  }

  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={RULE_COLUMNS}
      trackBy="arn"
      loading={isPending}
      loadingText="Loading rules"
      ariaLabels={{ tableLabel: 'Rules' }}
      header={
        <Header counter={`(${rules?.length ?? 0})`} actions={createRuleButton}>
          Rules
        </Header>
      }
      empty={
        <EmptyState
          title="No rules"
          description="There are no rules on this event bus."
          action={
            <Button onClick={() => navigate(eventbridgePaths.createRule(eventBusName))}>
              Create rule
            </Button>
          }
        />
      }
    />
  );
}

function EventBusPolicyTab({ policy }: { policy: string | null }) {
  return (
    <Container header={<Header variant="h2">Resource-based policy</Header>}>
      {policy ? (
        <JsonBlock label="Resource-based policy" text={prettyPrintJson(policy)} showCopyButton />
      ) : (
        <Box color="text-status-inactive">No policy to display.</Box>
      )}
    </Container>
  );
}

function EventBusTagsTab({ eventBus }: { eventBus: EventBusDetail }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setTags = useSetEventBusTags(eventBus.name);
  const [isManaging, setIsManaging] = useState(false);

  function save(tags: Record<string, string>): void {
    setTags.mutate(tags, {
      onSuccess: () => {
        notify({ type: 'success', content: `Tags for event bus ${eventBus.name} were saved.` });
        setIsManaging(false);
      },
      onError: (error) => reportError(error, 'Failed to save tags'),
    });
  }

  return (
    <>
      <TagsTable
        tags={eventBus.tags}
        emptyDescription="No tags associated with this resource."
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <ManageTagsModal
          tags={eventBus.tags}
          isSaving={setTags.isPending}
          onSave={save}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}

/** Rules, Resource-based policy and Tags; the open tab is kept in the URL query. */
export function EventBusTabs({ eventBus }: { eventBus: EventBusDetail }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTabId = searchParams.get(TAB_QUERY_PARAMETER) ?? RULES_TAB_ID;
  const activeTabId = TAB_IDS.includes(requestedTabId) ? requestedTabId : RULES_TAB_ID;

  return (
    <Tabs
      ariaLabel="Event bus settings"
      activeTabId={activeTabId}
      onChange={({ detail }) =>
        setSearchParams({ [TAB_QUERY_PARAMETER]: detail.activeTabId }, { replace: true })
      }
      tabs={[
        {
          id: RULES_TAB_ID,
          label: 'Rules',
          content: <EventBusRulesTab eventBusName={eventBus.name} />,
        },
        {
          id: POLICY_TAB_ID,
          label: 'Resource-based policy',
          content: <EventBusPolicyTab policy={eventBus.policy} />,
        },
        { id: TAGS_TAB_ID, label: 'Tags', content: <EventBusTagsTab eventBus={eventBus} /> },
      ]}
    />
  );
}
