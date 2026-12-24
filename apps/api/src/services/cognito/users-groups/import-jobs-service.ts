import {
  type CognitoIdentityProviderClient,
  CreateUserImportJobCommand,
  GetCSVHeaderCommand,
  ListUserImportJobsCommand,
  StartUserImportJobCommand,
  StopUserImportJobCommand,
  type UserImportJobType,
} from '@aws-sdk/client-cognito-identity-provider';
import { CreateRoleCommand, type IAMClient, PutRolePolicyCommand } from '@aws-sdk/client-iam';
import type { NodeHttpHandler } from '@smithy/node-http-handler';

export const PASSWORD_HASHING_ALGORITHMS = [
  'ARGON2ID',
  'BCRYPT',
  'PBKDF2_SHA256',
  'SCRYPT',
] as const;
export type PasswordHashingAlgorithm = (typeof PASSWORD_HASHING_ALGORITHMS)[number];

/** ListUserImportJobs takes at most 60 per page. */
const PAGE_SIZE = 60;
const UPLOAD_TIMEOUT_MS = 30_000;
const HTTP_SUCCESS_MIN = 200;
const HTTP_SUCCESS_MAX = 299;
const MAX_ERROR_BODY_LENGTH = 300;

const COGNITO_SERVICE_PRINCIPAL = 'cognito-idp.amazonaws.com';
const IMPORT_ROLE_PATH = '/service-role/';
/** The inline policy's name; a role cannot be deleted before it is removed. */
export const IMPORT_ROLE_POLICY_NAME = 'CognitoUserImportCloudWatchLogs';
const IMPORT_ROLE_DESCRIPTION =
  'Allows Amazon Cognito to write user import job logs to CloudWatch Logs.';

/** The trust policy StartUserImportJob checks for. */
export const IMPORT_ROLE_TRUST_POLICY = {
  Version: '2012-10-17',
  Statement: [
    {
      Effect: 'Allow',
      Principal: { Service: COGNITO_SERVICE_PRINCIPAL },
      Action: 'sts:AssumeRole',
    },
  ],
};

/** The permissions the console's own import role has. */
export const IMPORT_ROLE_PERMISSIONS_POLICY = {
  Version: '2012-10-17',
  Statement: [
    {
      Effect: 'Allow',
      Action: [
        'logs:CreateLogGroup',
        'logs:CreateLogStream',
        'logs:DescribeLogStreams',
        'logs:PutLogEvents',
      ],
      Resource: 'arn:aws:logs:*:*:log-group:/aws/cognito/*',
    },
  ],
};

export type ImportJobStatus =
  | 'Created'
  | 'Pending'
  | 'InProgress'
  | 'Stopping'
  | 'Expired'
  | 'Stopped'
  | 'Failed'
  | 'Succeeded';

export interface UserImportJob {
  jobId: string;
  jobName: string;
  status: ImportJobStatus;
  cloudWatchLogsRoleArn: string | null;
  creationDate: string | null;
  startDate: string | null;
  completionDate: string | null;
  completionMessage: string | null;
  importedUsers: number;
  skippedUsers: number;
  failedUsers: number;
  /** How the CSV's password_hash column is hashed (BCRYPT, ...); null when no passwords are imported. */
  passwordHashingAlgorithm: string | null;
}

export interface CreateImportJobInput {
  jobName: string;
  cloudWatchLogsRoleArn: string;
  /** The CSV file's text, header row first. */
  csv: string;
  /** Left out, the CSV holds no password hashes. */
  passwordHashingAlgorithm?: PasswordHashingAlgorithm;
}

export interface CreateImportJobDependencies {
  cognito: CognitoIdentityProviderClient;
  /** Trusts the emulator CA, which signs the pre-signed URL's host. */
  http: NodeHttpHandler;
  emulatorEndpoint: string;
}

export interface ImportRole {
  roleName: string;
  arn: string;
}

type EmulatorHttpRequest = Parameters<NodeHttpHandler['handle']>[0];

function isoDate(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function toImportJobDto(job: UserImportJobType): UserImportJob {
  return {
    jobId: job.JobId ?? '',
    jobName: job.JobName ?? '',
    status: (job.Status ?? 'Created') as ImportJobStatus,
    cloudWatchLogsRoleArn: job.CloudWatchLogsRoleArn ?? null,
    creationDate: isoDate(job.CreationDate),
    startDate: isoDate(job.StartDate),
    completionDate: isoDate(job.CompletionDate),
    completionMessage: job.CompletionMessage ?? null,
    importedUsers: job.ImportedUsers ?? 0,
    skippedUsers: job.SkippedUsers ?? 0,
    failedUsers: job.FailedUsers ?? 0,
    passwordHashingAlgorithm: job.PasswordHashingAlgorithm ?? null,
  };
}

function requireJob(job: UserImportJobType | undefined, label: string): UserImportJob {
  if (!job) throw new Error(`Cognito returned no import job for ${label}.`);
  return toImportJobDto(job);
}

export async function listImportJobs(
  client: CognitoIdentityProviderClient,
  poolId: string,
): Promise<UserImportJob[]> {
  const jobs: UserImportJob[] = [];
  let paginationToken: string | undefined;
  do {
    const page = await client.send(
      new ListUserImportJobsCommand({
        UserPoolId: poolId,
        MaxResults: PAGE_SIZE,
        PaginationToken: paginationToken,
      }),
    );
    jobs.push(...(page.UserImportJobs ?? []).map(toImportJobDto));
    paginationToken = page.PaginationToken;
  } while (paginationToken);
  return jobs;
}

export async function getCsvHeader(
  client: CognitoIdentityProviderClient,
  poolId: string,
): Promise<string[]> {
  const { CSVHeader } = await client.send(new GetCSVHeaderCommand({ UserPoolId: poolId }));
  return CSVHeader ?? [];
}

async function readText(body: unknown): Promise<string> {
  if (!body || typeof body !== 'object' || !(Symbol.asyncIterator in body)) return '';
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * PUTs the CSV to the job's pre-signed URL. The emulator hands out a URL on its own host, which
 * only its CA-trusting handler can reach; any other host is refused rather than contacted.
 */
export async function uploadImportCsv(
  http: NodeHttpHandler,
  emulatorEndpoint: string,
  preSignedUrl: string,
  csv: string,
): Promise<void> {
  const target = new URL(preSignedUrl);
  if (target.host !== new URL(emulatorEndpoint).host) {
    throw new Error(`The import job's upload URL is not on the emulator host: ${target.host}.`);
  }
  const body = Buffer.from(csv, 'utf8');
  // NodeHttpHandler reads these fields only; the class's deprecated clone() is never called
  const request: Omit<EmulatorHttpRequest, 'clone'> = {
    method: 'PUT',
    protocol: target.protocol,
    hostname: target.hostname,
    port: target.port ? Number(target.port) : undefined,
    path: target.pathname,
    query: Object.fromEntries(target.searchParams),
    headers: {
      host: target.host,
      'content-type': 'text/csv',
      'content-length': String(body.length),
      // AWS requires this header on the PUT to the pre-signed URL
      'x-amz-server-side-encryption': 'aws:kms',
    },
    body,
  };
  const { response } = await http.handle(request as EmulatorHttpRequest, {
    requestTimeout: UPLOAD_TIMEOUT_MS,
  });
  const text = await readText(response.body);
  if (response.statusCode < HTTP_SUCCESS_MIN || response.statusCode > HTTP_SUCCESS_MAX) {
    const detail = text ? `: ${text.slice(0, MAX_ERROR_BODY_LENGTH)}` : '.';
    throw new Error(`The CSV upload answered HTTP ${response.statusCode}${detail}`);
  }
}

/** Creates the job and uploads its CSV, so the job can be started right away. */
export async function createImportJob(
  dependencies: CreateImportJobDependencies,
  poolId: string,
  input: CreateImportJobInput,
): Promise<UserImportJob> {
  const { UserImportJob: job } = await dependencies.cognito.send(
    new CreateUserImportJobCommand({
      UserPoolId: poolId,
      JobName: input.jobName,
      CloudWatchLogsRoleArn: input.cloudWatchLogsRoleArn,
      PasswordHashingAlgorithm: input.passwordHashingAlgorithm,
    }),
  );
  if (!job?.PreSignedUrl) {
    throw new Error(`CreateUserImportJob returned no upload URL for ${input.jobName}.`);
  }
  await uploadImportCsv(
    dependencies.http,
    dependencies.emulatorEndpoint,
    job.PreSignedUrl,
    input.csv,
  );
  return toImportJobDto(job);
}

export async function startImportJob(
  client: CognitoIdentityProviderClient,
  poolId: string,
  jobId: string,
): Promise<UserImportJob> {
  const { UserImportJob: job } = await client.send(
    new StartUserImportJobCommand({ UserPoolId: poolId, JobId: jobId }),
  );
  return requireJob(job, jobId);
}

export async function stopImportJob(
  client: CognitoIdentityProviderClient,
  poolId: string,
  jobId: string,
): Promise<UserImportJob> {
  const { UserImportJob: job } = await client.send(
    new StopUserImportJobCommand({ UserPoolId: poolId, JobId: jobId }),
  );
  return requireJob(job, jobId);
}

/** The CloudWatch Logs role an import job needs: Cognito may assume it and write its logs. */
export async function createImportRole(iam: IAMClient, roleName: string): Promise<ImportRole> {
  const { Role } = await iam.send(
    new CreateRoleCommand({
      RoleName: roleName,
      Path: IMPORT_ROLE_PATH,
      Description: IMPORT_ROLE_DESCRIPTION,
      AssumeRolePolicyDocument: JSON.stringify(IMPORT_ROLE_TRUST_POLICY),
    }),
  );
  if (!Role?.Arn) throw new Error(`CreateRole returned no role for ${roleName}.`);
  await iam.send(
    new PutRolePolicyCommand({
      RoleName: roleName,
      PolicyName: IMPORT_ROLE_POLICY_NAME,
      PolicyDocument: JSON.stringify(IMPORT_ROLE_PERMISSIONS_POLICY),
    }),
  );
  return { roleName, arn: Role.Arn };
}
