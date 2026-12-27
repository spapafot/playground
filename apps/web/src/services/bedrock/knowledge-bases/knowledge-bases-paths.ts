import { bedrockPaths, pathSegment } from '../bedrock-paths';

const LIST_PATH = bedrockPaths.knowledgeBases;
const KNOWLEDGE_BASE_PATTERN = `${LIST_PATH}/:knowledgeBaseId`;

/** The knowledge-bases area's pages; the create path copies the console's hash route. */
export const knowledgeBasesPaths = {
  list: LIST_PATH,
  createManaged: `${LIST_PATH}/create-knowledge-base-managed`,
  createVector: `${LIST_PATH}/create-knowledge-base-vector-store`,
  knowledgeBasePattern: KNOWLEDGE_BASE_PATTERN,
  editPattern: `${KNOWLEDGE_BASE_PATTERN}/edit`,
  testPattern: `${KNOWLEDGE_BASE_PATTERN}/test`,
  addDataSourcePattern: `${KNOWLEDGE_BASE_PATTERN}/data-sources/create`,
  dataSourcePattern: `${KNOWLEDGE_BASE_PATTERN}/data-sources/:dataSourceId`,
  knowledgeBase: (knowledgeBaseId: string) => `${LIST_PATH}/${pathSegment(knowledgeBaseId)}`,
  edit: (knowledgeBaseId: string) => `${LIST_PATH}/${pathSegment(knowledgeBaseId)}/edit`,
  test: (knowledgeBaseId: string) => `${LIST_PATH}/${pathSegment(knowledgeBaseId)}/test`,
  addDataSource: (knowledgeBaseId: string) =>
    `${LIST_PATH}/${pathSegment(knowledgeBaseId)}/data-sources/create`,
  dataSource: (knowledgeBaseId: string, dataSourceId: string) =>
    `${LIST_PATH}/${pathSegment(knowledgeBaseId)}/data-sources/${pathSegment(dataSourceId)}`,
} as const;
