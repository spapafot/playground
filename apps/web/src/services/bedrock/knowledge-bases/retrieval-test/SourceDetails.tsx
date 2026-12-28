import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Box from '@cloudscape-design/components/box';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { s3Paths } from '../../../s3/s3-paths';
import type { RetrievalSettings } from '../../bedrock-types';
import { knowledgeBasesPaths } from '../knowledge-bases-paths';
import type { AgenticStep, RetrievedChunk } from '../knowledge-bases-types';
import {
  type Exchange,
  formatFilter,
  formatScore,
  formatSearchType,
  s3ObjectOf,
  sourcesOf,
} from './exchange';

/** The S3 object as a link to its page, any other source as text. */
export function SourceLink({ source }: { source: string | null }) {
  const object = s3ObjectOf(source);
  if (!object) return <>{source ?? EMPTY_VALUE}</>;
  return (
    <RouterLink href={s3Paths.object(object.bucketName, { key: object.key })}>{source}</RouterLink>
  );
}

function metadataItems(metadata: RetrievedChunk['metadata']) {
  return Object.entries(metadata)
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([label, value]) => ({
      label,
      value: typeof value === 'string' ? value : JSON.stringify(value),
    }));
}

function SourceChunk({ number, chunk }: { number: number; chunk: RetrievedChunk }) {
  return (
    <ExpandableSection headerText={`Source chunk ${number}`}>
      <SpaceBetween size="s">
        <CopyToClipboard
          variant="inline"
          textToCopy={chunk.text}
          copyButtonAriaLabel={`Copy source chunk ${number}`}
          copySuccessText="Source chunk copied"
          copyErrorText="Failed to copy the source chunk"
        />
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Source', value: <SourceLink source={chunk.source} /> },
            // The sources of a generated response come without a score
            ...(chunk.score === null ? [] : [{ label: 'Score', value: formatScore(chunk.score) }]),
            ...(chunk.knowledgeBaseId
              ? [
                  {
                    label: 'Knowledge Base ID',
                    value: (
                      <RouterLink href={knowledgeBasesPaths.knowledgeBase(chunk.knowledgeBaseId)}>
                        {chunk.knowledgeBaseId}
                      </RouterLink>
                    ),
                  },
                ]
              : []),
            ...metadataItems(chunk.metadata),
          ]}
        />
      </SpaceBetween>
    </ExpandableSection>
  );
}

/** Built without a capture. What the agent did before it answered. */
function AgentSteps({ steps }: { steps: readonly AgenticStep[] }) {
  return (
    <ExpandableSection headerText="Agent steps">
      <SpaceBetween size="s">
        {steps.map(({ step, status, message, queries }, index) => (
          <div key={index}>
            <StatusIndicator type={status === 'FAILED' ? 'error' : 'success'}>
              {step}
            </StatusIndicator>
            <Box color="text-body-secondary">{message}</Box>
            {queries.length > 0 && <Box>{`Query: ${queries.join(', ')}`}</Box>}
          </div>
        ))}
      </SpaceBetween>
    </ExpandableSection>
  );
}

function searchItems(settings: RetrievalSettings, isManaged: boolean) {
  return [
    ...(isManaged ? [] : [{ label: 'Search type', value: formatSearchType(settings) }]),
    {
      label: 'Maximum number of source chunks',
      value: settings.numberOfResults ?? 'Default',
    },
    { label: 'Filter', value: formatFilter(settings) },
  ];
}

interface SourceDetailsProps {
  exchange: Exchange;
  /** A managed Knowledge Base has no choice of the search type. */
  isManaged: boolean;
}

/** What "Show source details" opens: the settings of the query, then every source chunk. */
export function SourceDetails({ exchange, isManaged }: SourceDetailsProps) {
  const { settings, added = [], answer } = exchange;
  return (
    <SpaceBetween size="xs">
      <ExpandableSection headerText="Query configurations">
        <KeyValuePairs
          columns={2}
          items={[
            ...(answer.kind === 'response' ? [{ label: 'Model', value: answer.modelName }] : []),
            ...searchItems(settings, isManaged),
          ]}
        />
      </ExpandableSection>
      {added.map(({ id, name, settings: addedSettings }) => (
        <ExpandableSection key={id} headerText={`Query configurations: ${name}`}>
          <KeyValuePairs columns={2} items={searchItems(addedSettings, true)} />
        </ExpandableSection>
      ))}
      {answer.steps && <AgentSteps steps={answer.steps} />}
      {sourcesOf(exchange).map((chunk, index) => (
        <SourceChunk key={index} number={index + 1} chunk={chunk} />
      ))}
    </SpaceBetween>
  );
}
