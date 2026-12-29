import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CopyableValue } from '../../../components/CopyableValue';
import { JsonBlock } from '../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../config';
import { cachingLabel, OTHER_CONTENT_TEXT, roleLabel } from './prompt-format';
import { toolConfigurationText } from './prompt-tools';
import type { Prompt, PromptTemplate } from './prompt-types';
import { PromptText } from './PromptText';

function configurationItems(prompt: Prompt): KeyValuePairsProps.Item[] {
  const { additionalModelRequestFields: fields, toolConfiguration } = prompt;
  const resource = prompt.modelId ?? prompt.agentArn;
  return [
    {
      label: 'Generative AI resource',
      value: resource ? (
        <CopyableValue label="Generative AI resource" value={resource} />
      ) : (
        EMPTY_VALUE
      ),
    },
    { label: 'Temperature', value: prompt.temperature ?? EMPTY_VALUE },
    { label: 'Top P', value: prompt.topP ?? EMPTY_VALUE },
    { label: 'Maximum output tokens', value: prompt.maxTokens ?? EMPTY_VALUE },
    { label: 'Stop sequences', value: prompt.stopSequences.join(', ') || EMPTY_VALUE },
    {
      label: 'Additional model request fields',
      value: fields ? (
        <JsonBlock text={JSON.stringify(fields, null, 2)} label="Additional model request fields" />
      ) : (
        'Not configured'
      ),
    },
    ...(toolConfiguration.tools.length > 0
      ? [
          {
            label: 'Tools',
            value: <JsonBlock text={toolConfigurationText(toolConfiguration)} label="Tools" />,
          },
        ]
      : []),
    { label: 'Caching', value: cachingLabel(prompt.caching) },
  ];
}

function PromptMessages({ template }: { template: PromptTemplate }) {
  return (
    <SpaceBetween size="m">
      {template.hasOtherContent && <Alert type="info">{OTHER_CONTENT_TEXT}</Alert>}
      {template.system !== '' && (
        <div>
          <Box variant="awsui-key-label">System instructions</Box>
          <PromptText text={template.system} label="System instructions" />
        </div>
      )}
      {template.messages.map(({ role, text }, index) => (
        <div key={index}>
          <Box variant="awsui-key-label">{roleLabel(role)} message</Box>
          <PromptText text={text} label={`${roleLabel(role)} message ${index + 1}`} />
        </div>
      ))}
    </SpaceBetween>
  );
}

/** The messages and the configurations of a draft or a version, side by side, for reading. */
export function PromptContent({ prompt }: { prompt: Prompt }) {
  const { template } = prompt;
  if (!template) {
    return <Box color="text-status-inactive">The draft has no message yet.</Box>;
  }
  return (
    <ColumnLayout columns={2} variant="text-grid">
      <SpaceBetween size="m">
        <Box variant="h3">Prompt</Box>
        <PromptMessages template={template} />
      </SpaceBetween>
      <SpaceBetween size="m">
        <Box variant="h3">Configurations</Box>
        <KeyValuePairs columns={1} items={configurationItems(prompt)} />
      </SpaceBetween>
    </ColumnLayout>
  );
}
