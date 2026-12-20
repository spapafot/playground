import type { GraphTimeRange } from '../../time-range/graph-time-range';
import { parseWidgets } from '../dashboard-body';
import { appendWidget, nextWidgetRow, replaceWidget } from '../dashboard-edits';
import {
  buildCustomProperties,
  createCustomWidgetJson,
  customDraftFromProperties,
  emptyCustomDraft,
} from '../custom/custom-widget';
import { CustomWidgetEditor } from '../custom/CustomWidgetEditor';
import { AddWidgetModal } from '../editors/AddWidgetModal';
import {
  buildExplorerProperties,
  createExplorerWidgetJson,
  emptyExplorerDraft,
  explorerDraftFromProperties,
} from '../explorer/explorer-widget-draft';
import { ExplorerWidgetEditor } from '../explorer/ExplorerWidgetEditor';
import { AlarmWidgetEditor } from '../editors/AlarmWidgetEditor';
import { LogWidgetEditor } from '../editors/LogWidgetEditor';
import { emptyMetricDraft, metricDraftFromProperties } from '../editors/metric-widget-draft';
import { MetricWidgetEditor } from '../editors/MetricWidgetEditor';
import { SourceEditorModal } from '../editors/SourceEditorModal';
import { DEFAULT_MARKDOWN, TextWidgetEditor } from '../editors/TextWidgetEditor';
import { isObject } from '../json-values';
import { joinLogWidgetQuery } from '../log-widget';
import {
  buildMetricProperties,
  createAlarmWidgetJson,
  createLogWidgetJson,
  createMetricWidgetJson,
  createTextWidgetJson,
  widgetProperties,
  withProperties,
  type WidgetType,
} from '../widget-builders';

const SOURCE_INDENT = 2;

export type WidgetModal =
  | { kind: 'choose-type' }
  | { kind: 'new'; type: WidgetType }
  | { kind: 'edit'; index: number }
  | { kind: 'source'; index: number };

interface WidgetModalsProps {
  modal: WidgetModal;
  rawWidgets: readonly unknown[];
  range: GraphTimeRange;
  onModalChange: (modal: WidgetModal | null) => void;
  onApply: (rawWidgets: unknown[]) => void;
}

function checkWidgetSource(source: string): { widget: unknown } | { error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    return { error: 'The widget source is not valid JSON.' };
  }
  if (!isObject(parsed) || typeof parsed.type !== 'string') {
    return { error: 'A widget is a JSON object with a "type", such as "metric" or "text".' };
  }
  return { widget: parsed };
}

/** The open widget dialog: the type chooser, a type's editor or the widget's JSON source. */
export function WidgetModals({
  modal,
  rawWidgets,
  range,
  onModalChange,
  onApply,
}: WidgetModalsProps) {
  const close = () => onModalChange(null);
  const newRow = nextWidgetRow(rawWidgets);

  if (modal.kind === 'choose-type') {
    return (
      <AddWidgetModal onDismiss={close} onNext={(type) => onModalChange({ kind: 'new', type })} />
    );
  }

  if (modal.kind === 'source') {
    return (
      <SourceEditorModal
        header="Edit widget source"
        description="The widget as the dashboard body stores it. Changes apply when you choose Update widget, and are kept when you save the dashboard."
        initialSource={JSON.stringify(rawWidgets[modal.index] ?? {}, null, SOURCE_INDENT)}
        submitText="Update widget"
        ariaLabel="Widget source"
        onDismiss={close}
        onSubmit={(source) => {
          const checked = checkWidgetSource(source);
          if ('error' in checked) return checked.error;
          onApply(replaceWidget(rawWidgets, modal.index, checked.widget));
          close();
          return null;
        }}
      />
    );
  }

  const index = modal.kind === 'edit' ? modal.index : null;
  const widget = index === null ? null : parseWidgets(rawWidgets)[index];
  const type: WidgetType | 'unsupported' =
    modal.kind === 'new'
      ? modal.type
      : widget?.kind === 'metric'
        ? widget.view
        : (widget?.kind ?? 'unsupported');
  const isNew = index === null;
  const apply = (newWidget: unknown, properties: Record<string, unknown>) => {
    onApply(
      index === null
        ? appendWidget(rawWidgets, newWidget)
        : replaceWidget(rawWidgets, index, withProperties(rawWidgets[index], properties)),
    );
    close();
  };

  switch (type) {
    case 'text':
      return (
        <TextWidgetEditor
          isNew={isNew}
          initialMarkdown={widget?.kind === 'text' ? widget.markdown : DEFAULT_MARKDOWN}
          onDismiss={close}
          onSubmit={(markdown) => apply(createTextWidgetJson(markdown, newRow), { markdown })}
        />
      );
    case 'alarm':
      return (
        <AlarmWidgetEditor
          isNew={isNew}
          initialTitle={widget?.kind === 'alarm' ? widget.title : ''}
          initialAlarmArns={widget?.kind === 'alarm' ? widget.alarms : []}
          onDismiss={close}
          onSubmit={(title, alarms) =>
            apply(createAlarmWidgetJson(title, alarms, newRow), { title, alarms })
          }
        />
      );
    case 'log':
      return (
        <LogWidgetEditor
          isNew={isNew}
          initialTitle={widget?.kind === 'log' ? widget.title : ''}
          initialQuery={widget?.kind === 'log' ? widget.query : ''}
          onDismiss={close}
          onSubmit={(title, logGroupNames, queryString) =>
            apply(createLogWidgetJson(title, logGroupNames, queryString, newRow), {
              title,
              query: joinLogWidgetQuery(logGroupNames, queryString),
            })
          }
        />
      );
    case 'explorer': {
      const previous = index === null ? {} : widgetProperties(rawWidgets[index]);
      return (
        <ExplorerWidgetEditor
          isNew={isNew}
          initial={index === null ? emptyExplorerDraft() : explorerDraftFromProperties(previous)}
          range={range}
          onDismiss={close}
          onSubmit={(draft) => {
            if (index === null) {
              apply(createExplorerWidgetJson(draft, newRow), {});
              return;
            }
            // The properties are replaced, not merged, so a split that was turned off goes away
            const stored = rawWidgets[index];
            const properties = buildExplorerProperties(draft, previous);
            onApply(
              replaceWidget(rawWidgets, index, { ...(isObject(stored) ? stored : {}), properties }),
            );
            close();
          }}
        />
      );
    }
    case 'custom': {
      const previous = index === null ? {} : widgetProperties(rawWidgets[index]);
      return (
        <CustomWidgetEditor
          isNew={isNew}
          initial={index === null ? emptyCustomDraft() : customDraftFromProperties(previous)}
          range={range}
          onDismiss={close}
          onSubmit={(draft) => {
            if (index === null) {
              apply(createCustomWidgetJson(draft, newRow), {});
              return;
            }
            const stored = rawWidgets[index];
            const properties = buildCustomProperties(draft, previous);
            onApply(
              replaceWidget(rawWidgets, index, { ...(isObject(stored) ? stored : {}), properties }),
            );
            close();
          }}
        />
      );
    }
    case 'unsupported':
      // Widgets Playground cannot show are edited as source
      return index === null ? null : (
        <WidgetModals
          modal={{ kind: 'source', index }}
          rawWidgets={rawWidgets}
          range={range}
          onModalChange={onModalChange}
          onApply={onApply}
        />
      );
    default: {
      const previous = index === null ? {} : widgetProperties(rawWidgets[index]);
      return (
        <MetricWidgetEditor
          isNew={isNew}
          initial={index === null ? emptyMetricDraft(type) : metricDraftFromProperties(previous)}
          range={range}
          onDismiss={close}
          onSubmit={(draft) =>
            apply(createMetricWidgetJson(draft, newRow), buildMetricProperties(draft, previous))
          }
        />
      );
    }
  }
}
