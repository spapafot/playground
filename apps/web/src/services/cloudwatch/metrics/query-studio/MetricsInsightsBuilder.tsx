import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Autosuggest from '@cloudscape-design/components/autosuggest';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useId } from 'react';

import { toOptions, type MetricCatalog } from './metric-catalog';
import {
  INSIGHTS_STATISTIC_LABELS,
  INSIGHTS_STATISTICS,
  MAX_QUERY_LIMIT,
  type DimensionFilter,
  type FilterOperator,
  type InsightsQuery,
  type InsightsStatistic,
  type SortDirection,
} from './metrics-insights-sql';

interface MetricsInsightsBuilderProps {
  query: InsightsQuery;
  onChange: (query: InsightsQuery) => void;
  errors: Partial<Record<string, string>>;
  catalog: MetricCatalog;
  isLoadingMetrics: boolean;
}

const STATISTIC_OPTIONS = INSIGHTS_STATISTICS.map((statistic) => ({
  value: statistic,
  label: `${INSIGHTS_STATISTIC_LABELS[statistic]} (${statistic})`,
}));
const NO_ORDER = 'none';
const ORDER_OPTIONS = [{ value: NO_ORDER, label: 'None' }, ...STATISTIC_OPTIONS];
const DIRECTION_OPTIONS: { value: SortDirection; label: string }[] = [
  { value: 'DESC', label: 'Descending' },
  { value: 'ASC', label: 'Ascending' },
];
const OPERATOR_OPTIONS: { value: FilterOperator; label: string }[] = [
  { value: '=', label: '=' },
  { value: '!=', label: '!=' },
];
const EMPTY_FILTER: DimensionFilter = { key: '', operator: '=', value: '' };

function optionFor(value: string): { value: string; label: string } | null {
  return value ? { value, label: value } : null;
}

/** The console's Metrics Insights query builder (built without a capture). */
export function MetricsInsightsBuilder({
  query,
  onChange,
  errors,
  catalog,
  isLoadingMetrics,
}: MetricsInsightsBuilderProps) {
  // A FormField gives its ID to every control in it
  const orderDirectionId = useId();
  const keys = catalog.dimensionKeys(query.namespace, query.metricName);
  const statusType = isLoadingMetrics ? 'loading' : 'finished';

  function change(changes: Partial<InsightsQuery>): void {
    onChange({ ...query, ...changes });
  }

  function changeFilter(index: number, changes: Partial<DimensionFilter>): void {
    change({
      filters: query.filters.map((filter, filterIndex) =>
        filterIndex === index ? { ...filter, ...changes } : filter,
      ),
    });
  }

  return (
    <SpaceBetween size="l">
      <ColumnLayout columns={3}>
        <FormField label="Namespace" errorText={errors.namespace}>
          <Select
            selectedOption={optionFor(query.namespace)}
            options={toOptions(catalog.namespaces)}
            placeholder="Choose a namespace"
            filteringType="auto"
            statusType={statusType}
            loadingText="Loading metrics"
            empty="No metrics"
            onChange={({ detail }) =>
              change({
                namespace: detail.selectedOption.value ?? '',
                metricName: '',
                filters: [],
                groupBy: [],
              })
            }
          />
        </FormField>
        <FormField label="Metric name" errorText={errors.metricName}>
          <Select
            selectedOption={optionFor(query.metricName)}
            options={toOptions(catalog.metricNames(query.namespace))}
            placeholder="Choose a metric"
            filteringType="auto"
            disabled={!query.namespace}
            empty="No metrics"
            onChange={({ detail }) =>
              change({ metricName: detail.selectedOption.value ?? '', filters: [], groupBy: [] })
            }
          />
        </FormField>
        <FormField label="Statistic">
          <Select
            selectedOption={
              STATISTIC_OPTIONS.find((option) => option.value === query.statistic) ?? null
            }
            options={STATISTIC_OPTIONS}
            onChange={({ detail }) =>
              change({ statistic: detail.selectedOption.value as InsightsStatistic })
            }
          />
        </FormField>
      </ColumnLayout>

      <FormField
        label={
          <>
            Filter by - <i>optional</i>
          </>
        }
        description="Only the metrics whose dimensions match every filter."
      >
        <AttributeEditor<DimensionFilter>
          items={query.filters}
          addButtonText="Add filter"
          removeButtonText="Remove"
          empty="No filters."
          disableAddButton={keys.length === 0}
          onAddButtonClick={() => change({ filters: [...query.filters, EMPTY_FILTER] })}
          onRemoveButtonClick={({ detail }) =>
            change({
              filters: query.filters.filter((_filter, index) => index !== detail.itemIndex),
            })
          }
          definition={[
            {
              label: 'Dimension',
              control: (filter, index) => (
                <Select
                  selectedOption={optionFor(filter.key)}
                  options={toOptions(keys)}
                  placeholder="Choose a dimension"
                  onChange={({ detail }) =>
                    changeFilter(index, { key: detail.selectedOption.value ?? '', value: '' })
                  }
                />
              ),
            },
            {
              label: 'Operator',
              control: (filter, index) => (
                <Select
                  selectedOption={
                    OPERATOR_OPTIONS.find((option) => option.value === filter.operator) ?? null
                  }
                  options={OPERATOR_OPTIONS}
                  onChange={({ detail }) =>
                    changeFilter(index, { operator: detail.selectedOption.value as FilterOperator })
                  }
                />
              ),
            },
            {
              label: 'Value',
              control: (filter, index) => (
                <Autosuggest
                  value={filter.value}
                  options={toOptions(
                    catalog.dimensionValues(query.namespace, query.metricName, filter.key),
                  )}
                  placeholder="Enter a value"
                  enteredTextLabel={(text) => `Use: "${text}"`}
                  empty="No values"
                  onChange={({ detail }) => changeFilter(index, { value: detail.value })}
                />
              ),
            },
          ]}
        />
      </FormField>

      <ColumnLayout columns={3}>
        <FormField
          label={
            <>
              Group by - <i>optional</i>
            </>
          }
          description="One series for each combination of values."
        >
          <Multiselect
            selectedOptions={toOptions(query.groupBy)}
            options={toOptions(keys)}
            placeholder="Choose dimensions"
            disabled={keys.length === 0}
            empty="No dimensions"
            onChange={({ detail }) =>
              change({
                groupBy: detail.selectedOptions.map((option) => option.value ?? ''),
              })
            }
          />
        </FormField>
        <FormField
          label={
            <>
              Order by - <i>optional</i>
            </>
          }
        >
          <SpaceBetween size="xs">
            <Select
              ariaLabel="Order by"
              ariaLabelledby=""
              selectedOption={
                ORDER_OPTIONS.find(
                  (option) => option.value === (query.orderBy?.statistic ?? NO_ORDER),
                ) ?? null
              }
              options={ORDER_OPTIONS}
              onChange={({ detail }) => {
                const value = detail.selectedOption.value ?? NO_ORDER;
                change({
                  orderBy:
                    value === NO_ORDER
                      ? null
                      : {
                          statistic: value as InsightsStatistic,
                          direction: query.orderBy?.direction ?? 'DESC',
                        },
                });
              }}
            />
            {query.orderBy && (
              <Select
                controlId={orderDirectionId}
                ariaLabel="Order direction"
                ariaLabelledby=""
                selectedOption={
                  DIRECTION_OPTIONS.find((option) => option.value === query.orderBy?.direction) ??
                  null
                }
                options={DIRECTION_OPTIONS}
                onChange={({ detail }) =>
                  query.orderBy &&
                  change({
                    orderBy: {
                      ...query.orderBy,
                      direction: detail.selectedOption.value as SortDirection,
                    },
                  })
                }
              />
            )}
          </SpaceBetween>
        </FormField>
        <FormField
          label={
            <>
              Limit - <i>optional</i>
            </>
          }
          constraintText={`From 1 to ${MAX_QUERY_LIMIT} series.`}
          errorText={errors.limit}
        >
          <Input
            type="number"
            inputMode="numeric"
            value={query.limit}
            onChange={({ detail }) => change({ limit: detail.value })}
          />
        </FormField>
      </ColumnLayout>
    </SpaceBetween>
  );
}
