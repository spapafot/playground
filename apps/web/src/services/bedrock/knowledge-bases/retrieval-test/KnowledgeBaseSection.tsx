import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

import { InfoLink } from '../../../../components/InfoLink';
import type { RetrievalErrors } from '../../components/retrieval-draft';
import { MetadataFilterFields, SearchTypeFields } from '../../components/RetrievalFields';
import type { SearchDraft } from './test-configurations';
import { knowledgeBaseSection, type Sections } from './use-sections';

interface KnowledgeBaseSectionProps {
  id: string;
  name: string;
  /** What makes the embeddings. */
  description: string;
  isManaged: boolean;
  isS3VectorStore: boolean;
  isAgentic: boolean;
  maxSourceChunks: number;
  sections: Sections;
  value: SearchDraft;
  errors?: RetrievalErrors;
  onChange: (changes: Partial<SearchDraft>) => void;
  /** Only for a Knowledge Base that was added to the one of the page. */
  onRemove?: () => void;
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
  id,
  name,
  description,
  isManaged,
  isS3VectorStore,
  isAgentic,
  maxSourceChunks,
  sections,
  value,
  errors = {},
  onChange,
  onRemove,
}: KnowledgeBaseSectionProps) {
  const { retrieval, usesManualFilters } = value;

  function sectionProps(section: Parameters<typeof knowledgeBaseSection>[1]) {
    const key = knowledgeBaseSection(id, section);
    return {
      expanded: sections.isOpen(key),
      onChange: ({ detail }: { detail: { expanded: boolean } }) =>
        sections.setOpen(key, detail.expanded),
    };
  }

  function changeRetrieval(changes: Partial<SearchDraft['retrieval']>): void {
    onChange({ retrieval: { ...retrieval, ...changes } });
  }

  return (
    <ExpandableSection
      variant="container"
      headingTagOverride="h4"
      headerText={name}
      headerDescription={description}
      headerActions={
        onRemove && <Button iconName="remove" ariaLabel={`Remove ${name}`} onClick={onRemove} />
      }
      {...sectionProps('knowledge-base')}
    >
      <SpaceBetween size="m">
        <ExpandableSection
          headerText="Source chunks"
          headerDescription="When you query a Knowledge Base, up to five results will be retrieved in the response by default. Each result corresponds to a source chunk. You can edit the maximum number of retrieved results to return from the vector store."
          {...sectionProps('source-chunks')}
        >
          <FormField
            constraintText={`Enter a number between 1 and ${maxSourceChunks}`}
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
            {...sectionProps('search-type')}
          >
            {isS3VectorStore ? (
              <SemanticSearchOnly />
            ) : (
              <SearchTypeFields value={retrieval} onChange={changeRetrieval} />
            )}
          </ExpandableSection>
        )}
        <ExpandableSection
          headerText={
            isAgentic ? (
              <>
                Metadata filters - <i>optional</i>
              </>
            ) : (
              'Metadata filters'
            )
          }
          headerSecondaryContent={<InfoLink topic="Metadata filters" />}
          {...sectionProps('metadata-filters')}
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
