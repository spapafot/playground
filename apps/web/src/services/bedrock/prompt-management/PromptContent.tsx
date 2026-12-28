import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { JsonBlock } from '../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../config';
import { useModelName } from '../components/use-model-name';
import {
  cachingLabel,
  OTHER_CONTENT_TEXT,
  roleLabel,
  toolChoiceLabel,
  toolsText,
} from './prompt-format';
import type { Prompt } from './prompt-types';

function listOrEmpty(values: readonly string[]): string {
  return values.join(', ') || EMPTY_VALUE;
}

/** The messages and the configurations of a draft or a version, for reading. */
export function PromptContent({ prompt }: { prompt: Prompt }) {
  const modelName = useModelName();
  const { template, additionalModelRequestFields } = prompt;
  const { tools, toolChoice } = prompt.toolConfiguration;
  if (!template) {
    return <Box color="text-status-inactive">The draft has no message yet.</Box>;
  }
  return (
    <SpaceBetween size="l">
      {template.hasOtherContent && <Alert type="info">{OTHER_CONTENT_TEXT}</Alert>}
      {template.system !== '' && (
        <div>
          <Box variant="awsui-key-label">System instructions</Box>
          <JsonBlock text={template.system} label="System instructions" />
        </div>
      )}
      {template.messages.map(({ role, text }, index) => (
        <div key={index}>
          <Box variant="awsui-key-label">{roleLabel(role)} message</Box>
          <JsonBlock text={text} label={`${roleLabel(role)} message ${index + 1}`} />
        </div>
      ))}
      <KeyValuePairs
        columns={3}
        items={[
          {
            label: 'Generative AI resource',
            value: prompt.agentArn ?? (prompt.modelId ? modelName(prompt.modelId) : EMPTY_VALUE),
          },
          { label: 'Temperature', value: prompt.temperature ?? EMPTY_VALUE },
          { label: 'Top P', value: prompt.topP ?? EMPTY_VALUE },
          { label: 'Maximum length', value: prompt.maxTokens ?? EMPTY_VALUE },
          { label: 'Stop sequences', value: listOrEmpty(prompt.stopSequences) },
          { label: 'Variables', value: listOrEmpty(template.variables) },
          { label: 'Tools', value: listOrEmpty(tools.map((tool) => tool.name)) },
          {
            label: 'Tool choice',
            value: tools.length > 0 ? toolChoiceLabel(toolChoice) : EMPTY_VALUE,
          },
          { label: 'Prompt caching', value: cachingLabel(prompt.caching) },
        ]}
      />
      {tools.length > 0 && (
        <div>
          <Box variant="awsui-key-label">Tool definitions</Box>
          <JsonBlock text={toolsText(tools)} label="Tool definitions" />
        </div>
      )}
      {additionalModelRequestFields && (
        <div>
          <Box variant="awsui-key-label">Additional model request fields</Box>
          <JsonBlock
            text={JSON.stringify(additionalModelRequestFields, null, 2)}
            label="Additional model request fields"
          />
        </div>
      )}
    </SpaceBetween>
  );
}
