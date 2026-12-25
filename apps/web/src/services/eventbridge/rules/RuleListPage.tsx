import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { type ReactNode, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TablePreferences } from '../../../components/TablePreferences';
import { buildRuleColumns } from '../components/rule-columns';
import {
  BUS_QUERY_PARAMETER,
  DEFAULT_EVENT_BUS_NAME,
  eventbridgePaths,
} from '../eventbridge-paths';
import { useEventBuses, useRules } from '../eventbridge-queries';
import type { RuleRef, RuleState, RuleSummary } from '../eventbridge-types';
import { DeleteRulesModal } from './DeleteRulesModal';
import { isManagedRule, MANAGED_RULE_REASON } from './managed-rule';
import { nextRuleState, ruleStateActionLabel, useRuleStateToggle } from './use-rule-state-toggle';
import { matchCountText } from '../../../utils/match-count';
import './rules.css';

const RESOURCE_LABEL = 'rules';
const INITIAL_PAGE_SIZE = 50;
const COLUMN_DEFINITIONS = buildRuleColumns({ includeEventBus: true });

type StatusFilter = 'any' | RuleState;

const STATUS_OPTIONS: Array<SelectProps.Option & { value: StatusFilter }> = [
  { value: 'any', label: 'Any status' },
  { value: 'ENABLED', label: 'Enabled' },
  { value: 'DISABLED', label: 'Disabled' },
];

const ANY_STATUS_OPTION = STATUS_OPTIONS[0] as SelectProps.Option;

function matchesFilters(rule: RuleSummary, filteringText: string, status: StatusFilter): boolean {
  const matchesStatus = status === 'any' || rule.state === status;
  const matchesName = rule.name.toLowerCase().includes(filteringText.trim().toLowerCase());
  return matchesStatus && matchesName;
}

function formatCounter(totalCount: number, selectedCount: number): string {
  return selectedCount > 0 ? `(${selectedCount}/${totalCount})` : `(${totalCount})`;
}

interface RuleListProps {
  title: string;
  eventBusName: string;
  createHref: string;
  /** Leaves out the rules with an event pattern. */
  showsSchedulesOnly?: boolean;
  /** The choice of the event bus, next to the search field. */
  renderBusSelect?: (clearSelection: () => void) => ReactNode;
}

function RuleList({
  title,
  eventBusName,
  createHref,
  showsSchedulesOnly = false,
  renderBusSelect,
}: RuleListProps) {
  const navigate = useNavigate();
  const { data: busRules, error, isPending, isFetching, refetch } = useRules(eventBusName);
  const rules = useMemo(
    () => busRules?.filter((rule) => !showsSchedulesOnly || rule.type === 'Scheduled'),
    [busRules, showsSchedulesOnly],
  );
  const ruleStateToggle = useRuleStateToggle();
  const [pageSize, setPageSize] = useState(INITIAL_PAGE_SIZE);
  const [wrapLines, setWrapLines] = useState(true);
  const [statusOption, setStatusOption] = useState<SelectProps.Option>(ANY_STATUS_OPTION);
  // Kept apart from the selection, which loses each rule as soon as it is deleted
  const [rulesToDelete, setRulesToDelete] = useState<RuleRef[]>([]);
  const status = (statusOption.value ?? 'any') as StatusFilter;

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(rules ?? [], {
      filtering: {
        filteringFunction: (rule, filteringText) => matchesFilters(rule, filteringText, status),
        empty: (
          <EmptyState
            title="No rules"
            description={
              showsSchedulesOnly
                ? 'There are no scheduled rules on the default event bus.'
                : 'There are no rules on this event bus.'
            }
            action={<Button onClick={() => navigate(createHref)}>Create rule</Button>}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No rules match the filter."
            action={
              <Button
                onClick={() => {
                  actions.setFiltering('');
                  setStatusOption(ANY_STATUS_OPTION);
                }}
              >
                Clear filter
              </Button>
            }
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'arn' },
    });

  // The selection keeps the rows as they were, so the rules are looked up in the current list
  const selectedArns = new Set(collectionProps.selectedItems?.map(({ arn }) => arn));
  const selectedRules = (rules ?? []).filter(({ arn }) => selectedArns.has(arn));
  const hasSelection = selectedRules.length > 0;
  const hasManagedRule = selectedRules.some(isManagedRule);
  const managedReason = hasManagedRule ? MANAGED_RULE_REASON : undefined;
  const [singleSelectedRule] = selectedRules;
  const toggleState = nextRuleState(selectedRules);

  if (error && isNotFound(error)) {
    return (
      <NotFoundState
        title="Event bus not found"
        message={`Event bus ${eventBusName} doesn't exist.`}
        backHref={eventbridgePaths.eventBuses}
        backText="Event buses"
      />
    );
  }

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel={RESOURCE_LABEL}
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        variant="full-page"
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        selectionType="multi"
        trackBy="arn"
        loading={isPending}
        loadingText="Loading rules"
        resizableColumns
        wrapLines={wrapLines}
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Rule selection',
          allItemsSelectionLabel: () => 'Select all items',
          itemSelectionLabel: (_selection, rule) => `Select ${rule.name}`,
          tableLabel: title,
        }}
        header={
          <Header
            variant="h1"
            counter={formatCounter(rules?.length ?? 0, selectedRules.length)}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh rules"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={!hasSelection || hasManagedRule}
                  disabledReason={managedReason}
                  onClick={() =>
                    setRulesToDelete(
                      selectedRules.map(({ name, eventBusName: ruleBusName }) => ({
                        name,
                        eventBusName: ruleBusName,
                      })),
                    )
                  }
                >
                  Delete
                </Button>
                <Button
                  disabled={!hasSelection || hasManagedRule}
                  disabledReason={managedReason}
                  loading={ruleStateToggle.isPending}
                  onClick={() => ruleStateToggle.toggle(selectedRules)}
                >
                  {ruleStateActionLabel(toggleState)}
                </Button>
                <Button
                  disabled={selectedRules.length !== 1 || hasManagedRule}
                  disabledReason={managedReason}
                  onClick={() => {
                    if (singleSelectedRule) {
                      navigate(
                        eventbridgePaths.editRule(
                          singleSelectedRule.eventBusName,
                          singleSelectedRule.name,
                        ),
                      );
                    }
                  }}
                >
                  Edit
                </Button>
                <Button variant="primary" onClick={() => navigate(createHref)}>
                  Create rule
                </Button>
              </SpaceBetween>
            }
          >
            {title}
          </Header>
        }
        filter={
          <div className="playground-eventbridge-rule-filters">
            {renderBusSelect && (
              <div className="playground-eventbridge-rule-filters-bus">
                {renderBusSelect(() => actions.setSelectedItems([]))}
              </div>
            )}
            <div className="playground-eventbridge-rule-filters-text">
              <TextFilter
                {...filterProps}
                filteringPlaceholder="Find rules"
                filteringAriaLabel="Find rules"
                countText={matchCountText(filteredItemsCount)}
              />
            </div>
            <div className="playground-eventbridge-rule-filters-status">
              <Select
                ariaLabel="Filter by status"
                selectedOption={statusOption}
                options={STATUS_OPTIONS}
                onChange={({ detail }) => {
                  setStatusOption(detail.selectedOption);
                  actions.setCurrentPage(1);
                }}
              />
            </div>
          </div>
        }
        pagination={
          <Pagination
            {...paginationProps}
            ariaLabels={{
              nextPageLabel: 'Next page',
              previousPageLabel: 'Previous page',
              pageLabel: (pageNumber) => `Page ${pageNumber}`,
            }}
          />
        }
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
            wrapLines={{ value: wrapLines, onChange: setWrapLines }}
          />
        }
      />
      {rulesToDelete.length > 0 && (
        <DeleteRulesModal
          rules={rulesToDelete}
          onDismiss={() => setRulesToDelete([])}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}

/** The rules of the event bus named in the URL query. */
export function RuleListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const eventBusName = searchParams.get(BUS_QUERY_PARAMETER) || DEFAULT_EVENT_BUS_NAME;
  const { data: eventBuses } = useEventBuses();
  const eventBusOptions: SelectProps.Option[] = (eventBuses ?? [{ name: eventBusName }]).map(
    (eventBus) => ({ value: eventBus.name, label: eventBus.name }),
  );
  const hasSelectedBusOption = eventBusOptions.some((option) => option.value === eventBusName);
  const busOptions = hasSelectedBusOption
    ? eventBusOptions
    : [{ value: eventBusName, label: eventBusName }, ...eventBusOptions];

  function chooseEventBus(nextEventBusName: string): void {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set(BUS_QUERY_PARAMETER, nextEventBusName);
        return next;
      },
      { replace: true },
    );
  }

  return (
    <RuleList
      title="Rules"
      eventBusName={eventBusName}
      createHref={eventbridgePaths.createRule(eventBusName)}
      renderBusSelect={(clearSelection) => (
        <Select
          inlineLabelText="Event bus"
          selectedOption={{ value: eventBusName, label: eventBusName }}
          options={busOptions}
          onChange={({ detail }) => {
            clearSelection();
            chooseEventBus(detail.selectedOption.value ?? '');
          }}
        />
      )}
    />
  );
}

/** The rules with a schedule, which only the default event bus can have. */
export function ScheduledRulesPage() {
  return (
    <RuleList
      title="Scheduled rules"
      eventBusName={DEFAULT_EVENT_BUS_NAME}
      createHref={eventbridgePaths.createScheduledRule}
      showsSchedulesOnly
    />
  );
}
