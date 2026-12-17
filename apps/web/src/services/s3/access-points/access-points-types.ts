import type { PublicAccessBlock, TagMap } from '../s3-types';

export type NetworkOrigin = 'Internet' | 'VPC';

export interface AccessPointSummary {
  name: string;
  bucket: string;
  bucketAccountId: string | null;
  networkOrigin: NetworkOrigin;
  vpcId: string | null;
  /** Works as a bucket name in object requests. */
  alias: string | null;
  arn: string;
}

export interface AccessPointDetail extends AccessPointSummary {
  creationDate: string | null;
  publicAccessBlock: PublicAccessBlock;
  policy: string | null;
  isPolicyPublic: boolean;
  tags: TagMap;
}

export interface CreateAccessPointInput {
  name: string;
  bucket: string;
  vpcId?: string;
  publicAccessBlock: PublicAccessBlock;
  policy?: string;
  tags?: TagMap;
}
