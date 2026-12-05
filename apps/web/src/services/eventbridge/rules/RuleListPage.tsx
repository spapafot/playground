import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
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
import type { RuleState, RuleSummary } from '../eventbridge-types';
import { DeleteRulesModal } from './DeleteRulesModal';
import { nextRuleState, ruleStateActionLabel, useRuleStateToggle } from './use-rule-state-toggle';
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

export function RuleListPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const eventBusName = searchParams.get(BUS_QUERY_PARAMETER) || DEFAULT_EVENT_BUS_NAME;
  const { data: rules, error, isPending, isFetching, refetch } = useRules(eventBusName);
  const { data: eventBuses } = useEventBuses();
  const ruleStateToggle = useRuleStateToggle();
  const [pageSize, setPageSize] = useState(INITIAL_PAGE_SIZE);
  const [wrapLines, setWrapLines] = useState(true);
  const [statusOption, setStatusOption] = useState<SelectProps.Option>(ANY_STATUS_OPTION);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const status = (statusOption.value ?? 'any') as StatusFilter;

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(rules ?? [], {
      filtering: {
        filteringFunction: (rule, filteringText) => matchesFilters(rule, filteringText, status),
        empty: (
          <EmptyState
            title="No rules"
            description="There are no rules on this event bus."
            action={
              <Button onClick={() => navigate(eventbridgePaths.createRule(eventBusName))}>
                Create rule
              </Button>
            }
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

  const selectedRules = collectionProps.selectedItems ?? [];
  const hasSelection = selectedRules.length > 0;
  const [singleSelectedRule] = selectedRules;
  const toggleState = nextRuleState([...selectedRules]);

  const eventBusOptions: SelectProps.Option[] = (eventBuses ?? [{ name: eventBusName }]).map(
    (eventBus) => ({ value: eventBus.name, label: eventBus.name }),
  );
  const hasSelectedBusOption = eventBusOptions.some((option) => option.value === eventBusName);
  const busOptions = hasSelectedBusOption
    ? eventBusOptions
    : [{ value: eventBusName, label: eventBusName }, ...eventBusOptions];

  function chooseEventBus(nextEventBusName: string): void {
    actions.setSelectedItems([]);
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set(BUS_QUERY_PARAMETER, nextEventBusName);
        return next;
      },
      { replace: true },
    );
  }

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
          tableLabel: 'Rules',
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
                <Button disabled={!hasSelection} onClick={() => setIsDeleteOpen(true)}>
                  Delete
                </Button>
                <Button
                  disabled={!hasSelection}
                  loading={ruleStateToggle.isPending}
                  onClick={() => ruleStateToggle.toggle([...selectedRules])}
                >
                  {ruleStateActionLabel(toggleState)}
                </Button>
                <Button
                  disabled={selectedRules.length !== 1}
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
                <Button
                  variant="primary"
                  onClick={() => navigate(eventbridgePaths.createRule(eventBusName))}
                >
                  Create rule
                </Button>
              </SpaceBetween>
            }
          >
            Rules
          </Header>
        }
        filter={
          <div className="playground-eventbridge-rule-filters">
            <div className="playground-eventbridge-rule-filters-bus">
              <Select
                inlineLabelText="Event bus"
                selectedOption={{ value: eventBusName, label: eventBusName }}
                options={busOptions}
                onChange={({ detail }) => chooseEventBus(detail.selectedOption.value ?? '')}
              />
            </div>
            <div className="playground-eventbridge-rule-filters-text">
              <TextFilter
                {...filterProps}
                filteringPlaceholder="Find rules"
                filteringAriaLabel="Find rules"
                countText={`${filteredItemsCount ?? 0} matches`}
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
      {isDeleteOpen && (
        <DeleteRulesModal
          rules={selectedRules.map(({ name, eventBusName: ruleBusName }) => ({
            name,
            eventBusName: ruleBusName,
          }))}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
