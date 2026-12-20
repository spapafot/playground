import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMemo, useState } from 'react';

import { useMetrics } from '../../metrics/metrics-queries';
import type { GraphTimeRange } from '../../time-range/graph-time-range';
import { EditorModal } from '../editors/EditorModal';
import { chartHeight } from '../widgets/grid-size';
import {
  EXPLORER_RESOURCE_TYPES,
  MAX_GRAPHS_PER_ROW,
  readExplorerWidget,
  resourceMetricNames,
  resourceNames,
  resourceTypesWithMetrics,
  type ExplorerView,
} from './explorer-widget';
import {
  buildExplorerProperties,
  EXPLORER_STATISTICS,
  validateExplorerDraft,
  type ExplorerWidgetDraft,
} from './explorer-widget-draft';
import { ExplorerWidgetBody } from './ExplorerWidgetBody';

const PREVIEW_ROWS = 7;
const STATISTIC_LABELS: Readonly<Record<string, string>> = {
  Average: 'Average',
  Sum: 'Sum',
  Minimum: 'Minimum',
  Maximum: 'Maximum',
  SampleCount: 'Sample count',
};
const VIEW_OPTIONS: { value: ExplorerView; label: string }[] = [
  { value: 'line', label: 'Line' },
  { value: 'stacked', label: 'Stacked area' },
  { value: 'bar', label: 'Bar' },
  { value: 'pie', label: 'Pie' },
];
const NO_SPLIT = 'none';
const SPLIT = 'split';

function toOptions(values: readonly string[]) {
  return values.map((value) => ({ value, label: value }));
}

interface ExplorerWidgetEditorProps {
  isNew: boolean;
  initial: ExplorerWidgetDraft;
  range: GraphTimeRange;
  onSubmit: (draft: ExplorerWidgetDraft) => void;
  onDismiss: () => void;
}

/** Add or edit an explorer widget (built without a capture), with a live preview. */
export function ExplorerWidgetEditor({
  isNew,
  initial,
  range,
  onSubmit,
  onDismiss,
}: ExplorerWidgetEditorProps) {
  const [draft, setDraft] = useState(initial);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const metrics = useMetrics();
  const allMetrics = metrics.data ?? [];
  const resource = EXPLORER_RESOURCE_TYPES[draft.resourceType];
  const errors = validateExplorerDraft(draft);
  const shown = isSubmitted ? errors : {};
  const change = (changes: Partial<ExplorerWidgetDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  const typeOptions = resourceTypesWithMetrics(allMetrics).map((resourceType) => ({
    value: resourceType,
    label: EXPLORER_RESOURCE_TYPES[resourceType]?.label ?? resourceType,
    description: resourceType,
  }));
  const metricNames = resource
    ? resourceMetricNames(resource.namespace, resource.dimension, allMetrics)
    : [];
  const names = resource ? resourceNames(resource.namespace, resource.dimension, allMetrics) : [];
  const previewSettings = useMemo(
    () => readExplorerWidget(buildExplorerProperties(draft)),
    [draft],
  );

  return (
    <EditorModal
      header={isNew ? 'Add explorer widget' : 'Edit explorer widget'}
      submitText={isNew ? 'Create widget' : 'Update widget'}
      size="max"
      onDismiss={onDismiss}
      onSubmit={() => {
        setIsSubmitted(true);
        if (Object.keys(errors).length === 0) onSubmit(draft);
      }}
    >
      <SpaceBetween size="l">
        <ColumnLayout columns={3}>
          <FormField label="Widget title - optional">
            <Input
              value={draft.title}
              placeholder="Explorer"
              onChange={({ detail }) => change({ title: detail.value })}
            />
          </FormField>
          <FormField
            label="Resource type"
            description="Playground graphs the resources whose metrics the emulator publishes."
            errorText={shown.resourceType}
          >
            <Select
              selectedOption={
                typeOptions.find((option) => option.value === draft.resourceType) ?? null
              }
              options={typeOptions}
              placeholder="Choose a resource type"
              statusType={metrics.isPending ? 'loading' : 'finished'}
              loadingText="Loading metrics"
              empty="No resources publish metrics yet"
              onChange={({ detail }) =>
                change({
                  resourceType: detail.selectedOption.value ?? '',
                  metricNames: [],
                  resources: [],
                })
              }
            />
          </FormField>
          <FormField label="Statistic">
            <Select
              selectedOption={{
                value: draft.stat,
                label: STATISTIC_LABELS[draft.stat] ?? draft.stat,
              }}
              options={EXPLORER_STATISTICS.map((stat) => ({
                value: stat,
                label: STATISTIC_LABELS[stat],
              }))}
              onChange={({ detail }) => change({ stat: detail.selectedOption.value ?? 'Average' })}
            />
          </FormField>
        </ColumnLayout>
        <ColumnLayout columns={2}>
          <FormField label="Metrics" errorText={shown.metricNames}>
            <Multiselect
              selectedOptions={toOptions(draft.metricNames)}
              options={toOptions(metricNames)}
              placeholder="Choose metrics"
              filteringType="auto"
              disabled={!resource}
              empty="No metrics"
              onChange={({ detail }) =>
                change({ metricNames: detail.selectedOptions.map((option) => option.value ?? '') })
              }
            />
          </FormField>
          <FormField
            label={resource ? `From: ${resource.dimension}` : 'From'}
            description="Only the resources you choose. Without a choice, all of them."
          >
            <Multiselect
              selectedOptions={toOptions(draft.resources)}
              options={toOptions(names)}
              placeholder="All resources"
              filteringType="auto"
              disabled={!resource}
              empty="No resources"
              onChange={({ detail }) =>
                change({ resources: detail.selectedOptions.map((option) => option.value ?? '') })
              }
            />
          </FormField>
        </ColumnLayout>
        <ColumnLayout columns={3}>
          <FormField
            label="Split by"
            description="One graph for each resource, or one graph for all."
          >
            <Select
              selectedOption={
                draft.split && resource
                  ? { value: SPLIT, label: resource.dimension }
                  : { value: NO_SPLIT, label: 'No split' }
              }
              options={[
                { value: NO_SPLIT, label: 'No split' },
                ...(resource ? [{ value: SPLIT, label: resource.dimension }] : []),
              ]}
              onChange={({ detail }) => change({ split: detail.selectedOption.value === SPLIT })}
            />
          </FormField>
          <FormField label="Graph type">
            <Select
              selectedOption={VIEW_OPTIONS.find((option) => option.value === draft.view) ?? null}
              options={VIEW_OPTIONS}
              onChange={({ detail }) => {
                const view = VIEW_OPTIONS.find(
                  (option) => option.value === detail.selectedOption.value,
                );
                if (view) change({ view: view.value });
              }}
            />
          </FormField>
          <FormField label="Graphs per row">
            <Select
              selectedOption={{
                value: String(draft.graphsPerRow),
                label: String(draft.graphsPerRow),
              }}
              options={Array.from({ length: MAX_GRAPHS_PER_ROW }, (_item, index) => ({
                value: String(index + 1),
                label: String(index + 1),
              }))}
              onChange={({ detail }) =>
                change({ graphsPerRow: Number(detail.selectedOption.value) })
              }
            />
          </FormField>
        </ColumnLayout>
        <FormField label="Widget preview" stretch>
          {Object.keys(errors).length === 0 ? (
            <ExplorerWidgetBody
              settings={previewSettings}
              range={range}
              height={chartHeight(PREVIEW_ROWS)}
            />
          ) : (
            'Choose a resource type and a metric to see the graphs.'
          )}
        </FormField>
      </SpaceBetween>
    </EditorModal>
  );
}
