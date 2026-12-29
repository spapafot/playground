import Box from '@cloudscape-design/components/box';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';

import type { RetrievalSettings } from '../../bedrock-types';
import type { KnowledgeBase } from '../knowledge-bases-types';
import { type Exchange, formatFilter, formatSearchType, sourcesOf } from './exchange';
import type { DetailsTab } from './ExchangeView';
import { SourceChunks } from './SourceChunks';
import { TraceDetails } from './TraceDetails';

function searchItems(settings: RetrievalSettings, isManaged: boolean) {
  return [
    // A managed Knowledge Base has no choice of the search type
    ...(isManaged ? [] : [{ label: 'Search type', value: formatSearchType(settings) }]),
    {
      label: 'Maximum number of source chunks',
      value: settings.numberOfResults ?? 'Default',
    },
    { label: 'Filter', value: formatFilter(settings) },
  ];
}

/** Playground's own: the settings can change while the answers stay in the chat. */
function QueryConfigurations({ exchange, isManaged }: { exchange: Exchange; isManaged: boolean }) {
  const { settings, added = [], answer } = exchange;
  return (
    <SpaceBetween size="s">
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
    </SpaceBetween>
  );
}

interface SourceDetailsProps {
  knowledgeBase: Pick<KnowledgeBase, 'name' | 'type'>;
  exchange: Exchange;
  tab: DetailsTab;
  onTabChange: (tab: DetailsTab) => void;
}

/** The Details pane for one answer: its source chunks and, for agentic retrieval, its trace. */
export function SourceDetails({ knowledgeBase, exchange, tab, onTabChange }: SourceDetailsProps) {
  const { steps } = exchange.answer;
  const chunks = sourcesOf(exchange);
  const configurations = (
    <QueryConfigurations exchange={exchange} isManaged={knowledgeBase.type === 'MANAGED'} />
  );

  if (!steps) {
    return (
      <SpaceBetween size="s">
        <Box variant="h3">
          Source chunks{' '}
          <Box variant="span" color="text-body-secondary" fontWeight="normal">
            ({chunks.length})
          </Box>
        </Box>
        <SourceChunks chunks={chunks} />
        {configurations}
      </SpaceBetween>
    );
  }
  const names = [knowledgeBase.name, ...(exchange.added ?? []).map(({ name }) => name)];
  return (
    <Tabs
      ariaLabel="Details"
      activeTabId={tab}
      onChange={({ detail }) => onTabChange(detail.activeTabId as DetailsTab)}
      tabs={[
        { id: 'chunks', label: 'Source chunks', content: <SourceChunks chunks={chunks} /> },
        {
          id: 'trace',
          label: 'Trace details',
          content: (
            <SpaceBetween size="s">
              <TraceDetails steps={steps} knowledgeBaseNames={names} />
              {configurations}
            </SpaceBetween>
          ),
        },
      ]}
    />
  );
}
