export interface Analyzer {
  name: string;
  arn: string;
  status: string;
  createdAt: string | null;
}

export interface BucketFinding {
  id: string;
  bucketName: string;
  isPublic: boolean;
  /** ACTIVE or ARCHIVED. */
  status: string;
  /** List, Read, Write, Permissions and Tagging. */
  accessLevels: string[];
  actions: string[];
  principals: string[];
  condition: Record<string, string>;
  sources: string[];
  updatedAt: string | null;
  /** Null for buckets that are not public. */
  isPublicAccessBlocked: boolean | null;
}
