import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Popover from '@cloudscape-design/components/popover';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { ChatCard } from '../../components/ChatCard';
import type { GeneratedResponse, RetrievedChunk } from '../knowledge-bases-types';
import { answerText, citeResponse, type Exchange } from './exchange';
import { SourceLink } from './SourceLink';
import './test-chat.css';

/** The two parts of the Details pane. Only agentic retrieval has a trace. */
export type DetailsTab = 'chunks' | 'trace';

/** A longer passage is cut in the chat. The Details pane has all of it. */
const MAX_PREVIEW_LENGTH = 200;

function Footnote({ number, source }: { number: number; source: RetrievedChunk | undefined }) {
  if (!source) return null;
  return (
    <sup>
      <Popover
        triggerType="text"
        dismissAriaLabel="Close"
        header={`Source ${number}`}
        content={
          <SpaceBetween size="xs">
            <div className="bedrock-chat-text">{source.text}</div>
            <SourceLink source={source.source} />
          </SpaceBetween>
        }
      >
        [{number}]
      </Popover>
    </sup>
  );
}

function CitedResponse({ response }: { response: GeneratedResponse }) {
  const { parts, sources } = citeResponse(response);
  return (
    <div className="bedrock-chat-text">
      {parts.map(({ text, footnotes }, index) => (
        <span key={index}>
          {text}
          {footnotes.map((number) => (
            <Footnote key={number} number={number} source={sources[number - 1]} />
          ))}
        </span>
      ))}
    </div>
  );
}

function shorten(text: string): string {
  return text.length > MAX_PREVIEW_LENGTH ? `${text.slice(0, MAX_PREVIEW_LENGTH)}...` : text;
}

interface RetrievedChunksProps {
  chunks: readonly RetrievedChunk[];
  /** Agentic retrieval links its passages, the standard one has footnotes. */
  isAgentic: boolean;
  onOpenChunks: () => void;
}

function RetrievedChunks({ chunks, isAgentic, onOpenChunks }: RetrievedChunksProps) {
  if (chunks.length === 0) {
    return (
      <Box color="text-body-secondary">
        No source chunks found. Sync the data sources or add documents first, or change the
        configurations.
      </Box>
    );
  }
  return (
    <SpaceBetween size="xs">
      {isAgentic && (
        <Box color="text-body-secondary">
          <Button variant="inline-link" onClick={onOpenChunks}>
            {chunks.length === 1 ? '1 chunk' : `${chunks.length} chunks`}
          </Button>
          {chunks.length === 1 ? ' was retrieved.' : ' were retrieved.'}
        </Box>
      )}
      <ol className="bedrock-chat-chunks">
        {chunks.map((chunk, index) => (
          <li key={index}>
            {isAgentic ? (
              <>
                <div className="bedrock-chat-text kb-chat-chunk">{chunk.text}</div>
                <Button
                  variant="inline-link"
                  ariaLabel={`Source chunk ${index + 1}`}
                  onClick={onOpenChunks}
                >
                  [Source chunk]
                </Button>
              </>
            ) : (
              <span className="bedrock-chat-text">
                {shorten(chunk.text)}
                <Footnote number={index + 1} source={chunk} />
              </span>
            )}
          </li>
        ))}
      </ol>
    </SpaceBetween>
  );
}

interface ExchangeViewProps {
  exchange: Exchange;
  /** Whether the Details pane shows this answer. */
  isSelected: boolean;
  onOpenDetails: (tab: DetailsTab) => void;
}

/** A question and its answer. */
export function ExchangeView({ exchange, isSelected, onOpenDetails }: ExchangeViewProps) {
  const { question, answer } = exchange;
  const isAgentic = answer.steps !== undefined;
  const openChunks = () => onOpenDetails('chunks');
  return (
    <SpaceBetween size="m">
      <ChatCard kind="question">
        <div className="bedrock-chat-text">{question}</div>
      </ChatCard>
      <ChatCard kind="answer" isSelected={isSelected}>
        {answer.kind === 'response' ? (
          <CitedResponse response={answer.response} />
        ) : (
          <RetrievedChunks chunks={answer.chunks} isAgentic={isAgentic} onOpenChunks={openChunks} />
        )}
        <div className="kb-chat-actions">
          <CopyToClipboard
            variant="icon"
            textToCopy={answerText(exchange)}
            copyButtonAriaLabel="Copy answer"
            copySuccessText="Answer copied"
            copyErrorText="Failed to copy the answer"
          />
          <div className="kb-chat-actions__links">
            {answer.kind === 'response' && isAgentic && (
              <Button variant="inline-link" onClick={openChunks}>
                View source chunks
              </Button>
            )}
            <Button
              variant="inline-link"
              onClick={() => onOpenDetails(isAgentic ? 'trace' : 'chunks')}
            >
              {isAgentic ? 'Trace details' : 'Details'}
            </Button>
          </div>
        </div>
      </ChatCard>
    </SpaceBetween>
  );
}
