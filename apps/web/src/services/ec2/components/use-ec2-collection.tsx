import {
  useCollection,
  type PropertyFilterProperty,
  type PropertyFilterQuery,
  type UseCollectionOptions,
} from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import type { PropertyFilterProps } from '@cloudscape-design/components/property-filter';
import { useMemo, type ReactNode } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { DEFAULT_PAGE_SIZE } from '../../../components/TablePreferences';
import { matchCountText } from '../../../utils/match-count';

const EMPTY_QUERY: PropertyFilterQuery = { tokens: [], operation: 'and' };
/** Typed text is only looked up in properties with ":", which Cloudscape does not add itself. */
const TEXT_OPERATORS = [':', '!:', '=', '!='] as const;

type SortingState<Item> = NonNullable<
  NonNullable<UseCollectionOptions<Item>['sorting']>['defaultState']
>;
type TrackBy<Item> = NonNullable<NonNullable<UseCollectionOptions<Item>['selection']>['trackBy']>;

/** Cloudscape's English property filter texts, which the console uses as they are. */
export const PROPERTY_FILTER_I18N_STRINGS: PropertyFilterProps.I18nStrings = {
  dismissAriaLabel: 'Dismiss',
  clearAriaLabel: 'Clear',
  groupValuesText: 'Values',
  groupPropertiesText: 'Properties',
  operatorsText: 'Operators',
  operationAndText: 'and',
  operationOrText: 'or',
  operatorLessText: 'Less than',
  operatorLessOrEqualText: 'Less than or equal',
  operatorGreaterText: 'Greater than',
  operatorGreaterOrEqualText: 'Greater than or equal',
  operatorContainsText: 'Contains',
  operatorDoesNotContainText: 'Does not contain',
  operatorEqualsText: 'Equals',
  operatorDoesNotEqualText: 'Does not equal',
  operatorStartsWithText: 'Starts with',
  operatorDoesNotStartWithText: 'Does not start with',
  editTokenHeader: 'Edit filter',
  propertyText: 'Property',
  operatorText: 'Operator',
  valueText: 'Value',
  cancelActionText: 'Cancel',
  applyActionText: 'Apply',
  allPropertiesLabel: 'All properties',
  tokenLimitShowMore: 'Show more',
  tokenLimitShowFewer: 'Show fewer',
  clearFiltersText: 'Clear filters',
  tokenOperatorAriaLabel: 'Boolean Operator',
  removeTokenButtonAriaLabel: (token) =>
    `Remove token ${token.propertyLabel} ${token.operator} ${token.value}`,
  enteredTextLabel: (text) => `Use: "${text}"`,
  groupEditAriaLabel: (group) =>
    `Edit filter, ${group.tokens
      .map((token) => `${token.propertyLabel} ${token.operator} ${token.value}`)
      .join(` ${group.operationLabel} `)}`,
  tokenEditorTokenActionsAriaLabel: (token) =>
    `Filter actions for ${token.propertyLabel} ${token.operator} ${token.value}`,
  tokenEditorTokenRemoveAriaLabel: (token) =>
    `Remove filter, ${token.propertyLabel} ${token.operator} ${token.value}`,
  tokenEditorTokenRemoveLabel: 'Remove filter',
  tokenEditorTokenRemoveFromGroupLabel: 'Remove filter from group',
  tokenEditorAddNewTokenLabel: 'Add new filter',
  tokenEditorAddTokenActionsAriaLabel: 'Add filter actions',
  tokenEditorAddExistingTokenAriaLabel: (token) =>
    `Add filter ${token.propertyLabel} ${token.operator} ${token.value} to group`,
  tokenEditorAddExistingTokenLabel: (token) =>
    `Add filter ${token.propertyLabel} ${token.operator} ${token.value} to group`,
};

export interface Ec2CollectionOptions<Item> {
  /**
   * The filterable columns; each key is a property of Item unless filteringFunction is set. One
   * without operators can be searched as text.
   */
  filteringProperties: readonly PropertyFilterProperty[];
  /** The console's placeholder, for example "Filter Instance by attribute or tag (case-sensitive)". */
  filteringPlaceholder: string;
  /** Shown when there are no items at all, for example an EmptyState with the create button. */
  empty: ReactNode;
  /** Matches the selection to the current rows across pages, filters and refetches. */
  trackBy: TrackBy<Item>;
  pageSize?: number;
  defaultSorting?: SortingState<Item>;
  /** For values that are not plain properties of Item, such as tags or nested fields. */
  filteringFunction?: (item: Item, query: PropertyFilterQuery) => boolean;
  defaultQuery?: PropertyFilterQuery;
  /** Selected at first. The items have to be there when the hook is first called. */
  defaultSelectedItems?: readonly Item[];
}

/**
 * keepSelection holds on to the row objects from the moment they were selected, so after a
 * refetch Actions and split panels would read the old state (an instance stopped a moment ago
 * would still offer "Stop instance"). Swap each selected row for the current one with the same
 * trackBy value, and drop rows that are no longer in the list.
 */
function currentSelection<Item>(
  selected: readonly Item[] | undefined,
  items: readonly Item[] | undefined,
  trackBy: TrackBy<Item>,
): Item[] {
  const idOf = (item: Item): string =>
    typeof trackBy === 'function'
      ? trackBy(item)
      : String((item as Record<string, unknown>)[trackBy]);
  const currentById = new Map((items ?? []).map((item) => [idOf(item), item]));
  return (selected ?? []).flatMap((item) => currentById.get(idOf(item)) ?? []);
}

/**
 * The console's EC2 list: property filter, sorting, pagination and selection in one hook.
 * Spread propertyFilterProps on PropertyFilter, collectionProps on Table and paginationProps on
 * Pagination; the filter texts, placeholder and match count are included.
 * collectionProps.selectedItems always holds the current rows (see currentSelection).
 */
export function useEc2Collection<Item>(
  items: readonly Item[] | undefined,
  options: Ec2CollectionOptions<Item>,
) {
  const filteringProperties = useMemo(
    () =>
      options.filteringProperties.map((property) => ({
        ...property,
        operators: property.operators ?? TEXT_OPERATORS,
      })),
    [options.filteringProperties],
  );
  const collection = useCollection(items ?? [], {
    propertyFiltering: {
      filteringProperties,
      filteringFunction: options.filteringFunction,
      defaultQuery: options.defaultQuery,
      empty: options.empty,
      noMatch: (
        <EmptyState
          title="No matches"
          description="We can't find a match."
          action={
            <Button onClick={() => collection.actions.setPropertyFiltering(EMPTY_QUERY)}>
              Clear filters
            </Button>
          }
        />
      ),
    },
    sorting: { defaultState: options.defaultSorting },
    pagination: { pageSize: options.pageSize ?? DEFAULT_PAGE_SIZE },
    selection: {
      keepSelection: true,
      trackBy: options.trackBy,
      defaultSelectedItems: options.defaultSelectedItems,
    },
  });
  const storedSelection = collection.collectionProps.selectedItems;
  const selectedItems = useMemo(
    () => currentSelection(storedSelection, items, options.trackBy),
    [storedSelection, items, options.trackBy],
  );

  return {
    ...collection,
    collectionProps: { ...collection.collectionProps, selectedItems },
    propertyFilterProps: {
      ...collection.propertyFilterProps,
      i18nStrings: PROPERTY_FILTER_I18N_STRINGS,
      filteringPlaceholder: options.filteringPlaceholder,
      filteringAriaLabel: options.filteringPlaceholder,
      countText: matchCountText(collection.filteredItemsCount),
      expandToViewport: true,
    },
  };
}
