import { z } from 'zod';

const COLLECTION_ARN_PATTERN =
  /^arn:aws(-[^:]+)?:aoss:[a-z0-9-]+:[0-9]{12}:collection\/[a-z0-9-]{3,32}$/;

/** The ID of a collection has no hyphen, but its name can have one. */
const COLLECTION_NAME_PATTERN = /:collection\/.*-/;

/**
 * A vector search collection of Amazon OpenSearch Serverless, as Bedrock takes it. Bedrock saves
 * an ARN with the name of the collection too.
 */
export const collectionArnSchema = z
  .string()
  .trim()
  .regex(COLLECTION_ARN_PATTERN, 'Expected the ARN of an OpenSearch Serverless collection');

/**
 * For a new knowledge base, whose vector store can't be changed later. An ARN that is stored
 * already is not checked so strictly.
 */
export const newCollectionArnSchema = collectionArnSchema.refine(
  (arn) => !COLLECTION_NAME_PATTERN.test(arn),
  'Expected the ID of the collection at the end of the ARN, not its name',
);
