import { z } from 'zod';

const COLLECTION_ARN_PATTERN =
  /^arn:aws(-[^:]+)?:aoss:[a-z0-9-]+:[0-9]{12}:collection\/[a-z0-9-]{3,32}$/;

/** A vector search collection of Amazon OpenSearch Serverless. */
export const collectionArnSchema = z
  .string()
  .trim()
  .regex(COLLECTION_ARN_PATTERN, 'Expected the ARN of an OpenSearch Serverless collection');
