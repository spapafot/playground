import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Popover from '@cloudscape-design/components/popover';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { GeneratedResponse, RetrievedChunk } from '../knowledge-bases-types';
import { citeResponse, type Exchange } from './exchange';
import { SourceDetails, SourceLink } from './SourceDetails';

function Footnote({ number, source }: { number: number; source: RetrievedChunk | undefined }) {
  if (!source) return null;
  return (
    <>
      {' '}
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
    </>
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

function RetrievedChunks({ chunks }: { chunks: readonly RetrievedChunk[] }) {
  if (chunks.length === 0) {
    return (
      <Box color="text-body-secondary">
        No source chunks found. Sync the data sources or add documents first, or change the
        configurations.
      </Box>
    );
  }
  return (
    <ol className="bedrock-chat-chunks">
      {chunks.map(({ text, source }, index) => (
        <li key={index}>
          <div className="bedrock-chat-text">{text}</div>
          <Box fontSize="body-s">
            <SourceLink source={source} />
          </Box>
        </li>
      ))}
    </ol>
  );
}

/** A question, its answer and the details of its sources. */
export function ExchangeView({ exchange, isManaged }: { exchange: Exchange; isManaged: boolean }) {
  const [showsDetails, setShowsDetails] = useState(false);
  const { question, answer } = exchange;
  return (
    <SpaceBetween size="s">
      <div>
        <Box variant="awsui-key-label">User</Box>
        <div className="bedrock-chat-text">{question}</div>
      </div>
      <div>
        <Box variant="awsui-key-label">
          {answer.kind === 'response' ? answer.modelName : 'Source chunks'}
        </Box>
        {answer.kind === 'response' ? (
          <CitedResponse response={answer.response} />
        ) : (
          <RetrievedChunks chunks={answer.chunks} />
        )}
      </div>
      <Button
        variant="inline-link"
        ariaExpanded={showsDetails}
        onClick={() => setShowsDetails((isShown) => !isShown)}
      >
        {showsDetails ? 'Hide source details' : 'Show source details'}
      </Button>
      {showsDetails && <SourceDetails exchange={exchange} isManaged={isManaged} />}
    </SpaceBetween>
  );
}
