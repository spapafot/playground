import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import FormField from '@cloudscape-design/components/form-field';
import PromptInput from '@cloudscape-design/components/prompt-input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import type { RetrievalSettings } from '../../bedrock-types';
import '../../catalog/playground/playground.css';
import { ClearChatIcon } from '../../catalog/playground/playground-icons';
import type { ModelSelection } from '../../components/model-selection';
import { useAskKnowledgeBase } from '../knowledge-bases-queries';
import { conversationText, type Exchange, lastSessionId } from './exchange';
import { ExchangeView } from './ExchangeView';

const MAX_QUESTION_LENGTH = 20_000;
const INPUT_LABEL = 'Enter your message here';

function questionError(question: string): string | undefined {
  if (!question.trim()) return 'Enter a question.';
  return question.length > MAX_QUESTION_LENGTH
    ? 'The question can have up to 20,000 characters.'
    : undefined;
}

interface ConversationProps {
  knowledgeBaseId: string;
  isManaged: boolean;
  /** Null to retrieve source chunks only. */
  model: ModelSelection | null;
  settings: RetrievalSettings;
  /** Why no question can be asked now, for example a wrong value in the configurations. */
  blockedReason?: string;
  question: string;
  onQuestionChange: (question: string) => void;
  onClear: () => void;
}

/**
 * The chat window. Give it another key to clear it: the answer to a question that is still
 * running then has no window to appear in.
 */
export function Conversation({
  knowledgeBaseId,
  isManaged,
  model,
  settings,
  blockedReason,
  question,
  onQuestionChange,
  onClear,
}: ConversationProps) {
  const [exchanges, setExchanges] = useState<readonly Exchange[]>([]);
  const [refusal, setRefusal] = useState<string>();
  const ask = useAskKnowledgeBase(knowledgeBaseId);

  function run(): void {
    if (ask.isPending) return;
    const reason = questionError(question) ?? blockedReason;
    setRefusal(reason);
    if (reason) return;
    ask.mutate(
      { query: question.trim(), settings, model, sessionId: lastSessionId(exchanges) },
      {
        onSuccess: (answer) => {
          setExchanges((current) => [
            ...current,
            { id: current.length, question: question.trim(), settings, answer },
          ]);
          onQuestionChange('');
        },
      },
    );
  }

  return (
    <SpaceBetween size="l">
      <SpaceBetween direction="horizontal" size="xs" alignItems="center">
        <Button
          variant="icon"
          iconSvg={<ClearChatIcon />}
          ariaLabel="Clear"
          disabled={exchanges.length === 0 && !ask.isPending && !ask.isError}
          onClick={onClear}
        />
        <CopyToClipboard
          variant="icon"
          textToCopy={conversationText(exchanges)}
          copyButtonAriaLabel="Copy output"
          copySuccessText="Output copied"
          copyErrorText="Failed to copy the output"
          disabled={exchanges.length === 0}
        />
      </SpaceBetween>
      {exchanges.length === 0 && !ask.isPending && (
        <Box color="text-body-secondary">
          {model
            ? 'Ask a question to get a response from your Knowledge Base.'
            : 'Ask a question to retrieve source chunks from your Knowledge Base.'}
        </Box>
      )}
      {exchanges.map((exchange) => (
        <ExchangeView key={exchange.id} exchange={exchange} isManaged={isManaged} />
      ))}
      {ask.isPending && <StatusIndicator type="loading">Running the query</StatusIndicator>}
      {ask.isError && (
        <Alert type="error" header="Failed to query the Knowledge Base">
          {ask.error.message}
        </Alert>
      )}
      <FormField stretch errorText={refusal}>
        <PromptInput
          value={question}
          placeholder={INPUT_LABEL}
          ariaLabel={INPUT_LABEL}
          onChange={({ detail }) => onQuestionChange(detail.value)}
          onAction={run}
          customPrimaryAction={
            <DoubleClickGuard>
              <Button
                variant="primary"
                iconName="caret-right-filled"
                loading={ask.isPending}
                onClick={run}
              >
                Run
              </Button>
            </DoubleClickGuard>
          }
        />
      </FormField>
    </SpaceBetween>
  );
}
