import type { WidgetPosition } from '../dashboard-body';
import type { JsonObject } from '../json-values';
import { REGION } from '../metric-widget';
import {
  DEFAULT_EXPLORER_PERIOD,
  DEFAULT_EXPLORER_TITLE,
  EXPLORER_RESOURCE_TYPES,
  readExplorerWidget,
  type ExplorerView,
  type ExplorerWidgetSettings,
} from './explorer-widget';

/** A dashboard's explorer widget fills the width, with room for a row of graphs. */
const NEW_EXPLORER_SIZE = { width: 24, height: 8 };
/** The console's metrics array holds at most 100 metrics. */
export const MAX_EXPLORER_METRICS = 100;
const DEFAULT_ROWS_PER_PAGE = 8;

export const EXPLORER_STATISTICS = ['Average', 'Sum', 'Minimum', 'Maximum', 'SampleCount'] as const;

export interface ExplorerWidgetDraft {
  title: string;
  resourceType: string;
  metricNames: string[];
  stat: string;
  /** Only these resources; empty means all of them. */
  resources: string[];
  /** One graph for each resource. */
  split: boolean;
  view: ExplorerView;
  graphsPerRow: number;
}

export function emptyExplorerDraft(): ExplorerWidgetDraft {
  return {
    title: '',
    resourceType: '',
    metricNames: [],
    stat: 'Average',
    resources: [],
    split: false,
    view: 'line',
    graphsPerRow: 2,
  };
}

export function explorerDraftFromSettings(settings: ExplorerWidgetSettings): ExplorerWidgetDraft {
  const dimension = EXPLORER_RESOURCE_TYPES[settings.resourceType]?.dimension;
  return {
    title: settings.title === DEFAULT_EXPLORER_TITLE ? '' : settings.title,
    resourceType: settings.resourceType,
    metricNames: settings.metrics.map((metric) => metric.metricName),
    stat: settings.metrics[0]?.stat ?? 'Average',
    resources: settings.labels.flatMap((label) =>
      label.key === dimension && label.value !== null ? [label.value] : [],
    ),
    split: settings.splitBy !== '',
    view: settings.view,
    graphsPerRow: settings.graphsPerRow,
  };
}

export function explorerDraftFromProperties(properties: JsonObject): ExplorerWidgetDraft {
  return explorerDraftFromSettings(readExplorerWidget(properties));
}

export function validateExplorerDraft(
  draft: ExplorerWidgetDraft,
): Partial<Record<'resourceType' | 'metricNames', string>> {
  if (!EXPLORER_RESOURCE_TYPES[draft.resourceType]) {
    return { resourceType: 'Choose a resource type.' };
  }
  if (draft.metricNames.length === 0) return { metricNames: 'Choose at least one metric.' };
  if (draft.metricNames.length > MAX_EXPLORER_METRICS) {
    return { metricNames: `Choose at most ${MAX_EXPLORER_METRICS} metrics.` };
  }
  return {};
}

/**
 * The properties of an explorer widget. Editing keeps what Playground does not edit (the period,
 * the legend, an aggregation) from `previous`.
 */
export function buildExplorerProperties(
  draft: ExplorerWidgetDraft,
  previous: JsonObject = {},
): JsonObject {
  const dimension = EXPLORER_RESOURCE_TYPES[draft.resourceType]?.dimension ?? '';
  const previousOptions =
    typeof previous.widgetOptions === 'object' && previous.widgetOptions !== null
      ? (previous.widgetOptions as JsonObject)
      : { legend: { position: 'bottom' }, rowsPerPage: DEFAULT_ROWS_PER_PAGE };
  const properties: JsonObject = {
    ...previous,
    metrics: draft.metricNames.map((metricName) => ({
      metricName,
      resourceType: draft.resourceType,
      stat: draft.stat,
    })),
    labels: draft.resources.map((value) => ({ key: dimension, value })),
    widgetOptions: {
      ...previousOptions,
      view: draft.view === 'bar' || draft.view === 'pie' ? draft.view : 'timeSeries',
      stacked: draft.view === 'stacked',
      widgetsPerRow: draft.graphsPerRow,
    },
    period: typeof previous.period === 'number' ? previous.period : DEFAULT_EXPLORER_PERIOD,
    region: REGION,
    title: draft.title.trim() === '' ? DEFAULT_EXPLORER_TITLE : draft.title.trim(),
  };
  if (draft.split) properties.splitBy = dimension;
  else delete properties.splitBy;
  return properties;
}

export function newExplorerWidgetPosition(y: number): WidgetPosition {
  return { x: 0, y, ...NEW_EXPLORER_SIZE };
}

export function createExplorerWidgetJson(draft: ExplorerWidgetDraft, y: number): JsonObject {
  return {
    type: 'explorer',
    ...newExplorerWidgetPosition(y),
    properties: buildExplorerProperties(draft),
  };
}
