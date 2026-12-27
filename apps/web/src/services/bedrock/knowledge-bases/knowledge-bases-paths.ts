import { bedrockPaths, pathSegment } from '../bedrock-paths';

const LIST_PATH = bedrockPaths.knowledgeBases;
const KNOWLEDGE_BASE_PATTERN = `${LIST_PATH}/:knowledgeBaseId`;
const DATA_SOURCE_PATTERN = `${KNOWLEDGE_BASE_PATTERN}/data-sources/:dataSourceId`;

function dataSourcePath(knowledgeBaseId: string, dataSourceId: string): string {
  return `${LIST_PATH}/${pathSegment(knowledgeBaseId)}/data-sources/${pathSegment(dataSourceId)}`;
}

/** The knowledge-bases area's pages; the create path copies the console's hash route. */
export const knowledgeBasesPaths = {
  list: LIST_PATH,
  createManaged: `${LIST_PATH}/create-knowledge-base-managed`,
  createVector: `${LIST_PATH}/create-knowledge-base-vector-store`,
  knowledgeBasePattern: KNOWLEDGE_BASE_PATTERN,
  editPattern: `${KNOWLEDGE_BASE_PATTERN}/edit`,
  testPattern: `${KNOWLEDGE_BASE_PATTERN}/test`,
  addDataSourcePattern: `${KNOWLEDGE_BASE_PATTERN}/data-sources/create`,
  dataSourcePattern: DATA_SOURCE_PATTERN,
  editDataSourcePattern: `${DATA_SOURCE_PATTERN}/edit`,
  addDocumentsPattern: `${DATA_SOURCE_PATTERN}/documents/create`,
  addS3DocumentsPattern: `${DATA_SOURCE_PATTERN}/documents/create-from-s3`,
  knowledgeBase: (knowledgeBaseId: string) => `${LIST_PATH}/${pathSegment(knowledgeBaseId)}`,
  edit: (knowledgeBaseId: string) => `${LIST_PATH}/${pathSegment(knowledgeBaseId)}/edit`,
  test: (knowledgeBaseId: string) => `${LIST_PATH}/${pathSegment(knowledgeBaseId)}/test`,
  addDataSource: (knowledgeBaseId: string) =>
    `${LIST_PATH}/${pathSegment(knowledgeBaseId)}/data-sources/create`,
  dataSource: dataSourcePath,
  editDataSource: (knowledgeBaseId: string, dataSourceId: string) =>
    `${dataSourcePath(knowledgeBaseId, dataSourceId)}/edit`,
  addDocuments: (knowledgeBaseId: string, dataSourceId: string) =>
    `${dataSourcePath(knowledgeBaseId, dataSourceId)}/documents/create`,
  addS3Documents: (knowledgeBaseId: string, dataSourceId: string) =>
    `${dataSourcePath(knowledgeBaseId, dataSourceId)}/documents/create-from-s3`,
} as const;
