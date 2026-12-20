import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import {
  GRAPH_VIEW_LABELS,
  type ClassicGraph,
  type GraphView,
  type LegendPosition,
} from './classic-graph';

const VIEW_DESCRIPTIONS: Readonly<Record<GraphView, string>> = {
  line: 'Each series over time.',
  stacked: 'Series stacked over time.',
  number: 'The latest value of each series.',
  bar: 'The latest values side by side.',
  pie: 'The latest values as shares.',
};
const LEGEND_OPTIONS: { value: LegendPosition; label: string }[] = [
  { value: 'bottom', label: 'Bottom' },
  { value: 'hidden', label: 'Hidden' },
];

interface GraphOptionsTabProps {
  graph: ClassicGraph;
  onChange: (graph: ClassicGraph) => void;
}

function isGraphView(value: string): value is GraphView {
  return value in GRAPH_VIEW_LABELS;
}

/** An empty field means "from the data"; anything else must be a number. */
function parseBound(text: string): number | undefined | null {
  if (text.trim() === '') return undefined;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

function boundText(value: number | undefined): string {
  return value === undefined ? '' : String(value);
}

/**
 * The Options tab (built without a capture): graph type, the left Y axis label, unit, minimum and
 * maximum, and the legend. Changes apply to the graph at once; an invalid bound waits until fixed.
 */
export function GraphOptionsTab({ graph, onChange }: GraphOptionsTabProps) {
  // The fields keep what is typed ("-" on the way to "-5"); the graph gets valid numbers only
  const [boundTexts, setBoundTexts] = useState({
    min: boundText(graph.yAxis.min),
    max: boundText(graph.yAxis.max),
  });
  const min = parseBound(boundTexts.min);
  const max = parseBound(boundTexts.max);
  const minError = min === null ? 'Enter a number.' : undefined;
  const maxError =
    max === null
      ? 'Enter a number.'
      : min !== null && min !== undefined && max !== undefined && max <= min
        ? 'The maximum must be greater than the minimum.'
        : undefined;
  const isLineView = graph.view === 'line' || graph.view === 'stacked';

  function changeBound(bound: 'min' | 'max', text: string): void {
    const texts = { ...boundTexts, [bound]: text };
    setBoundTexts(texts);
    const nextMin = parseBound(texts.min);
    const nextMax = parseBound(texts.max);
    if (nextMin === null || nextMax === null) return;
    if (nextMin !== undefined && nextMax !== undefined && nextMax <= nextMin) return;
    onChange({ ...graph, yAxis: { ...graph.yAxis, min: nextMin, max: nextMax } });
  }

  return (
    <SpaceBetween size="l">
      <FormField label="Graph type">
        <Tiles
          value={graph.view}
          ariaLabel="Graph type"
          columns={4}
          items={(Object.keys(GRAPH_VIEW_LABELS) as GraphView[]).map((view) => ({
            value: view,
            label: GRAPH_VIEW_LABELS[view],
            description: VIEW_DESCRIPTIONS[view],
          }))}
          onChange={({ detail }) => {
            if (isGraphView(detail.value)) onChange({ ...graph, view: detail.value });
          }}
        />
      </FormField>
      <SpaceBetween size="s">
        <Header
          variant="h3"
          description={
            isLineView ? undefined : 'The axis settings apply to line and stacked area graphs.'
          }
        >
          Left Y axis
        </Header>
        <ColumnLayout columns={3}>
          <FormField
            label={
              <>
                Label - <i>optional</i>
              </>
            }
            description="Shown instead of the unit."
          >
            <Input
              value={graph.yAxis.label}
              ariaLabel="Left Y axis label"
              onChange={({ detail }) =>
                onChange({ ...graph, yAxis: { ...graph.yAxis, label: detail.value } })
              }
            />
          </FormField>
          <FormField
            label={
              <>
                Min - <i>optional</i>
              </>
            }
            errorText={minError}
          >
            <Input
              value={boundTexts.min}
              inputMode="decimal"
              ariaLabel="Left Y axis minimum"
              onChange={({ detail }) => changeBound('min', detail.value)}
            />
          </FormField>
          <FormField
            label={
              <>
                Max - <i>optional</i>
              </>
            }
            errorText={maxError}
          >
            <Input
              value={boundTexts.max}
              inputMode="decimal"
              ariaLabel="Left Y axis maximum"
              onChange={({ detail }) => changeBound('max', detail.value)}
            />
          </FormField>
        </ColumnLayout>
        <Checkbox
          checked={graph.yAxis.showUnits}
          onChange={({ detail }) =>
            onChange({ ...graph, yAxis: { ...graph.yAxis, showUnits: detail.checked } })
          }
        >
          Show units
        </Checkbox>
      </SpaceBetween>
      <FormField label="Legend position" description="Line and stacked area graphs show a legend.">
        <Select
          selectedOption={
            LEGEND_OPTIONS.find((option) => option.value === graph.legend) ??
            LEGEND_OPTIONS[0] ??
            null
          }
          options={LEGEND_OPTIONS}
          onChange={({ detail }) =>
            onChange({
              ...graph,
              legend: detail.selectedOption.value === 'hidden' ? 'hidden' : 'bottom',
            })
          }
        />
      </FormField>
    </SpaceBetween>
  );
}
