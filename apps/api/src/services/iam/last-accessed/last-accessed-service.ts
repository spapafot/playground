import {
  GenerateServiceLastAccessedDetailsCommand,
  GetServiceLastAccessedDetailsCommand,
  ListPoliciesGrantingServiceAccessCommand,
  type PolicyGrantingServiceAccess,
  type ServiceLastAccessed,
} from '@aws-sdk/client-iam';
import { setTimeout as delay } from 'node:timers/promises';
import type { IamContext } from '../iam-context.js';

type IamClients = Pick<IamContext, 'iam'>;

/** The emulator completes a job in about three seconds; these give it about fifteen. */
export const JOB_POLL_INTERVAL_MS = 500;
export const JOB_POLL_ATTEMPTS = 30;
/** ListPoliciesGrantingServiceAccess takes at most 200 service namespaces per call. */
const MAX_NAMESPACES_PER_CALL = 200;
const IDENTITY_ARN_PATTERN = /^arn:aws:iam::\d{12}:(user|group|role)\//;
const CONFLICT_STATUS = 409;

export interface GrantingPolicy {
  name: string;
  /** Null for an inline policy. */
  arn: string | null;
  type: 'MANAGED' | 'INLINE';
}

export interface ServiceAccess {
  serviceName: string;
  namespace: string;
  /** Null when the service was not accessed in the tracking period. */
  lastAuthenticated: string | null;
  lastAuthenticatedEntity: string | null;
  lastAuthenticatedRegion: string | null;
  /** For users, user groups and roles; empty for a policy. */
  grantingPolicies: GrantingPolicy[];
}

export interface LastAccessedReport {
  completedAt: string | null;
  services: ServiceAccess[];
}

function lastAccessedError(name: string, message: string): Error {
  return Object.assign(new Error(message), {
    name,
    $metadata: { httpStatusCode: CONFLICT_STATUS },
  });
}

async function waitForJob(
  context: IamClients,
  jobId: string,
  pollIntervalMs: number,
): Promise<{ completedAt: string | null; services: ServiceLastAccessed[] }> {
  for (let attempt = 0; attempt < JOB_POLL_ATTEMPTS; attempt += 1) {
    const services: ServiceLastAccessed[] = [];
    let marker: string | undefined;
    let completedAt: string | null = null;
    do {
      const page = await context
        .iam()
        .send(new GetServiceLastAccessedDetailsCommand({ JobId: jobId, Marker: marker }));
      if (page.JobStatus === 'FAILED') {
        throw lastAccessedError('JobFailed', page.Error?.Message ?? 'The report failed.');
      }
      if (page.JobStatus !== 'COMPLETED') break;
      completedAt = page.JobCompletionDate?.toISOString() ?? null;
      services.push(...(page.ServicesLastAccessed ?? []));
      marker = page.IsTruncated ? page.Marker : undefined;
      if (!marker) return { completedAt, services };
    } while (marker);
    await delay(pollIntervalMs);
  }
  throw lastAccessedError(
    'JobNotReady',
    'The last accessed information is still being generated. Try again in a moment.',
  );
}

function toGrantingPolicies(entries: PolicyGrantingServiceAccess[] | undefined): GrantingPolicy[] {
  return (entries ?? []).map((policy) => ({
    name: policy.PolicyName ?? '',
    arn: policy.PolicyArn ?? null,
    type: policy.PolicyType === 'INLINE' ? 'INLINE' : 'MANAGED',
  }));
}

async function listGrantingPolicies(
  context: IamClients,
  arn: string,
  namespaces: string[],
): Promise<Map<string, GrantingPolicy[]>> {
  const byNamespace = new Map<string, GrantingPolicy[]>();
  for (let start = 0; start < namespaces.length; start += MAX_NAMESPACES_PER_CALL) {
    const chunk = namespaces.slice(start, start + MAX_NAMESPACES_PER_CALL);
    let marker: string | undefined;
    do {
      const page = await context.iam().send(
        new ListPoliciesGrantingServiceAccessCommand({
          Arn: arn,
          ServiceNamespaces: chunk,
          Marker: marker,
        }),
      );
      for (const entry of page.PoliciesGrantingServiceAccess ?? []) {
        const namespace = entry.ServiceNamespace ?? '';
        const policies = byNamespace.get(namespace) ?? [];
        byNamespace.set(namespace, [...policies, ...toGrantingPolicies(entry.Policies)]);
      }
      marker = page.IsTruncated ? page.Marker : undefined;
    } while (marker);
  }
  return byNamespace;
}

/**
 * The services a user, user group, role or policy allows and when each was last used, from a
 * service last accessed job that this call starts and waits for.
 */
export async function getLastAccessed(
  context: IamClients,
  arn: string,
  pollIntervalMs = JOB_POLL_INTERVAL_MS,
): Promise<LastAccessedReport> {
  const { JobId: jobId } = await context
    .iam()
    .send(new GenerateServiceLastAccessedDetailsCommand({ Arn: arn }));
  const job = await waitForJob(context, jobId ?? '', pollIntervalMs);
  const namespaces = job.services.map((service) => service.ServiceNamespace ?? '');
  const grantingPolicies =
    IDENTITY_ARN_PATTERN.test(arn) && namespaces.length > 0
      ? await listGrantingPolicies(context, arn, namespaces)
      : new Map<string, GrantingPolicy[]>();
  return {
    completedAt: job.completedAt,
    services: job.services.map((service) => ({
      serviceName: service.ServiceName ?? '',
      namespace: service.ServiceNamespace ?? '',
      lastAuthenticated: service.LastAuthenticated?.toISOString() ?? null,
      lastAuthenticatedEntity: service.LastAuthenticatedEntity ?? null,
      lastAuthenticatedRegion: service.LastAuthenticatedRegion ?? null,
      grantingPolicies: grantingPolicies.get(service.ServiceNamespace ?? '') ?? [],
    })),
  };
}
