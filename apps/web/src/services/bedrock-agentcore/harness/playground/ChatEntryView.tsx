import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import '../harness-chat.css';
import { JsonBlock } from '../../../../components/JsonBlock';
import { indentJson } from '../../../../utils/json';
import type { HarnessAnswerPart, HarnessHookEvent } from '../harness-types';
import { HOOK_EVENT_LABELS } from '../hook-values';
import type { ChatEntry } from './use-harness-chat';

type HookResult = Extract<HarnessAnswerPart, { type: 'HOOK' }>;

/** "Hook guard (Before an invocation): denied - No secrets here" */
function hookResultText({ name, event, decision, reason }: HookResult): string {
  const point = HOOK_EVENT_LABELS[event as HarnessHookEvent] ?? event;
  const text = `Hook ${name} (${point}): ${decision === 'deny' ? 'denied' : 'allowed'}`;
  return reason ? `${text} - ${reason}` : text;
}

function AnswerPart({ part }: { part: HarnessAnswerPart }) {
  if (part.type === 'TEXT') return <div className="agentcore-chat-text">{part.text}</div>;
  if (part.type === 'HOOK') {
    return (
      <StatusIndicator type={part.decision === 'deny' ? 'stopped' : 'success'}>
        {hookResultText(part)}
      </StatusIndicator>
    );
  }
  return (
    <SpaceBetween size="xxs">
      <span>
        The harness asks for the tool <b>{part.name}</b>.
      </span>
      <JsonBlock label={`Input of ${part.name}`} text={indentJson(part.input)} />
    </SpaceBetween>
  );
}

/** Built without a capture. A message to the harness, or its answer. */
export function ChatEntryView({ entry, harnessName }: { entry: ChatEntry; harnessName: string }) {
  if (entry.from === 'user') {
    return (
      <SpaceBetween size="xxs">
        <Box variant="awsui-key-label">{entry.title}</Box>
        <div className="agentcore-chat-text">{entry.text}</div>
      </SpaceBetween>
    );
  }
  const { parts, inputTokens, outputTokens } = entry.answer;
  return (
    <SpaceBetween size="xxs">
      <Box variant="awsui-key-label">{harnessName}</Box>
      {parts.map((part, index) => (
        <AnswerPart key={index} part={part} />
      ))}
      <Box variant="small" color="text-body-secondary">
        {inputTokens ?? 0} input tokens, {outputTokens ?? 0} output tokens
      </Box>
    </SpaceBetween>
  );
}

function partText(part: HarnessAnswerPart): string {
  if (part.type === 'TEXT') return part.text;
  return part.type === 'HOOK' ? hookResultText(part) : `Tool ${part.name}: ${part.input}`;
}

/** The whole chat as plain text. */
export function chatText(entries: readonly ChatEntry[], harnessName: string): string {
  return entries
    .map((entry) =>
      entry.from === 'user'
        ? `${entry.title}: ${entry.text}`
        : `${harnessName}: ${entry.answer.parts.map(partText).join('\n')}`,
    )
    .join('\n\n');
}
