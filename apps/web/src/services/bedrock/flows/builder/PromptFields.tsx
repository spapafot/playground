import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { hasTextOutput } from '../../catalog/catalog-format';
import { ModelSelectorModal } from '../../components/ModelSelectorModal';
import { useModelName } from '../../components/use-model-name';
import type { DraftNode } from './flow-draft';
import { ManagedPromptFields } from './ManagedPromptFields';
import type { NodeFieldsProps } from './node-fields';
import {
  type InferenceParameters,
  inlinePromptOf,
  promptArnOf,
  withInferenceParameter,
  withInlinePrompt,
  withManagedPrompt,
  withPromptText,
  withVariablesOfText,
} from './prompt-node';

const PROMPT_ROWS = 5;

const PARAMETER_FIELDS: { parameter: keyof InferenceParameters; label: string }[] = [
  { parameter: 'temperature', label: 'Temperature' },
  { parameter: 'topP', label: 'Top P' },
  { parameter: 'maxTokens', label: 'Maximum length' },
];

interface ParameterFieldProps {
  label: string;
  value: number | undefined;
  errorText?: string;
  onChange: (value: number | undefined) => void;
}

function ParameterField({ label, value, errorText, onChange }: ParameterFieldProps) {
  // The text stays as it is typed: "0." is on its way to "0.5"
  const [text, setText] = useState(value === undefined ? '' : String(value));
  return (
    <FormField label={label} errorText={errorText}>
      <Input
        type="number"
        inputMode="decimal"
        step="any"
        value={text}
        placeholder="Model default"
        onChange={({ detail }) => {
          setText(detail.value);
          onChange(detail.value.trim() ? Number(detail.value) : undefined);
        }}
      />
    </FormField>
  );
}

function InlinePromptFields({ node, errorOf, onChange }: NodeFieldsProps) {
  const modelName = useModelName();
  const [isSelecting, setIsSelecting] = useState(false);
  const { templateType, templateConfiguration, modelId, inferenceConfiguration } =
    inlinePromptOf(node);

  return (
    <SpaceBetween size="l">
      <FormField
        label="Model"
        description={modelId || undefined}
        errorText={errorOf(node.key, 'modelId')}
        secondaryControl={
          <Button
            formAction="none"
            ariaLabel={`${modelId ? 'Change model' : 'Select model'} of ${node.name}`}
            onClick={() => setIsSelecting(true)}
          >
            {modelId ? 'Change model' : 'Select model'}
          </Button>
        }
      >
        <Box>{modelId ? modelName(modelId) : 'No model selected'}</Box>
      </FormField>
      {templateType === 'TEXT' ? (
        <FormField
          stretch
          label="Message"
          description="Use double curly braces for a variable, as in {{variable}}. Each variable is an input of the node."
          errorText={errorOf(node.key, 'text')}
        >
          <Textarea
            value={templateConfiguration.text?.text ?? ''}
            rows={PROMPT_ROWS}
            onChange={({ detail }) => onChange((current) => withPromptText(current, detail.value))}
            onBlur={() => onChange(withVariablesOfText)}
          />
        </FormField>
      ) : (
        <Alert type="info">
          This is a chat prompt. Playground edits its messages only in the JSON view.
        </Alert>
      )}
      <ColumnLayout columns={3}>
        {PARAMETER_FIELDS.map(({ parameter, label }) => (
          <ParameterField
            key={parameter}
            label={label}
            value={inferenceConfiguration?.text?.[parameter]}
            errorText={errorOf(node.key, parameter)}
            onChange={(value) =>
              onChange((current) => withInferenceParameter(current, parameter, value))
            }
          />
        ))}
      </ColumnLayout>
      {isSelecting && (
        <ModelSelectorModal
          visible
          filterModel={hasTextOutput}
          onDismiss={() => setIsSelecting(false)}
          onApply={({ invocationId }) => {
            onChange((current) => withInlinePrompt(current, { modelId: invocationId }));
            setIsSelecting(false);
          }}
        />
      )}
    </SpaceBetween>
  );
}

/** The prompt of a Prompt node: its own, or one from Prompt Management. */
export function PromptFields({ node, errorOf, onChange }: NodeFieldsProps) {
  // What the node had before the switch, so that switching back brings it back
  const [other, setOther] = useState<Pick<DraftNode, 'configuration' | 'inputs'> | null>(null);
  const isManaged = promptArnOf(node) !== null;

  function switchSource(): void {
    setOther({ configuration: node.configuration, inputs: node.inputs });
    onChange((current) => {
      if (other) return { ...current, ...other };
      return isManaged
        ? { ...withInlinePrompt(current, {}), inputs: [] }
        : withManagedPrompt(current, '', []);
    });
  }

  return (
    <SpaceBetween size="l">
      <FormField label="Prompt">
        <RadioGroup
          value={isManaged ? 'managed' : 'inline'}
          items={[
            { value: 'inline', label: 'Define in node' },
            { value: 'managed', label: 'Use a prompt from Prompt Management' },
          ]}
          onChange={switchSource}
        />
      </FormField>
      {isManaged ? (
        <ManagedPromptFields node={node} errorOf={errorOf} onChange={onChange} />
      ) : (
        <InlinePromptFields node={node} errorOf={errorOf} onChange={onChange} />
      )}
    </SpaceBetween>
  );
}
