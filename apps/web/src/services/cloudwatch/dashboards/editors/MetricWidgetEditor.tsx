import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useEffect, useState } from 'react';

import { MetricsWorkspace } from '../../metrics/MetricsWorkspace';
import type { GraphTimeRange } from '../../time-range/graph-time-range';
import { readMetricWidget, type MetricView } from '../metric-widget';
import { buildMetricProperties, toMetricRows, type MetricWidgetDraft } from '../widget-builders';
import { MetricWidgetBody } from '../widgets/MetricWidgetBody';
import { ExpressionsEditor } from './ExpressionsEditor';
import { METRIC_VIEW_LABELS, hasDraftErrors, validateMetricDraft } from './metric-widget-draft';

const PREVIEW_HEIGHT_PX = 200;
/** The preview waits for typing to pause, so each keystroke is not a GetMetricData call. */
const PREVIEW_DELAY_MS = 600;
const VIEW_OPTIONS = Object.entries(METRIC_VIEW_LABELS).map(([value, label]) => ({ value, label }));

function isMetricView(value: string | undefined): value is MetricView {
  return value !== undefined && value in METRIC_VIEW_LABELS;
}

/** An empty field is not 0: it fails the gauge range check instead. */
function parseBound(text: string): number {
  return text.trim() === '' ? Number.NaN : Number(text);
}

function defaultTitle(draft: MetricWidgetDraft): string {
  return draft.rows.length === 1 && draft.expressions.length === 0
    ? (draft.rows[0]?.metric.metricName ?? '')
    : 'Untitled graph';
}

interface MetricWidgetEditorProps {
  initial: MetricWidgetDraft;
  isNew: boolean;
  range: GraphTimeRange;
  onSubmit: (draft: MetricWidgetDraft) => void;
  onDismiss: () => void;
}

/**
 * A metric widget's editor (built without a capture): the widget type and title, the metrics
 * browser, math, SEARCH() and Metrics Insights expressions, and a preview of the widget.
 */
export function MetricWidgetEditor({
  initial,
  isNew,
  range: initialRange,
  onSubmit,
  onDismiss,
}: MetricWidgetEditorProps) {
  const [draft, setDraft] = useState(initial);
  const [range, setRange] = useState(initialRange);
  const [isSubmitted, setIsSubmitted] = useState(false);
  // The fields keep what is typed ("-" on the way to "-5"); the draft gets the numbers
  const [gaugeText, setGaugeText] = useState({
    min: String(initial.gaugeRange?.min ?? 0),
    max: String(initial.gaugeRange?.max ?? 100),
  });
  const errors = validateMetricDraft(draft);
  const shownErrors = isSubmitted ? errors : { expressions: [] };
  const hiddenCount = draft.rows.filter((row) => !row.visible).length;
  const [previewDraft, setPreviewDraft] = useState(initial);
  const preview = readMetricWidget(buildMetricProperties(previewDraft));

  useEffect(() => {
    const timer = setTimeout(() => setPreviewDraft(draft), PREVIEW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft]);

  function submit(): void {
    setIsSubmitted(true);
    if (hasDraftErrors(errors)) return;
    onSubmit({ ...draft, title: draft.title.trim() || defaultTitle(draft) });
  }

  return (
    <Modal
      visible
      size="max"
      header={isNew ? `Add ${METRIC_VIEW_LABELS[draft.view].toLowerCase()} widget` : 'Edit widget'}
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" onClick={submit}>
              {isNew ? 'Create widget' : 'Update widget'}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <ColumnLayout columns={3}>
          <FormField
            label={
              <>
                Widget title - <i>optional</i>
              </>
            }
          >
            <Input
              value={draft.title}
              placeholder={defaultTitle(draft)}
              ariaLabel="Widget title"
              onChange={({ detail }) => setDraft({ ...draft, title: detail.value })}
            />
          </FormField>
          <FormField label="Widget type">
            <Select
              selectedOption={{ value: draft.view, label: METRIC_VIEW_LABELS[draft.view] }}
              options={VIEW_OPTIONS}
              onChange={({ detail }) => {
                const view = detail.selectedOption.value;
                if (!isMetricView(view)) return;
                const gaugeRange = {
                  min: parseBound(gaugeText.min),
                  max: parseBound(gaugeText.max),
                };
                setDraft({ ...draft, view, gaugeRange: view === 'gauge' ? gaugeRange : null });
              }}
            />
          </FormField>
          {draft.view === 'gauge' && (
            <FormField label="Gauge range" errorText={shownErrors.gauge}>
              <SpaceBetween direction="horizontal" size="xs">
                {(['min', 'max'] as const).map((bound) => (
                  <Input
                    key={bound}
                    inputMode="decimal"
                    ariaLabel={bound === 'min' ? 'Gauge minimum' : 'Gauge maximum'}
                    value={gaugeText[bound]}
                    onChange={({ detail }) => {
                      const text = { ...gaugeText, [bound]: detail.value };
                      setGaugeText(text);
                      setDraft({
                        ...draft,
                        gaugeRange: { min: parseBound(text.min), max: parseBound(text.max) },
                      });
                    }}
                  />
                ))}
              </SpaceBetween>
            </FormField>
          )}
        </ColumnLayout>
        <MetricsWorkspace
          graphedMetrics={draft.rows.map((row) => row.metric)}
          onGraphedMetricsChange={(metrics) =>
            setDraft((current) => ({
              ...current,
              rows: toMetricRows(
                metrics,
                current.rows,
                current.expressions.map((expression) => expression.id),
              ),
            }))
          }
          selectionType="multi"
          range={range}
          onRangeChange={setRange}
          graphAriaLabel="Selected metrics graph"
        />
        <ExpressionsEditor
          draft={draft}
          errors={shownErrors.expressions}
          onChange={(expressions) => setDraft({ ...draft, expressions })}
        />
        {draft.expressions.length > 0 && draft.rows.length > 0 && (
          <Checkbox
            checked={hiddenCount === draft.rows.length}
            indeterminate={hiddenCount > 0 && hiddenCount < draft.rows.length}
            onChange={({ detail }) =>
              setDraft({
                ...draft,
                rows: draft.rows.map((row) => ({ ...row, visible: !detail.checked })),
              })
            }
          >
            Graph only the expressions (the metrics stay in the widget for the expressions to use)
          </Checkbox>
        )}
        {shownErrors.form && <Box color="text-status-error">{shownErrors.form}</Box>}
        <Container header={<Header variant="h3">Widget preview</Header>}>
          <MetricWidgetBody
            settings={preview}
            range={range}
            height={PREVIEW_HEIGHT_PX}
            ariaLabel="Widget preview"
          />
        </Container>
      </SpaceBetween>
    </Modal>
  );
}
