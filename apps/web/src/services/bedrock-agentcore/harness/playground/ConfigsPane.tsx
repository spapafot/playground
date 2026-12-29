import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Popover from '@cloudscape-design/components/popover';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import '../harness-chat.css';
import { Pane } from '../../../../components/PaneLayout';
import { formatModel } from '../harness-format';
import type { Harness } from '../harness-types';
import { HarnessModelField } from '../HarnessModelField';
import { SkillsEditor } from '../SkillsEditor';
import type { ChatConfigErrors, ChatConfigs, ParameterValues } from './chat-configs';
import { ChatTools } from './ChatTools';

export type ConfigSection = 'model' | 'tools' | 'skills' | 'parameters' | 'limits';

interface ConfigsPaneProps {
  harness: Harness;
  value: ChatConfigs;
  errors: ChatConfigErrors;
  openSections: readonly ConfigSection[];
  onSectionChange: (section: ConfigSection, isOpen: boolean) => void;
  onChange: (changes: Partial<ChatConfigs>) => void;
  onClose: () => void;
}

interface InferenceParameterProps {
  label: string;
  help: string;
  range: string;
  value: string;
  errorText?: string;
  disabled: boolean;
  onChange: (value: string) => void;
}

function InferenceParameter({
  label,
  help,
  range,
  value,
  errorText,
  disabled,
  onChange,
}: InferenceParameterProps) {
  return (
    <div className="agentcore-chat-parameter">
      <div>
        <Popover triggerType="text" size="small" dismissButton={false} content={help}>
          {label}
        </Popover>
        <Box fontSize="body-s" color="text-body-secondary">
          {range}
        </Box>
      </div>
      <FormField errorText={errorText}>
        <Input
          type="number"
          step="any"
          ariaLabel={label}
          value={value}
          disabled={disabled}
          onChange={({ detail }) => onChange(detail.value)}
        />
      </FormField>
    </div>
  );
}

function AdditionalParameters({
  parameters,
  errors,
  disabled,
  onChange,
}: {
  parameters: ParameterValues[];
  errors: ChatConfigErrors['parameters'];
  disabled: boolean;
  onChange: (parameters: ParameterValues[]) => void;
}) {
  function update(index: number, changes: Partial<ParameterValues>): void {
    onChange(
      parameters.map((parameter, other) =>
        other === index ? { ...parameter, ...changes } : parameter,
      ),
    );
  }

  return (
    <AttributeEditor
      items={parameters}
      addButtonText="Add parameter"
      disableAddButton={disabled}
      removeButtonText="Remove"
      removeButtonAriaLabel={({ key }) => `Remove parameter ${key}`.trim()}
      definition={[
        {
          label: 'Name',
          control: ({ key }, index) => (
            <Input
              value={key}
              placeholder="top_k"
              onChange={({ detail }) => update(index, { key: detail.value })}
            />
          ),
          errorText: (_item, index) => errors?.[index]?.key,
        },
        {
          label: 'Value',
          control: ({ value }, index) => (
            <Input
              value={value}
              placeholder="5"
              onChange={({ detail }) => update(index, { value: detail.value })}
            />
          ),
        },
      ]}
      onAddButtonClick={() => onChange([...parameters, { key: '', value: '' }])}
      onRemoveButtonClick={({ detail }) =>
        onChange(parameters.filter((_parameter, index) => index !== detail.itemIndex))
      }
    />
  );
}

/** The console's "Configs": the settings of this chat. They change nothing in the harness. */
export function ConfigsPane({
  harness,
  value,
  errors,
  openSections,
  onSectionChange,
  onChange,
  onClose,
}: ConfigsPaneProps) {
  // The parameters belong to a model of Amazon Bedrock
  const hasNoModel = value.modelId === '';

  function sectionProps(section: ConfigSection) {
    return {
      expanded: openSections.includes(section),
      onChange: ({ detail }: { detail: { expanded: boolean } }) =>
        onSectionChange(section, detail.expanded),
    };
  }

  return (
    <Pane
      title="Configs"
      isPlain
      isDivided
      actions={
        <Button variant="icon" iconName="close" ariaLabel="Close configs" onClick={onClose} />
      }
    >
      <SpaceBetween size="s">
        <ExpandableSection headerText="Model & system prompt" {...sectionProps('model')}>
          <SpaceBetween size="m">
            <HarnessModelField
              modelId={value.modelId}
              otherModel={harness.model ? formatModel(harness.model) : ''}
              onChange={(modelId) => onChange({ modelId })}
              stretch
            />
            <FormField label="System prompt" stretch>
              <Textarea
                value={value.systemPrompt}
                rows={3}
                onChange={({ detail }) => onChange({ systemPrompt: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        </ExpandableSection>
        <ExpandableSection headerText="Tools" {...sectionProps('tools')}>
          <ChatTools
            toolKeys={value.toolKeys}
            storedTools={harness.tools}
            onChange={(toolKeys) => onChange({ toolKeys })}
          />
        </ExpandableSection>
        <ExpandableSection headerText="Skills" {...sectionProps('skills')}>
          <SkillsEditor
            skills={value.skills}
            errors={errors.skills}
            role={{ mode: 'existing', roleArn: harness.roleArn }}
            onChange={(skills) => onChange({ skills })}
          />
        </ExpandableSection>
        <ExpandableSection headerText="Parameters" {...sectionProps('parameters')}>
          <SpaceBetween size="m">
            <div>
              <Box variant="awsui-key-label">Inference parameters</Box>
              <InferenceParameter
                label="Temperature"
                help="How much the model varies its answers. A low value makes them more alike."
                range="Available range: 0.0-2.0"
                value={value.temperature}
                errorText={errors.temperature}
                disabled={hasNoModel}
                onChange={(temperature) => onChange({ temperature })}
              />
              <InferenceParameter
                label="Top P"
                help="The part of the most likely words that the model chooses from."
                range="Available range: 0.0-1.0"
                value={value.topP}
                errorText={errors.topP}
                disabled={hasNoModel}
                onChange={(topP) => onChange({ topP })}
              />
              <InferenceParameter
                label="Max. tokens"
                help="How many tokens the model can write in one iteration."
                range="Min. input: 1"
                value={value.modelMaxTokens}
                errorText={errors.modelMaxTokens}
                disabled={hasNoModel}
                onChange={(modelMaxTokens) => onChange({ modelMaxTokens })}
              />
            </div>
            <SpaceBetween size="xs">
              <Box variant="awsui-key-label">Additional parameters</Box>
              <AdditionalParameters
                parameters={value.parameters}
                errors={errors.parameters}
                disabled={hasNoModel}
                onChange={(parameters) => onChange({ parameters })}
              />
            </SpaceBetween>
          </SpaceBetween>
        </ExpandableSection>
        <ExpandableSection headerText="Invocation limits" {...sectionProps('limits')}>
          <SpaceBetween size="m">
            <FormField
              label="Max iterations"
              description="Maximum number of iterations the Harness can perform"
              errorText={errors.maxIterations}
              stretch
            >
              <Input
                value={value.maxIterations}
                inputMode="numeric"
                onChange={({ detail }) => onChange({ maxIterations: detail.value })}
              />
            </FormField>
            <FormField
              label="Timeout duration"
              description="Maximum time allowed for the Harness to complete an invocation"
              constraintText="Maximum: 86400 seconds"
              errorText={errors.timeout}
              stretch
            >
              <Input
                value={value.timeout}
                inputMode="numeric"
                onChange={({ detail }) => onChange({ timeout: detail.value })}
              />
            </FormField>
            <FormField
              label="Max tokens"
              description="Maximum number of output tokens per invocation"
              errorText={errors.maxTokens}
              stretch
            >
              <Input
                value={value.maxTokens}
                placeholder="E.g. 16,384"
                inputMode="numeric"
                onChange={({ detail }) => onChange({ maxTokens: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        </ExpandableSection>
      </SpaceBetween>
    </Pane>
  );
}
