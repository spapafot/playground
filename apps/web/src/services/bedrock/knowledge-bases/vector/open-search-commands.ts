import type { Health } from '../../../../api/types';
import { DEFAULT_REGION } from '../../../../config';
import { type OpenSearchStoreDraft, trimOpenSearchStore } from './open-search-store';

interface OpenSearchCommandInput {
  /** Where the emulator is and keeps its files; undefined until the API has answered. */
  health: Pick<Health, 'endpoint' | 'region' | 'caFile'> | undefined;
  /** As entered in the form, so its fields can be empty. */
  store: OpenSearchStoreDraft;
  dimension: number | null;
  roleArn: string;
}

interface CommandStep {
  title: string;
  command: string;
}

/** Stands in the commands for the name of the collection, which the form does not ask for. */
export const EXAMPLE_COLLECTION_NAME = 'my-collection';
const COLLECTION_ID_PLACEHOLDER = 'COLLECTION_ID';
const DEFAULT_DIMENSION = 1024;
/** Of OpenSearch Serverless, for the name of a policy: 32 characters in all. */
const POLICY_COLLECTION_LENGTH = 12;
const POLICY_ROLE_LENGTH = 16;
/** The emulator writes these next to its CA certificate. */
const CONFIG_FILE_NAME = 'config';
const CREDENTIALS_FILE_NAME = 'emulator_credentials';
const LAST_PATH_PART = /[^/\\]+$/;

/** A single-quoted shell word; a quote inside becomes '\''. */
function shellQuote(text: string): string {
  return `'${text.replaceAll("'", "'\\''")}'`;
}

function quotedJson(value: unknown): string {
  return shellQuote(JSON.stringify(value));
}

function environmentCommand(health: OpenSearchCommandInput['health']): string {
  const { endpoint, region = DEFAULT_REGION, caFile } = health ?? {};
  const fileNextToCa = (name: string) => shellQuote(caFile?.replace(LAST_PATH_PART, name) ?? '');
  return [
    ...(caFile
      ? [
          `export AWS_CONFIG_FILE=${fileNextToCa(CONFIG_FILE_NAME)}`,
          `export AWS_SHARED_CREDENTIALS_FILE=${fileNextToCa(CREDENTIALS_FILE_NAME)}`,
          `export AWS_CA_BUNDLE=${shellQuote(caFile)}`,
        ]
      : []),
    ...(endpoint ? [`export AWS_ENDPOINT_URL=${endpoint}`] : []),
    `export AWS_REGION=${region}`,
  ].join('\n');
}

function toPolicyNamePart(text: string): string {
  return text.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-');
}

/**
 * One name for each collection and role. A collection can have several data access policies, so a
 * second Knowledge Base with another role gets its own.
 */
function accessPolicyName(collectionId: string, roleArn: string): string {
  const roleName = LAST_PATH_PART.exec(roleArn)?.[0] ?? 'role';
  const collection = toPolicyNamePart(collectionId).slice(0, POLICY_COLLECTION_LENGTH);
  // The end of a role name is what tells the suggested names apart
  return `kb-${collection}-${toPolicyNamePart(roleName).slice(-POLICY_ROLE_LENGTH)}`;
}

function indexSchema(store: OpenSearchStoreDraft, dimension: number | null) {
  return {
    settings: { index: { knn: true } },
    mappings: {
      properties: {
        [store.vectorField || 'embeddings']: {
          type: 'knn_vector',
          dimension: dimension ?? DEFAULT_DIMENSION,
          method: { name: 'hnsw', engine: 'faiss', space_type: 'l2' },
        },
        [store.textField || 'text']: { type: 'text' },
        [store.metadataField || 'bedrock-metadata']: { type: 'text', index: false },
      },
    },
  };
}

/**
 * What a collection needs before Bedrock can write to it, as AWS CLI commands for the emulator.
 * What the form does not know yet stands in the commands as an example.
 */
export function openSearchCommands({
  health,
  store: draft,
  dimension,
  roleArn,
}: OpenSearchCommandInput): CommandStep[] {
  const store = trimOpenSearchStore(draft);
  const collectionId = store.collectionArn.split('/')[1] || COLLECTION_ID_PLACEHOLDER;
  const encryptionPolicy = {
    Rules: [{ ResourceType: 'collection', Resource: [`collection/${EXAMPLE_COLLECTION_NAME}`] }],
    AWSOwnedKey: true,
  };
  const accessPolicy = [
    {
      Rules: [
        {
          ResourceType: 'index',
          Resource: [`index/${EXAMPLE_COLLECTION_NAME}/*`],
          Permission: ['aoss:DescribeIndex', 'aoss:ReadDocument', 'aoss:WriteDocument'],
        },
      ],
      Principal: [roleArn],
    },
  ];
  return [
    { title: 'Point the AWS CLI at the emulator', command: environmentCommand(health) },
    {
      title: 'Create the encryption policy, then the collection',
      command: [
        `aws opensearchserverless create-security-policy --name ${EXAMPLE_COLLECTION_NAME} --type encryption --policy ${quotedJson(encryptionPolicy)}`,
        `aws opensearchserverless create-collection --name ${EXAMPLE_COLLECTION_NAME} --type VECTORSEARCH`,
      ].join('\n'),
    },
    {
      title: 'Create the vector index, after a few seconds, when the collection is active',
      command: `aws opensearchserverless create-index --id ${collectionId} --index-name ${shellQuote(store.indexName || 'my-index')} --index-schema ${quotedJson(indexSchema(store, dimension))}`,
    },
    {
      title: 'Create the data access policy for the service role',
      command: `aws opensearchserverless create-access-policy --name ${accessPolicyName(collectionId, roleArn)} --type data --policy ${quotedJson(accessPolicy)}`,
    },
  ];
}
