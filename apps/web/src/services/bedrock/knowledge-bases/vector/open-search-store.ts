/** The index of an Amazon OpenSearch Serverless collection that already exists. */
export interface OpenSearchStoreDraft {
  collectionArn: string;
  indexName: string;
  vectorField: string;
  textField: string;
  metadataField: string;
}

export type OpenSearchStoreErrors = Partial<Record<keyof OpenSearchStoreDraft, string>>;

// Bedrock takes a hyphen at the end too, but only the name of a collection can have one
const COLLECTION_ARN_PATTERN =
  /^arn:aws(-[^:]+)?:aoss:[a-z0-9-]+:[0-9]{12}:collection\/[a-z0-9]{3,32}$/;

export const EMPTY_OPEN_SEARCH_STORE: OpenSearchStoreDraft = {
  collectionArn: '',
  indexName: '',
  vectorField: '',
  textField: '',
  metadataField: '',
};

export function trimOpenSearchStore(store: OpenSearchStoreDraft): OpenSearchStoreDraft {
  return {
    collectionArn: store.collectionArn.trim(),
    indexName: store.indexName.trim(),
    vectorField: store.vectorField.trim(),
    textField: store.textField.trim(),
    metadataField: store.metadataField.trim(),
  };
}

function collectionArnError(collectionArn: string): string | undefined {
  if (!collectionArn) return 'Enter the ARN of the collection.';
  if (COLLECTION_ARN_PATTERN.test(collectionArn)) return undefined;
  return 'Enter an ARN such as arn:aws:aoss:us-east-1:000000000000:collection/abc123. It ends with the ID of the collection (lowercase letters and digits), not with its name.';
}

export function validateOpenSearchStore(draft: OpenSearchStoreDraft): OpenSearchStoreErrors {
  const store = trimOpenSearchStore(draft);
  return {
    collectionArn: collectionArnError(store.collectionArn),
    indexName: store.indexName ? undefined : 'Enter the name of the vector index.',
    vectorField: store.vectorField ? undefined : 'Enter the name of the vector field.',
    textField: store.textField ? undefined : 'Enter the name of the text field.',
    metadataField: store.metadataField ? undefined : 'Enter the name of the metadata field.',
  };
}

/**
 * Bedrock answers this when a collection is not active yet or its data access policy leaves the
 * service role out, and does not say which policy it means.
 */
const NO_ACCESS_TEXT = 'Bad Authorization';

/** The refusal of a save, with what to check when Bedrock could not use the collection. */
export function withCollectionHint(message: string | undefined): string | undefined {
  if (!message?.includes(NO_ACCESS_TEXT)) return message;
  return `${message} - Check that the collection is active and that its data access policy names the service role.`;
}
