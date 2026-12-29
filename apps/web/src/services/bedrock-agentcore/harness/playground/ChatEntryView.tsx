import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Icon, { type IconProps } from '@cloudscape-design/components/icon';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { ReactNode } from 'react';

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

/** "09:30:15 GMT+1" */
const timeFormatter = new Intl.DateTimeFormat('en-US', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  timeZoneName: 'short',
});

function EntryRow({
  from,
  author,
  iconName,
  at,
  children,
}: {
  from: ChatEntry['from'];
  author: string;
  iconName: IconProps.Name;
  at: Date;
  children: ReactNode;
}) {
  return (
    <div className="agentcore-chat-entry">
      <div className={`agentcore-chat-avatar agentcore-chat-avatar--${from}`}>
        <Icon name={iconName} ariaLabel={author} />
      </div>
      <div className={`agentcore-chat-entry__content agentcore-chat-entry__content--${from}`}>
        {children}
      </div>
      <time className="agentcore-chat-entry__time" dateTime={at.toISOString()}>
        {timeFormatter.format(at)}
      </time>
    </div>
  );
}

/** A message to the harness, or its answer. */
export function ChatEntryView({ entry, harnessName }: { entry: ChatEntry; harnessName: string }) {
  const { from, at } = entry;
  if (from === 'user') {
    return (
      <EntryRow from={from} author={entry.title} iconName="user-profile" at={at}>
        <div className="agentcore-chat-text">{entry.text}</div>
      </EntryRow>
    );
  }
  const { parts } = entry.answer;
  return (
    <EntryRow from={from} author={harnessName} iconName="gen-ai" at={at}>
      <SpaceBetween size="xs">
        {parts.map((part, index) => (
          <AnswerPart key={index} part={part} />
        ))}
        <CopyToClipboard
          variant="icon"
          textToCopy={parts.map(partText).join('\n')}
          copyButtonAriaLabel="Copy answer"
          copySuccessText="Answer copied"
          copyErrorText="Failed to copy the answer"
        />
      </SpaceBetween>
    </EntryRow>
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
