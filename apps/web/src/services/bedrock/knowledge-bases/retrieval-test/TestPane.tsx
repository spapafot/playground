import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import PromptInput from '@cloudscape-design/components/prompt-input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Toggle from '@cloudscape-design/components/toggle';
import { type ReactNode, useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { Pane, PaneLayout } from '../../../../components/PaneLayout';
import { usePanes } from '../../../../components/use-panes';
import '../../catalog/playground/playground.css';
import { ClearChatIcon } from '../../catalog/playground/playground-icons';
import type { KnowledgeBase } from '../knowledge-bases-types';
import { conversationText } from './exchange';
import { type DetailsTab, ExchangeView } from './ExchangeView';
import { SourceDetails } from './SourceDetails';
import type { KnowledgeBaseChat } from './use-knowledge-base-chat';

const MAX_QUESTION_LENGTH = 20_000;
const MAX_INPUT_ROWS = 8;
const INPUT_ROWS = 3;
/** Below this width the details take the place of the chat. */
const MIN_WIDTH_WITH_DETAILS_PX = 500;
const DETAILS_SHARE = 0.45;

interface TestPaneProps {
  /** The arrow that hides this pane. */
  start: ReactNode;
  chat: KnowledgeBaseChat;
  knowledgeBase: KnowledgeBase;
  /** Without a model there is nothing to ask. */
  isReady: boolean;
  question: string;
  onQuestionChange: (question: string) => void;
  /** Why the last question was not sent. */
  refusal?: string;
  onRun: () => void;
}

/** The right side of the test: the chat, and next to it the sources of one answer. */
export function TestPane({
  start,
  chat,
  knowledgeBase,
  isReady,
  question,
  onQuestionChange,
  refusal,
  onRun,
}: TestPaneProps) {
  const [showsDetails, setShowsDetails] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detailsTab, setDetailsTab] = useState<DetailsTab>('chunks');
  const panes = usePanes(MIN_WIDTH_WITH_DETAILS_PX, 'panel-only');
  const { exchanges, isRunning, error } = chat;
  const selected = exchanges.find(({ id }) => id === selectedId);
  const isTooLong = question.length > MAX_QUESTION_LENGTH;
  const canRun = isReady && !isRunning && question.trim() !== '' && !isTooLong;

  function run(): void {
    if (canRun) onRun();
  }

  function openDetails(exchangeId: number, tab: DetailsTab): void {
    setSelectedId(exchangeId);
    setDetailsTab(tab);
    setShowsDetails(true);
  }

  const preview = (
    <Pane
      title="Preview"
      isPlain
      entryCount={exchanges.length}
      actions={
        <>
          <Button
            variant="icon"
            iconSvg={<ClearChatIcon />}
            ariaLabel="Clear"
            disabled={exchanges.length === 0 && !isRunning && !error}
            onClick={chat.clear}
          />
          <CopyToClipboard
            variant="icon"
            textToCopy={conversationText(exchanges)}
            copyButtonAriaLabel="Copy output"
            copySuccessText="Output copied"
            copyErrorText="Failed to copy the output"
            disabled={exchanges.length === 0}
          />
        </>
      }
      footer={
        <PromptInput
          value={question}
          disabled={!isReady}
          invalid={isTooLong}
          minRows={INPUT_ROWS}
          maxRows={MAX_INPUT_ROWS}
          placeholder="Write a prompt (Shift + ENTER to start a new line, and ENTER to generate a response)"
          ariaLabel="Write a prompt"
          onChange={({ detail }) => onQuestionChange(detail.value)}
          onAction={run}
          customPrimaryAction={
            <DoubleClickGuard>
              <Button
                iconName="caret-right-filled"
                disabled={!canRun && !isRunning}
                loading={isRunning}
                onClick={run}
              >
                Run
              </Button>
            </DoubleClickGuard>
          }
        />
      }
    >
      <SpaceBetween size="l">
        {exchanges.length === 0 && !isRunning && !error && (
          <SpaceBetween size="l">
            <Box textAlign="center" color="text-body-secondary">
              <i>Test your KB by running a query to generate responses.</i>
            </Box>
            <Alert type="info">
              The emulator orders the passages by the words that they share with your question, and
              also returns passages that share none (score 0). It runs no language model: a response
              is a fixed notice with these passages, and the prompts, the temperature and top P
              change nothing. It does not store the attributes of .metadata.json files, so a filter
              on them finds nothing.
            </Alert>
          </SpaceBetween>
        )}
        {exchanges.map((exchange) => (
          <ExchangeView
            key={exchange.id}
            exchange={exchange}
            isSelected={showsDetails && selectedId === exchange.id}
            onOpenDetails={(tab) => openDetails(exchange.id, tab)}
          />
        ))}
        {isRunning && <StatusIndicator type="loading">Running the query</StatusIndicator>}
        {error && (
          <Alert type="error" header="Failed to query the Knowledge Base">
            {error.message}
          </Alert>
        )}
        {refusal && <Alert type="error">{refusal}</Alert>}
        {isTooLong && <Alert type="error">The question can have up to 20,000 characters.</Alert>}
      </SpaceBetween>
    </Pane>
  );

  const details = (
    <Pane
      title="Details"
      isPlain
      isDivided
      actions={
        <Button
          variant="icon"
          iconName="close"
          ariaLabel="Close details"
          onClick={() => setShowsDetails(false)}
        />
      }
    >
      {selected ? (
        <SourceDetails
          key={selected.id}
          knowledgeBase={knowledgeBase}
          exchange={selected}
          tab={detailsTab}
          onTabChange={setDetailsTab}
        />
      ) : (
        <Box color="text-body-secondary">
          Select a response from the preview window to see the source details.
        </Box>
      )}
    </Pane>
  );

  return (
    <Pane
      title="Test"
      isDivided
      isFlush
      start={start}
      actions={
        <Toggle checked={showsDetails} onChange={({ detail }) => setShowsDetails(detail.checked)}>
          Details
        </Toggle>
      }
    >
      <PaneLayout
        panelPosition="side-end"
        display={showsDetails ? panes.display : 'main-only'}
        width={panes.width}
        onWidthChange={panes.onWidthChange}
        panelShare={DETAILS_SHARE}
        resizeLabel="Resize the details"
        panel={details}
        main={preview}
      />
    </Pane>
  );
}
