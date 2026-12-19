import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import Checkbox from '@cloudscape-design/components/checkbox';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import type { MetricRow } from '../dashboards/metric-widget';
import {
  addExpression,
  expressionErrors,
  takesPeriod,
  type ClassicGraph,
  type GraphExpression,
} from './classic-graph';
import { EMPTY_EXPRESSION_ID, MATH_TEMPLATES } from './graph-expressions';
import {
  DEFAULT_PERIOD_SECONDS,
  DEFAULT_STATISTIC,
  GRAPH_PERIODS,
  STATISTIC_OPTIONS,
  periodOption,
  periodOptions,
} from './metrics-format';
import { describeMetric, metricLabels } from './metrics-model';

/** GetMetricData takes expressions of up to 2,048 characters. */
const MAX_EXPRESSION_LENGTH = 2048;
const INSIGHTS_QUERY_ID = 'metrics-insights';
/** GetMetricData ids start with a lowercase letter. */
const QUERY_ID_PATTERN = /^[a-z][a-zA-Z0-9_]*$/;

type GraphRowItem =
  | { kind: 'expression'; index: number; id: string; expression: GraphExpression }
  | { kind: 'metric'; index: number; id: string; row: MetricRow };

interface GraphedMetricsTableProps {
  graph: ClassicGraph;
  onChange: (graph: ClassicGraph) => void;
  onAddQuery: () => void;
}

function statisticOption(stat: string) {
  return STATISTIC_OPTIONS.find((option) => option.value === stat) ?? { value: stat, label: stat };
}

function mathMenuItems(metricCount: number): ButtonDropdownProps.ItemOrGroup[] {
  return [
    { id: EMPTY_EXPRESSION_ID, text: 'Start with empty expression' },
    {
      text: 'Common',
      items: MATH_TEMPLATES.map((template) => ({
        id: template.id,
        text: template.text,
        disabled: metricCount < template.minimumMetrics,
        disabledReason:
          template.minimumMetrics === 1
            ? 'Graph a metric first.'
            : `Graph ${template.minimumMetrics} metrics first.`,
      })),
    },
  ];
}

/**
 * The Graphed metrics tab (built without a capture): math, SEARCH, Metrics Insights and data
 * source rows, then the metrics, each with its id, label, details, statistic, period, a visible
 * toggle and remove. Labels and expressions are edited in place.
 */
export function GraphedMetricsTable({ graph, onChange, onAddQuery }: GraphedMetricsTableProps) {
  const errors = expressionErrors(graph);
  const defaultLabels = metricLabels(graph.rows.map((row) => row.metric));
  const metricIds = graph.rows.map((row) => row.id);
  const items: GraphRowItem[] = [
    ...graph.expressions.map((expression, index): GraphRowItem => ({
      kind: 'expression',
      index,
      id: expression.id,
      expression,
    })),
    ...graph.rows.map((row, index): GraphRowItem => ({ kind: 'metric', index, id: row.id, row })),
  ];

  function labelOf(item: GraphRowItem): string {
    if (item.kind === 'expression') return item.expression.label.trim() || item.expression.id;
    return item.row.label ?? defaultLabels[item.index] ?? item.row.metric.metricName;
  }

  function changeExpression(index: number, changes: Partial<GraphExpression>): void {
    onChange({
      ...graph,
      expressions: graph.expressions.map((expression, itemIndex) =>
        itemIndex === index ? { ...expression, ...changes } : expression,
      ),
    });
  }

  function changeRow(index: number, changes: Partial<MetricRow>): void {
    onChange({
      ...graph,
      rows: graph.rows.map((row, itemIndex) =>
        itemIndex === index ? { ...row, ...changes } : row,
      ),
    });
  }

  function remove(item: GraphRowItem): void {
    onChange(
      item.kind === 'expression'
        ? { ...graph, expressions: graph.expressions.filter((_, index) => index !== item.index) }
        : { ...graph, rows: graph.rows.filter((_, index) => index !== item.index) },
    );
  }

  function addMath(templateId: string): void {
    const template = MATH_TEMPLATES.find((candidate) => candidate.id === templateId);
    onChange(addExpression(graph, template ? template.expression(metricIds) : ''));
  }

  function submitEdit(item: GraphRowItem, columnId: string, value: string): void {
    if (columnId === 'label') {
      const label = value.trim();
      if (item.kind === 'expression') changeExpression(item.index, { label });
      else changeRow(item.index, { label: label === '' ? undefined : label });
    } else if (columnId === 'details' && item.kind === 'expression') {
      const expression = value.trim();
      changeExpression(item.index, {
        expression,
        // A row that becomes a Metrics Insights or data source query needs a period
        period: takesPeriod(expression)
          ? (item.expression.period ?? DEFAULT_PERIOD_SECONDS)
          : undefined,
      });
    } else if (columnId === 'id' && item.kind === 'expression') {
      changeExpression(item.index, { id: value.trim() });
    }
  }

  const textEditCell =
    (ariaLabel: string, initialValue: (item: GraphRowItem) => string) =>
    (item: GraphRowItem, { currentValue, setValue }: TableProps.CellContext<string>) => (
      <Input
        autoFocus
        ariaLabel={`${ariaLabel} of ${labelOf(item)}`}
        value={currentValue ?? initialValue(item)}
        onChange={({ detail }) => setValue(detail.value)}
      />
    );

  const columns: TableProps.ColumnDefinition<GraphRowItem>[] = [
    {
      id: 'visible',
      header: 'Visible',
      cell: (item) => (
        <Checkbox
          checked={item.kind === 'expression' ? item.expression.visible : item.row.visible}
          ariaLabel={`Show ${labelOf(item)}`}
          onChange={({ detail }) =>
            item.kind === 'expression'
              ? changeExpression(item.index, { visible: detail.checked })
              : changeRow(item.index, { visible: detail.checked })
          }
        />
      ),
    },
    {
      id: 'id',
      header: 'Id',
      cell: (item) => {
        const error = item.kind === 'expression' ? errors[item.index]?.id : undefined;
        return error === undefined ? (
          item.id
        ) : (
          <StatusIndicator type="warning">{`${item.id || '-'}: ${error}`}</StatusIndicator>
        );
      },
      editConfig: {
        ariaLabel: 'Id',
        editIconAriaLabel: 'editable',
        errorIconAriaLabel: 'Id error',
        disabledReason: (item) =>
          item.kind === 'metric' ? 'Metric ids stay as they are; expressions use them.' : undefined,
        validation: (_item, value) =>
          value !== undefined && !QUERY_ID_PATTERN.test(value.trim())
            ? 'Start with a lowercase letter; use letters, numbers and underscores.'
            : undefined,
        editingCell: textEditCell('Id', (item) => item.id),
      },
    },
    {
      id: 'label',
      header: 'Label',
      isRowHeader: true,
      cell: labelOf,
      editConfig: {
        ariaLabel: 'Label',
        editIconAriaLabel: 'editable',
        errorIconAriaLabel: 'Label error',
        editingCell: textEditCell('Label', labelOf),
      },
    },
    {
      id: 'details',
      header: 'Details',
      cell: (item) => {
        if (item.kind === 'metric') return describeMetric(item.row.metric);
        const error = errors[item.index]?.expression;
        return error === undefined ? (
          <Box variant="code">{item.expression.expression}</Box>
        ) : (
          <StatusIndicator type="warning">{error}</StatusIndicator>
        );
      },
      editConfig: {
        ariaLabel: 'Details',
        editIconAriaLabel: 'editable',
        errorIconAriaLabel: 'Expression error',
        disabledReason: (item) =>
          item.kind === 'metric' ? 'Choose other metrics on the Browse tab.' : undefined,
        validation: (_item, value) => {
          if (value === undefined) return undefined;
          if (value.trim() === '') return 'Enter an expression.';
          return value.length > MAX_EXPRESSION_LENGTH
            ? `Expressions can have up to ${MAX_EXPRESSION_LENGTH.toLocaleString('en-US')} characters.`
            : undefined;
        },
        editingCell: textEditCell('Expression', (item) =>
          item.kind === 'expression' ? item.expression.expression : '',
        ),
      },
    },
    {
      id: 'statistic',
      header: 'Statistic',
      cell: (item) =>
        item.kind === 'expression' ? (
          '-'
        ) : (
          <Select
            selectedOption={statisticOption(item.row.metric.stat)}
            options={STATISTIC_OPTIONS}
            ariaLabel={`Statistic of ${labelOf(item)}`}
            expandToViewport
            onChange={({ detail }) =>
              changeRow(item.index, {
                metric: {
                  ...item.row.metric,
                  stat: detail.selectedOption.value ?? DEFAULT_STATISTIC,
                },
              })
            }
          />
        ),
    },
    {
      id: 'period',
      header: 'Period',
      cell: (item) => {
        const period = item.kind === 'metric' ? item.row.metric.period : item.expression.period;
        if (period === undefined) return '-';
        return (
          <Select
            selectedOption={periodOption(period)}
            options={periodOptions(GRAPH_PERIODS)}
            ariaLabel={`Period of ${labelOf(item)}`}
            expandToViewport
            onChange={({ detail }) => {
              const next = Number(detail.selectedOption.value);
              if (item.kind === 'metric') {
                changeRow(item.index, { metric: { ...item.row.metric, period: next } });
              } else {
                changeExpression(item.index, { period: next });
              }
            }}
          />
        );
      },
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: (item) => (
        <Button
          variant="icon"
          iconName="remove"
          ariaLabel={`Remove ${labelOf(item)}`}
          onClick={() => remove(item)}
        />
      ),
    },
  ];

  return (
    <Table
      items={items}
      trackBy={(item) => `${item.kind}-${item.index}`}
      variant="embedded"
      columnDefinitions={columns}
      submitEdit={(item, column, value) => submitEdit(item, column.id ?? '', String(value ?? ''))}
      ariaLabels={{
        tableLabel: 'Graphed metrics',
        activateEditLabel: (column, item) => `Edit ${String(column.header)} of ${labelOf(item)}`,
        cancelEditLabel: () => 'Cancel edit',
        submitEditLabel: () => 'Submit edit',
      }}
      header={
        <Header
          variant="h3"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <ButtonDropdown
                items={mathMenuItems(graph.rows.length)}
                onItemClick={({ detail }) => addMath(detail.id)}
                expandToViewport
              >
                Add math
              </ButtonDropdown>
              <ButtonDropdown
                items={[{ id: INSIGHTS_QUERY_ID, text: 'Metrics Insights query' }]}
                onItemClick={onAddQuery}
                expandToViewport
              >
                Add query
              </ButtonDropdown>
            </SpaceBetween>
          }
        >
          Graphed metrics
        </Header>
      }
      empty={
        <EmptyState
          title="No graphed metrics"
          description="Select metrics on the Browse tab, or add math or a query."
        />
      }
    />
  );
}
