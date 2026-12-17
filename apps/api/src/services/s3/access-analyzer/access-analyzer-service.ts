import {
  CreateAnalyzerCommand,
  DeleteAnalyzerCommand,
  ListAnalyzersCommand,
  ListFindingsCommand,
  type AnalyzerSummary,
  type FindingSummary,
} from '@aws-sdk/client-accessanalyzer';
import { GetPublicAccessBlockCommand, PutPublicAccessBlockCommand } from '@aws-sdk/client-s3';
import { getAccountPublicAccessBlock } from '../account-settings/account-settings-service.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import {
  toPublicAccessBlock,
  toSdkPublicAccessBlock,
  type PublicAccessBlock,
} from '../shared/public-access-block.js';
import {
  collectPages,
  hasErrorName,
  notFound,
  nullWhenMissing,
  toIso,
} from '../shared/s3-area-common.js';
import { toAccessLevels, type AccessLevel } from './access-levels.js';

const BUCKET_ARN_PREFIX = 'arn:aws:s3:::';
const NO_PUBLIC_ACCESS_BLOCK = 'NoSuchPublicAccessBlockConfiguration';
const ALL_BLOCKED: PublicAccessBlock = {
  blockPublicAcls: true,
  ignorePublicAcls: true,
  blockPublicPolicy: true,
  restrictPublicBuckets: true,
};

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
  accessLevels: AccessLevel[];
  actions: string[];
  /** The identifiers after "AWS", "Federated" and so on, for example an account ID or "*". */
  principals: string[];
  condition: Record<string, string>;
  /** POLICY, BUCKET_ACL or S3_ACCESS_POINT. */
  sources: string[];
  updatedAt: string | null;
  /** The four settings of the bucket or of the account are on. Null for shared buckets. */
  isPublicAccessBlocked: boolean | null;
}

function toAnalyzer(analyzer: AnalyzerSummary): Analyzer {
  return {
    name: analyzer.name ?? '',
    arn: analyzer.arn ?? '',
    status: analyzer.status ?? '',
    createdAt: toIso(analyzer.createdAt),
  };
}

/** The analyzer with the account as zone of trust, the only kind IAM Access Analyzer for S3 uses. */
export async function getAccountAnalyzer(context: S3AreaContext): Promise<Analyzer | null> {
  const analyzers = await collectPages(async (nextToken) => {
    const page = await context
      .accessAnalyzer()
      .send(new ListAnalyzersCommand({ type: 'ACCOUNT', nextToken }));
    return { items: page.analyzers, nextToken: page.nextToken };
  });
  return analyzers[0] ? toAnalyzer(analyzers[0]) : null;
}

export async function createAccountAnalyzer(context: S3AreaContext, name: string): Promise<void> {
  await context
    .accessAnalyzer()
    .send(new CreateAnalyzerCommand({ analyzerName: name, type: 'ACCOUNT' }));
}

export async function deleteAnalyzer(context: S3AreaContext, name: string): Promise<void> {
  await context.accessAnalyzer().send(new DeleteAnalyzerCommand({ analyzerName: name }));
}

function isEverySettingOn(settings: PublicAccessBlock): boolean {
  return Object.values(settings).every(Boolean);
}

async function isBucketBlocked(context: S3AreaContext, bucketName: string): Promise<boolean> {
  const response = await nullWhenMissing(
    () => context.s3().send(new GetPublicAccessBlockCommand({ Bucket: bucketName })),
    // The bucket of a finding may have been deleted in this moment
    (error) => hasErrorName(error, NO_PUBLIC_ACCESS_BLOCK) || hasErrorName(error, 'NoSuchBucket'),
  );
  return isEverySettingOn(toPublicAccessBlock(response?.PublicAccessBlockConfiguration));
}

/** The names of the given buckets that block all public access, by their own or account settings. */
async function findBlockedBuckets(
  context: S3AreaContext,
  bucketNames: ReadonlySet<string>,
): Promise<ReadonlySet<string>> {
  if (bucketNames.size === 0) return bucketNames;
  if (isEverySettingOn(await getAccountPublicAccessBlock(context))) return bucketNames;
  const blocked = await Promise.all(
    [...bucketNames].map(async (name) => ((await isBucketBlocked(context, name)) ? name : null)),
  );
  return new Set(blocked.filter((name) => name !== null));
}

function toBucketName(finding: FindingSummary): string {
  return (finding.resource ?? '').slice(BUCKET_ARN_PREFIX.length);
}

function toBucketFinding(
  finding: FindingSummary,
  blockedBuckets: ReadonlySet<string>,
): BucketFinding {
  const bucketName = toBucketName(finding);
  const isPublic = finding.isPublic ?? false;
  return {
    id: finding.id ?? '',
    bucketName,
    isPublic,
    status: finding.status ?? '',
    accessLevels: toAccessLevels(finding.action ?? []),
    actions: finding.action ?? [],
    principals: Object.values(finding.principal ?? {}),
    condition: finding.condition ?? {},
    sources: (finding.sources ?? []).map((source) => source.type ?? ''),
    updatedAt: toIso(finding.updatedAt),
    isPublicAccessBlocked: isPublic ? blockedBuckets.has(bucketName) : null,
  };
}

/** The active and archived findings of buckets. Resolved ones leave the list, as in the console. */
export async function listBucketFindings(context: S3AreaContext): Promise<BucketFinding[]> {
  const analyzer = await getAccountAnalyzer(context);
  if (!analyzer) {
    throw notFound('ResourceNotFoundException', 'The account has no analyzer in this Region.');
  }
  const findings = await collectPages(async (nextToken) => {
    const page = await context.accessAnalyzer().send(
      new ListFindingsCommand({
        analyzerArn: analyzer.arn,
        filter: {
          resourceType: { eq: ['AWS::S3::Bucket'] },
          status: { eq: ['ACTIVE', 'ARCHIVED'] },
        },
        nextToken,
      }),
    );
    return { items: page.findings, nextToken: page.nextToken };
  });
  const publicBuckets = new Set(findings.filter(({ isPublic }) => isPublic).map(toBucketName));
  const blockedBuckets = await findBlockedBuckets(context, publicBuckets);
  return findings.map((finding) => toBucketFinding(finding, blockedBuckets));
}

/** "Block all public access": turns the four settings of one bucket on. */
export async function blockBucketPublicAccess(
  context: S3AreaContext,
  bucketName: string,
): Promise<void> {
  await context.s3().send(
    new PutPublicAccessBlockCommand({
      Bucket: bucketName,
      PublicAccessBlockConfiguration: toSdkPublicAccessBlock(ALL_BLOCKED),
    }),
  );
}
