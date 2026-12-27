import type { BedrockContext } from '../bedrock-context.js';

const SERVICE = 'aoss';
const REGION = 'us-east-1';
const TARGET_PREFIX = 'OpenSearchServerless';
const POLL_INTERVAL_MS = 500;
const POLL_ATTEMPTS = 40;

/** The calls that these tests need, without the SDK client of a service that no route uses. */
async function callOpenSearchServerless<Output>(
  context: BedrockContext,
  operation: string,
  input: Record<string, unknown>,
): Promise<Output> {
  const { config } = context.agent();
  const endpoint = await config.endpoint?.();
  if (!endpoint) throw new Error('The emulator has no endpoint.');
  const signer = await config.signer();
  const request = await signer.sign(
    {
      method: 'POST',
      protocol: endpoint.protocol,
      hostname: endpoint.hostname,
      port: endpoint.port,
      path: '/',
      query: {},
      headers: {
        host: `${endpoint.hostname}:${endpoint.port ?? ''}`,
        'content-type': 'application/x-amz-json-1.0',
        'x-amz-target': `${TARGET_PREFIX}.${operation}`,
      },
      body: JSON.stringify(input),
    },
    { signingService: SERVICE, signingRegion: REGION },
  );
  const { response } = await config.requestHandler.handle(request);
  const body = config.utf8Encoder(await config.streamCollector(response.body));
  if (response.statusCode !== 200) throw new Error(`${operation} answered ${body}`);
  return JSON.parse(body) as Output;
}

interface LiveCollection {
  id: string;
  arn: string;
}

/** A vector search collection with its encryption policy. It takes a few seconds. */
export async function createLiveCollection(
  context: BedrockContext,
  name: string,
): Promise<LiveCollection> {
  await callOpenSearchServerless(context, 'CreateSecurityPolicy', {
    name,
    type: 'encryption',
    policy: JSON.stringify({
      Rules: [{ ResourceType: 'collection', Resource: [`collection/${name}`] }],
      AWSOwnedKey: true,
    }),
  });
  const { createCollectionDetail: collection } = await callOpenSearchServerless<{
    createCollectionDetail: LiveCollection;
  }>(context, 'CreateCollection', { name, type: 'VECTORSEARCH' });
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const { collectionDetails } = await callOpenSearchServerless<{
      collectionDetails: Array<{ status: string }>;
    }>(context, 'BatchGetCollection', { ids: [collection.id] });
    if (collectionDetails[0]?.status === 'ACTIVE') return collection;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`The collection ${name} did not become active.`);
}

export async function createLiveCollectionIndex(
  context: BedrockContext,
  collectionId: string,
  indexName: string,
  dimension: number,
): Promise<void> {
  await callOpenSearchServerless(context, 'CreateIndex', {
    id: collectionId,
    indexName,
    indexSchema: {
      settings: { index: { knn: true } },
      mappings: {
        properties: {
          embeddings: {
            type: 'knn_vector',
            dimension,
            method: { name: 'hnsw', engine: 'faiss', space_type: 'l2' },
          },
          text: { type: 'text' },
          'bedrock-metadata': { type: 'text', index: false },
        },
      },
    },
  });
}

/** Lets the role read and write the indexes of the collection. */
export async function allowLiveCollection(
  context: BedrockContext,
  name: string,
  roleArn: string,
): Promise<void> {
  await callOpenSearchServerless(context, 'CreateAccessPolicy', {
    name,
    type: 'data',
    policy: JSON.stringify([
      {
        Rules: [
          {
            ResourceType: 'index',
            Resource: [`index/${name}/*`],
            Permission: ['aoss:DescribeIndex', 'aoss:ReadDocument', 'aoss:WriteDocument'],
          },
        ],
        Principal: [roleArn],
      },
    ]),
  });
}

/** Deletes the collection of createLiveCollection with its policies. */
export async function deleteLiveCollection(
  context: BedrockContext,
  name: string,
  collectionId: string,
): Promise<void> {
  const steps: Array<[string, Record<string, unknown>]> = [
    ['DeleteAccessPolicy', { name, type: 'data' }],
    ['DeleteCollection', { id: collectionId }],
    ['DeleteSecurityPolicy', { name, type: 'encryption' }],
  ];
  // One that is missing, for example after a failed test, must not keep the others
  await Promise.allSettled(
    steps.map(([operation, input]) => callOpenSearchServerless(context, operation, input)),
  );
}
