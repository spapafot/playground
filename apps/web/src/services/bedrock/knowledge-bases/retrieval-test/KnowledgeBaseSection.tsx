import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

import { InfoLink } from '../../../../components/InfoLink';
import type { RetrievalErrors } from '../../components/retrieval-draft';
import { MetadataFilterFields, SearchTypeFields } from '../../components/RetrievalFields';
import { formatEmbeddingModel } from '../knowledge-bases-format';
import type { KnowledgeBase } from '../knowledge-bases-types';
import type { TestConfigurations } from './test-configurations';
import type { Sections } from './use-sections';

interface KnowledgeBaseSectionProps {
  knowledgeBase: KnowledgeBase;
  sections: Sections;
  value: TestConfigurations;
  errors: RetrievalErrors;
  onChange: (changes: Partial<TestConfigurations>) => void;
}

/** S3 Vectors has no text search, so there is nothing to choose. */
function SemanticSearchOnly() {
  return (
    <SpaceBetween size="s">
      <Toggle
        checked={false}
        disabled
        description="Default search chooses the best option between hybrid search and semantic search for your vector store for better accuracy."
        onChange={() => undefined}
      >
        Override default search
      </Toggle>
      <Alert type="info" header="Only semantic search is available for this vector store">
        Hybrid search is not supported for S3 vector buckets. Semantic search will use vector
        embeddings to find relevant results.
      </Alert>
    </SpaceBetween>
  );
}

/** How the Knowledge Base is searched: source chunks, search type and metadata filters. */
export function KnowledgeBaseSection({
  knowledgeBase,
  sections,
  value,
  errors,
  onChange,
}: KnowledgeBaseSectionProps) {
  const { retrieval, usesManualFilters } = value;
  const isManaged = knowledgeBase.type === 'MANAGED';
  const isS3VectorStore = knowledgeBase.vectorStore?.type === 'S3_VECTORS';

  function changeRetrieval(changes: Partial<TestConfigurations['retrieval']>): void {
    onChange({ retrieval: { ...retrieval, ...changes } });
  }

  return (
    <ExpandableSection
      variant="container"
      headingTagOverride="h4"
      headerText={knowledgeBase.name}
      headerDescription={
        knowledgeBase.embeddingModelArn
          ? 'Bedrock embeddings model'
          : formatEmbeddingModel(knowledgeBase)
      }
      expanded={sections.isOpen('knowledge-base')}
      onChange={({ detail }) => sections.setOpen('knowledge-base', detail.expanded)}
    >
      <SpaceBetween size="m">
        <ExpandableSection
          headerText="Source chunks"
          headerDescription="When you query a Knowledge Base, up to five results will be retrieved in the response by default. Each result corresponds to a source chunk. You can edit the maximum number of retrieved results to return from the vector store."
          expanded={sections.isOpen('source-chunks')}
          onChange={({ detail }) => sections.setOpen('source-chunks', detail.expanded)}
        >
          <FormField
            constraintText="Enter a number between 1 and 100"
            errorText={errors.numberOfResults}
          >
            <Input
              type="number"
              ariaLabel="Maximum number of source chunks"
              value={retrieval.numberOfResults}
              onChange={({ detail }) => changeRetrieval({ numberOfResults: detail.value })}
            />
          </FormField>
        </ExpandableSection>
        {!isManaged && (
          <ExpandableSection
            headerText="Search Type"
            headerDescription="The search type defines how data sources in the Knowledge Base are queried on the vector store."
            expanded={sections.isOpen('search-type')}
            onChange={({ detail }) => sections.setOpen('search-type', detail.expanded)}
          >
            {isS3VectorStore ? (
              <SemanticSearchOnly />
            ) : (
              <SearchTypeFields value={retrieval} onChange={changeRetrieval} />
            )}
          </ExpandableSection>
        )}
        <ExpandableSection
          headerText="Metadata filters"
          headerSecondaryContent={<InfoLink topic="Metadata filters" />}
          expanded={sections.isOpen('metadata-filters')}
          onChange={({ detail }) => sections.setOpen('metadata-filters', detail.expanded)}
        >
          <SpaceBetween size="s">
            <Checkbox
              checked={usesManualFilters}
              description="Specify attribute name (e.g., department, date) and value to pre-filter documents before semantic search, improving retrieval accuracy and performance."
              onChange={({ detail }) => onChange({ usesManualFilters: detail.checked })}
            >
              Manual filters
            </Checkbox>
            {usesManualFilters && (
              <MetadataFilterFields
                value={retrieval}
                errors={errors}
                isManaged={isManaged}
                onChange={changeRetrieval}
              />
            )}
          </SpaceBetween>
        </ExpandableSection>
      </SpaceBetween>
    </ExpandableSection>
  );
}
