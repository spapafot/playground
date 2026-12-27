import type { KnowledgeBaseConfig } from '@aws-sdk/client-bedrock';

export interface KnowledgeBaseSourceDto {
  knowledgeBaseId: string;
  /** Null when the job evaluates the retrieval only. */
  responseModelIdentifier: string | null;
  numberOfResults: number | null;
  /** HYBRID or SEMANTIC; null when Bedrock chooses. */
  searchType: string | null;
  /** The metadata filter as Bedrock stores it. */
  filter: Record<string, unknown> | null;
}

/** The knowledge base of a RAG evaluation; null when the job brings its own responses. */
export function toKnowledgeBaseSourceDto(
  config: KnowledgeBaseConfig | undefined,
): KnowledgeBaseSourceDto | null {
  const generation = config?.retrieveAndGenerateConfig?.knowledgeBaseConfiguration;
  const retrieval = config?.retrieveConfig;
  const knowledgeBaseId = generation?.knowledgeBaseId ?? retrieval?.knowledgeBaseId;
  if (!knowledgeBaseId) return null;
  const search = (
    generation?.retrievalConfiguration ?? retrieval?.knowledgeBaseRetrievalConfiguration
  )?.vectorSearchConfiguration;
  return {
    knowledgeBaseId,
    responseModelIdentifier: generation?.modelArn ?? null,
    numberOfResults: search?.numberOfResults ?? null,
    searchType: search?.overrideSearchType ?? null,
    filter: search?.filter ? { ...search.filter } : null,
  };
}
