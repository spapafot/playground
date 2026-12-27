import {
  type DocumentContent,
  type DocumentIdentifier,
  DeleteKnowledgeBaseDocumentsCommand,
  IngestKnowledgeBaseDocumentsCommand,
  type KnowledgeBaseDocumentDetail,
  ListKnowledgeBaseDocumentsCommand,
} from '@aws-sdk/client-bedrock-agent';
import { HeadObjectCommand, S3ServiceException } from '@aws-sdk/client-s3';
import type { BedrockContext } from '../bedrock-context.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
/** Bedrock deletes up to 10 documents with one request. */
const DELETE_BATCH_SIZE = 10;
const LIST_PAGE_SIZE = 1000;
/** The emulator keeps a deleted document in the list with this status. */
const DELETED_STATUS = 'NOT_FOUND';

export interface DocumentDto {
  /** The identifier of a custom document, or the S3 URI of a file. */
  id: string;
  status: string;
  statusReason: string | null;
  updatedAt: string | null;
}

/** Without an ID it is a document of an Amazon S3 data source, which its URI identifies. */
export type NewDocument =
  | { source: 'TEXT'; id: string; text: string }
  | { source: 'FILE'; id: string; mimeType: string; contentBase64: string }
  | { source: 'S3'; id?: string; s3Uri: string };

export interface DocumentIds {
  dataSourceType: 'CUSTOM' | 'S3';
  ids: string[];
}

interface DataSourceKey {
  knowledgeBaseId: string;
  dataSourceId: string;
}

export function toDocumentDto(document: KnowledgeBaseDocumentDetail): DocumentDto {
  const { custom, s3 } = document.identifier ?? {};
  return {
    id: custom?.id ?? s3?.uri ?? '',
    status: document.status ?? '',
    statusReason: document.statusReason ?? null,
    updatedAt: document.updatedAt?.toISOString() ?? null,
  };
}

/** The documents of a data source with a vector store, by their identifiers. */
export async function listDocuments(
  context: BedrockContext,
  key: DataSourceKey,
): Promise<DocumentDto[]> {
  const documents: DocumentDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .agent()
      .send(
        new ListKnowledgeBaseDocumentsCommand({ ...key, nextToken, maxResults: LIST_PAGE_SIZE }),
      );
    documents.push(...(response.documentDetails ?? []).map(toDocumentDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return documents.filter(({ status }) => status !== DELETED_STATUS);
}

function toDocumentContent(document: NewDocument): DocumentContent {
  if (document.source === 'S3') {
    const s3Location = { uri: document.s3Uri };
    if (document.id === undefined) return { dataSourceType: 'S3', s3: { s3Location } };
    return {
      dataSourceType: 'CUSTOM',
      custom: {
        customDocumentIdentifier: { id: document.id },
        sourceType: 'S3_LOCATION',
        s3Location,
      },
    };
  }
  return {
    dataSourceType: 'CUSTOM',
    custom: {
      customDocumentIdentifier: { id: document.id },
      sourceType: 'IN_LINE',
      inlineContent:
        document.source === 'TEXT'
          ? { type: 'TEXT', textContent: { data: document.text } }
          : {
              type: 'BYTE',
              byteContent: {
                mimeType: document.mimeType,
                data: Buffer.from(document.contentBase64, 'base64'),
              },
            },
    },
  };
}

async function fileExists(context: BedrockContext, s3Uri: string): Promise<boolean> {
  const [bucket = '', ...keyParts] = s3Uri.slice('s3://'.length).split('/');
  try {
    await context.s3().send(new HeadObjectCommand({ Bucket: bucket, Key: keyParts.join('/') }));
    return true;
  } catch (error) {
    const isMissing =
      error instanceof S3ServiceException && error.$metadata.httpStatusCode === HTTP_NOT_FOUND;
    if (isMissing) return false;
    throw error;
  }
}

/** The emulator reports a file that does not exist as indexed, so it is refused here. */
async function assertFilesExist(context: BedrockContext, documents: NewDocument[]): Promise<void> {
  const uris = documents.flatMap((document) => (document.source === 'S3' ? [document.s3Uri] : []));
  const found = await Promise.all(uris.map((uri) => fileExists(context, uri)));
  const missing = uris.filter((_uri, index) => !found[index]);
  if (missing.length === 0) return;
  // The form finds the field of a URI by its quotes
  const names = missing.map((uri) => `"${uri}"`).join(', ');
  throw Object.assign(new Error(`There is no file at ${names}.`), {
    name: 'NoSuchDocumentFile',
    $metadata: { httpStatusCode: HTTP_BAD_REQUEST },
  });
}

/** Adds the documents and indexes them. One with an ID that is in use replaces that document. */
export async function addDocuments(
  context: BedrockContext,
  key: DataSourceKey,
  documents: NewDocument[],
): Promise<DocumentDto[]> {
  await assertFilesExist(context, documents);
  const response = await context.agent().send(
    new IngestKnowledgeBaseDocumentsCommand({
      ...key,
      documents: documents.map((document) => ({ content: toDocumentContent(document) })),
    }),
  );
  return (response.documentDetails ?? []).map(toDocumentDto);
}

/** Deletes the documents from the knowledge base. A file in Amazon S3 stays in its bucket. */
export async function deleteDocuments(
  context: BedrockContext,
  key: DataSourceKey,
  { dataSourceType, ids }: DocumentIds,
): Promise<void> {
  const documentIdentifiers = ids.map((id): DocumentIdentifier =>
    dataSourceType === 'CUSTOM'
      ? { dataSourceType, custom: { id } }
      : { dataSourceType, s3: { uri: id } },
  );
  for (let start = 0; start < documentIdentifiers.length; start += DELETE_BATCH_SIZE) {
    await context.agent().send(
      new DeleteKnowledgeBaseDocumentsCommand({
        ...key,
        documentIdentifiers: documentIdentifiers.slice(start, start + DELETE_BATCH_SIZE),
      }),
    );
  }
}
