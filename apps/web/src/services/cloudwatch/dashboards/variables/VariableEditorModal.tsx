import Autosuggest from '@cloudscape-design/components/autosuggest';
import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useMemo, useState } from 'react';

import { EditorModal } from '../editors/EditorModal';
import { isObject } from '../json-values';
import {
  countAffectedWidgets,
  dimensionNamesInWidgets,
  FIRST_VALUE,
  resolveVariableValue,
  type DashboardVariable,
  type VariableInputType,
  type VariableType,
} from './dashboard-variables';
import { useVariableMetrics, variableOptions, type VariableState } from './use-dashboard-variables';
import {
  draftAsVariable,
  draftFromVariable,
  emptyVariableDraft,
  validateVariableDraft,
  variableJson,
  type VariableDraft,
  type VariableSource,
} from './variable-draft';
import { VariableControl } from './VariableControl';
import { parseVariableSearch, searchDimensionNames } from './variable-search';

const VALUES_ROWS = 5;
const TYPE_ITEMS: { value: VariableType; label: string; description: string }[] = [
  {
    value: 'property',
    label: 'Property variable',
    description:
      'Changes every instance of a property in the widgets: a dimension such as FunctionName, or a widget property such as region.',
  },
  {
    value: 'pattern',
    label: 'Pattern variable',
    description: 'Changes the text a regular expression matches anywhere in the widgets.',
  },
];
const INPUT_TYPE_ITEMS: { value: VariableInputType; label: string }[] = [
  { value: 'input', label: 'Text input' },
  { value: 'select', label: 'Select menu (dropdown)' },
  { value: 'radio', label: 'Radio button' },
];
const SOURCE_ITEMS: { value: VariableSource; label: string }[] = [
  { value: 'values', label: 'Create a list of custom values' },
  { value: 'search', label: 'Use the results of a metric search' },
];

function isOneOf<T extends string>(items: readonly { value: T }[], value: string): value is T {
  return items.some((item) => item.value === value);
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

interface VariableEditorModalProps {
  /** Null creates a variable. */
  variable: DashboardVariable | null;
  rawVariables: readonly unknown[];
  otherIds: readonly string[];
  rawWidgets: readonly unknown[];
  onSubmit: (rawVariables: unknown[]) => void;
  onDismiss: () => void;
}

/** Create a variable / Edit variable (built from the console's steps, without a capture). */
export function VariableEditorModal({
  variable,
  rawVariables,
  otherIds,
  rawWidgets,
  onSubmit,
  onDismiss,
}: VariableEditorModalProps) {
  const [draft, setDraft] = useState<VariableDraft>(() =>
    variable ? draftFromVariable(variable) : emptyVariableDraft(),
  );
  const [isSubmitted, setIsSubmitted] = useState(false);
  const metrics = useVariableMetrics(draft.source === 'search' && draft.inputType !== 'input');
  const errors = validateVariableDraft(draft, otherIds);
  const shown = isSubmitted ? errors : {};
  const change = (changes: Partial<VariableDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  const preview = useMemo(() => draftAsVariable(draft, otherIds), [draft, otherIds]);
  const previewOptions = variableOptions(preview, metrics.data ?? []);
  const [previewValue, setPreviewValue] = useState<string | null>(null);
  const previewState: VariableState = {
    variable: preview,
    options: previewOptions,
    isLoading: draft.source === 'search' && metrics.isPending,
    value: resolveVariableValue(preview, previewOptions, previewValue),
  };
  const affected = countAffectedWidgets(rawWidgets, preview);
  const search = parseVariableSearch(draft.search);
  const searchDimensions = search ? searchDimensionNames(search, metrics.data ?? []) : [];
  const propertySuggestions = ['region', ...dimensionNamesInWidgets(rawWidgets)].map((name) => ({
    value: name,
  }));

  function submit(): void {
    setIsSubmitted(true);
    if (Object.keys(errors).length > 0) return;
    const index = variable?.index ?? rawVariables.length;
    const previousRaw = variable ? rawVariables[variable.index] : undefined;
    const json = variableJson(draft, otherIds, isObject(previousRaw) ? previousRaw : {});
    const next = [...rawVariables];
    next[index] = json;
    onSubmit(next);
  }

  const affectedText = `Changes ${plural(affected, 'widget')}.`;

  return (
    <EditorModal
      header={variable ? 'Edit variable' : 'Create a variable'}
      submitText={variable ? 'Update variable' : 'Add variable'}
      onDismiss={onDismiss}
      onSubmit={submit}
    >
      <SpaceBetween size="l">
        <FormField label="Variable type">
          <RadioGroup
            value={draft.type}
            items={TYPE_ITEMS}
            onChange={({ detail }) => {
              if (isOneOf(TYPE_ITEMS, detail.value)) change({ type: detail.value });
            }}
          />
        </FormField>
        {draft.type === 'property' ? (
          <FormField
            label="Property that the variable changes"
            constraintText={draft.property.trim() === '' ? undefined : affectedText}
            errorText={shown.property}
          >
            <Autosuggest
              value={draft.property}
              options={propertySuggestions}
              placeholder="FunctionName"
              enteredTextLabel={(text) => `Use: "${text}"`}
              empty="No dimensions in the widgets"
              onChange={({ detail }) => change({ property: detail.value })}
            />
          </FormField>
        ) : (
          <FormField
            label="What pattern do you want your variable to change?"
            description="A regular expression that matches the text to change in the widgets."
            constraintText={draft.pattern === '' ? undefined : affectedText}
            errorText={shown.pattern}
          >
            <Input
              value={draft.pattern}
              onChange={({ detail }) => change({ pattern: detail.value })}
            />
          </FormField>
        )}
        <FormField label="Input type">
          <RadioGroup
            value={draft.inputType}
            items={INPUT_TYPE_ITEMS}
            onChange={({ detail }) => {
              if (isOneOf(INPUT_TYPE_ITEMS, detail.value)) change({ inputType: detail.value });
            }}
          />
        </FormField>
        {draft.inputType !== 'input' && (
          <FormField label="Define how inputs are populated">
            <RadioGroup
              value={draft.source}
              items={SOURCE_ITEMS}
              onChange={({ detail }) => {
                if (isOneOf(SOURCE_ITEMS, detail.value)) change({ source: detail.value });
              }}
            />
          </FormField>
        )}
        {draft.inputType !== 'input' && draft.source === 'values' && (
          <FormField
            label="Create your custom values"
            description="One value on each line. After a value, you can enter a comma and the label to show for it."
            errorText={shown.valuesText}
          >
            <Textarea
              value={draft.valuesText}
              rows={VALUES_ROWS}
              placeholder={'us-east-1, N. Virginia\nus-west-2, Oregon'}
              onChange={({ detail }) => change({ valuesText: detail.value })}
            />
          </FormField>
        )}
        {draft.inputType !== 'input' && draft.source === 'search' && (
          <SpaceBetween size="l">
            <FormField
              label="Metric search"
              description='A namespace with dimension names, then the metric: {AWS/Lambda,FunctionName} MetricName="Duration".'
              errorText={shown.search}
            >
              <Input
                value={draft.search}
                onChange={({ detail }) => change({ search: detail.value })}
              />
            </FormField>
            <FormField
              label="Dimension that holds the values"
              constraintText={
                draft.populateFrom === '' || metrics.isPending
                  ? undefined
                  : `${plural(previewOptions.length, 'value')} found.`
              }
              errorText={shown.populateFrom}
            >
              <Select
                selectedOption={
                  draft.populateFrom === ''
                    ? null
                    : { value: draft.populateFrom, label: draft.populateFrom }
                }
                options={searchDimensions.map((name) => ({ value: name, label: name }))}
                placeholder="Choose a dimension"
                empty="Enter a search with dimension names first"
                onChange={({ detail }) =>
                  change({ populateFrom: detail.selectedOption.value ?? '' })
                }
              />
            </FormField>
          </SpaceBetween>
        )}
        <ExpandableSection headerText="Secondary settings">
          <SpaceBetween size="m">
            <FormField
              label="Custom variable name"
              description="The name in the page address. Without one, Playground uses the property name."
              errorText={shown.id}
            >
              <Input value={draft.id} onChange={({ detail }) => change({ id: detail.value })} />
            </FormField>
            <FormField label="Input label" errorText={shown.label}>
              <Input
                value={draft.label}
                onChange={({ detail }) => change({ label: detail.value })}
              />
            </FormField>
            <FormField
              label="Default value"
              description={
                draft.source === 'search' && draft.inputType !== 'input'
                  ? `The value when the dashboard opens. ${FIRST_VALUE} picks the first value found.`
                  : 'The value when the dashboard opens.'
              }
              errorText={shown.defaultValue}
            >
              <Input
                value={draft.defaultValue}
                onChange={({ detail }) => change({ defaultValue: detail.value })}
              />
            </FormField>
            <Checkbox
              checked={draft.visible}
              onChange={({ detail }) => change({ visible: detail.checked })}
            >
              Show the input on the dashboard
            </Checkbox>
          </SpaceBetween>
        </ExpandableSection>
        <FormField label="Preview" description={preview.label}>
          <VariableControl state={previewState} onChange={setPreviewValue} />
        </FormField>
      </SpaceBetween>
    </EditorModal>
  );
}
