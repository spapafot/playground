import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { JsonEditor } from '../../../../components/JsonEditor';
import { LambdaFunctionField } from '../../../../components/LambdaFunctionField';
import type { GraphTimeRange } from '../../time-range/graph-time-range';
import { EditorModal } from '../editors/EditorModal';
import { chartHeight } from '../widgets/grid-size';
import {
  isFunctionEndpoint,
  parseParams,
  readCustomWidget,
  buildCustomProperties,
  validateCustomDraft,
  type CustomWidgetDraft,
  type CustomWidgetSettings,
  type CustomWidgetUpdateOn,
} from './custom-widget';
import { CustomWidgetBody } from './CustomWidgetBody';
import { CustomWidgetDocumentation } from './CustomWidgetDocumentation';

const PARAMS_EDITOR_HEIGHT = 120;
const JSON_INDENT = 2;
const PREVIEW_COLUMNS = 12;
const PREVIEW_ROWS = 6;
const UPDATE_ON_ITEMS: { key: keyof CustomWidgetUpdateOn; label: string; description: string }[] = [
  { key: 'refresh', label: 'Refresh', description: 'When the dashboard refreshes.' },
  { key: 'resize', label: 'Resize', description: 'When the widget is resized.' },
  {
    key: 'timeRange',
    label: 'Time range',
    description: "When the dashboard's time range changes.",
  },
];

interface CustomWidgetEditorProps {
  isNew: boolean;
  initial: CustomWidgetDraft;
  range: GraphTimeRange;
  onSubmit: (draft: CustomWidgetDraft) => void;
  onDismiss: () => void;
}

/** Add or edit a custom widget (built from the console's documented steps, without a capture). */
export function CustomWidgetEditor({
  isNew,
  initial,
  range,
  onSubmit,
  onDismiss,
}: CustomWidgetEditorProps) {
  const [draft, setDraft] = useState(initial);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [preview, setPreview] = useState<CustomWidgetSettings | null>(null);
  const errors = validateCustomDraft(draft);
  const shown = isSubmitted ? errors : {};
  const change = (changes: Partial<CustomWidgetDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  return (
    <EditorModal
      header={isNew ? 'Add custom widget' : 'Edit custom widget'}
      submitText={isNew ? 'Create widget' : 'Update widget'}
      onDismiss={onDismiss}
      onSubmit={() => {
        setIsSubmitted(true);
        if (Object.keys(errors).length === 0) onSubmit(draft);
      }}
    >
      <SpaceBetween size="l">
        <LambdaFunctionField
          value={draft.endpoint}
          onChange={(endpoint) => change({ endpoint })}
          description="The function the widget calls. Choose one of your functions or enter its ARN."
          placeholder="Enter function ARN"
          errorText={shown.endpoint}
        />
        {isFunctionEndpoint(draft.endpoint.trim()) ? (
          <CustomWidgetDocumentation
            endpoint={draft.endpoint.trim()}
            range={range}
            onParams={(params) => change({ paramsText: JSON.stringify(params, null, JSON_INDENT) })}
          />
        ) : null}
        <FormField
          label="Parameters"
          description="A JSON object the function gets with each call, next to the widget's context."
          errorText={shown.paramsText}
        >
          <JsonEditor
            value={draft.paramsText}
            onChange={(paramsText) => change({ paramsText })}
            ariaLabel="Parameters"
            height={PARAMS_EDITOR_HEIGHT}
          />
        </FormField>
        <FormField label="Widget title - optional">
          <Input
            value={draft.title}
            placeholder="Custom widget"
            onChange={({ detail }) => change({ title: detail.value })}
          />
        </FormField>
        <FormField label="Update on" description="When the widget calls its function again.">
          <SpaceBetween direction="horizontal" size="l">
            {UPDATE_ON_ITEMS.map((item) => (
              <Checkbox
                key={item.key}
                checked={draft.updateOn[item.key]}
                description={item.description}
                onChange={({ detail }) =>
                  change({ updateOn: { ...draft.updateOn, [item.key]: detail.checked } })
                }
              >
                {item.label}
              </Checkbox>
            ))}
          </SpaceBetween>
        </FormField>
        <FormField label="Preview" stretch>
          <SpaceBetween size="s">
            <Button
              onClick={() => {
                setIsSubmitted(true);
                if (Object.keys(errors).length > 0 || parseParams(draft.paramsText) === null)
                  return;
                setPreview(readCustomWidget(buildCustomProperties(draft)));
              }}
            >
              Preview widget
            </Button>
            {preview && (
              <CustomWidgetBody
                settings={preview}
                range={range}
                widgetId="widget-preview"
                columns={PREVIEW_COLUMNS}
                rows={PREVIEW_ROWS}
                height={chartHeight(PREVIEW_ROWS)}
              />
            )}
          </SpaceBetween>
        </FormField>
      </SpaceBetween>
    </EditorModal>
  );
}
