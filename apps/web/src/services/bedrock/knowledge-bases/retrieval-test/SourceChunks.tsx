import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { RouterLink } from '../../../../components/RouterLink';
import { knowledgeBasesPaths } from '../knowledge-bases-paths';
import type { RetrievedChunk } from '../knowledge-bases-types';
import { formatScore } from './exchange';
import { SourceLink } from './SourceLink';

const METADATA_PAGE_SIZE = 5;

function ChunkMetadata({ metadata }: { metadata: RetrievedChunk['metadata'] }) {
  const [page, setPage] = useState(1);
  const rows = Object.entries(metadata).map(([key, value]) => ({
    key,
    value: typeof value === 'string' ? value : JSON.stringify(value),
  }));
  const pageCount = Math.ceil(rows.length / METADATA_PAGE_SIZE);
  return (
    <ExpandableSection headingTagOverride="h5" headerText="Metadata associated with this chunk">
      <Table
        variant="embedded"
        items={rows.slice((page - 1) * METADATA_PAGE_SIZE, page * METADATA_PAGE_SIZE)}
        trackBy="key"
        wrapLines
        columnDefinitions={[
          { id: 'key', header: 'Key', cell: ({ key }) => key, isRowHeader: true },
          { id: 'value', header: 'Value', cell: ({ value }) => value },
        ]}
        empty="No metadata"
        pagination={
          pageCount > 1 && (
            <Pagination
              currentPageIndex={page}
              pagesCount={pageCount}
              onChange={({ detail }) => setPage(detail.currentPageIndex)}
            />
          )
        }
      />
    </ExpandableSection>
  );
}

/** What Playground adds to the console's text and metadata of a chunk. */
function chunkItems({ score, knowledgeBaseId }: RetrievedChunk) {
  return [
    // The sources of a generated response and of agentic retrieval come without a score
    ...(score === null ? [] : [{ label: 'Score', value: formatScore(score) }]),
    ...(knowledgeBaseId
      ? [
          {
            label: 'Knowledge Base ID',
            value: (
              <RouterLink href={knowledgeBasesPaths.knowledgeBase(knowledgeBaseId)}>
                {knowledgeBaseId}
              </RouterLink>
            ),
          },
        ]
      : []),
  ];
}

interface SourceChunkProps {
  number: number;
  chunk: RetrievedChunk;
  isExpanded: boolean;
  onExpandedChange: (isExpanded: boolean) => void;
}

function SourceChunk({ number, chunk, isExpanded, onExpandedChange }: SourceChunkProps) {
  const items = chunkItems(chunk);
  return (
    <ExpandableSection
      variant="container"
      headingTagOverride="h4"
      headerText={`Source chunk ${number}`}
      expanded={isExpanded}
      onChange={({ detail }) => onExpandedChange(detail.expanded)}
    >
      <SpaceBetween size="s">
        <SourceLink source={chunk.source} />
        <div>
          <Box variant="awsui-key-label">Chunk text</Box>
          <div className="bedrock-chat-text">{chunk.text}</div>
        </div>
        <CopyToClipboard
          copyButtonText="Copy chunk"
          copyButtonAriaLabel={`Copy chunk ${number}`}
          textToCopy={chunk.text}
          copySuccessText="Chunk copied"
          copyErrorText="Failed to copy the chunk"
        />
        {items.length > 0 && <KeyValuePairs columns={2} items={items} />}
        <ChunkMetadata metadata={chunk.metadata} />
      </SpaceBetween>
    </ExpandableSection>
  );
}

/** The passages that an answer rests on. The first one is open. */
export function SourceChunks({ chunks }: { chunks: readonly RetrievedChunk[] }) {
  const [openNumbers, setOpenNumbers] = useState<readonly number[]>([1]);
  const isAllOpen = chunks.length > 0 && openNumbers.length === chunks.length;

  function setExpanded(number: number, isExpanded: boolean): void {
    setOpenNumbers((current) => {
      const others = current.filter((other) => other !== number);
      return isExpanded ? [...others, number] : others;
    });
  }

  if (chunks.length === 0) return <Box color="text-body-secondary">No source chunks</Box>;
  return (
    <SpaceBetween size="s">
      <Button
        variant="inline-link"
        iconName={isAllOpen ? 'shrink' : 'expand'}
        ariaLabel={`${isAllOpen ? 'Collapse all' : 'Expand all'} source chunks`}
        onClick={() => setOpenNumbers(isAllOpen ? [] : chunks.map((_chunk, index) => index + 1))}
      >
        {isAllOpen ? 'Collapse all' : 'Expand all'}
      </Button>
      <Box color="text-body-secondary">
        Each container below shows a chunk that comes from a data source and that relates to your
        query.
      </Box>
      {chunks.map((chunk, index) => (
        <SourceChunk
          key={index}
          number={index + 1}
          chunk={chunk}
          isExpanded={openNumbers.includes(index + 1)}
          onExpandedChange={(isExpanded) => setExpanded(index + 1, isExpanded)}
        />
      ))}
    </SpaceBetween>
  );
}
