import {
  CreatePullThroughCacheRuleCommand,
  DeletePullThroughCacheRuleCommand,
  type ECRClient,
  paginateDescribePullThroughCacheRules,
  type PullThroughCacheRule,
  UpdatePullThroughCacheRuleCommand,
  ValidatePullThroughCacheRuleCommand,
} from '@aws-sdk/client-ecr';
import { ROOT_PREFIX } from '../registry-prefix.js';

export interface CacheRule {
  /** The start of the names of cached repositories; ROOT for no prefix. */
  cachePrefix: string;
  /** The host of the upstream registry, such as "public.ecr.aws". */
  upstreamUrl: string;
  /** ROOT when images of every upstream namespace are cached. */
  upstreamPrefix: string;
  credentialArn: string | null;
  createdAt: string | null;
}

export interface CreateCacheRuleInput {
  cachePrefix: string;
  upstreamUrl: string;
  upstreamPrefix: string;
  credentialArn?: string;
}

export interface CacheRuleValidation {
  isValid: boolean;
  /** Why ECR cannot reach the upstream registry, or null. */
  failureReason: string | null;
}

export function toCacheRule(rule: PullThroughCacheRule): CacheRule {
  return {
    cachePrefix: rule.ecrRepositoryPrefix ?? '',
    upstreamUrl: rule.upstreamRegistryUrl ?? '',
    upstreamPrefix: rule.upstreamRepositoryPrefix ?? ROOT_PREFIX,
    credentialArn: rule.credentialArn ?? null,
    createdAt: rule.createdAt?.toISOString() ?? null,
  };
}

/** The emulator answers the failure as JSON text with a failureCode and a failureReason. */
export function toFailureReason(failure: string | undefined): string | null {
  if (!failure) return null;
  try {
    const { failureReason } = JSON.parse(failure) as { failureReason?: unknown };
    return typeof failureReason === 'string' ? failureReason : failure;
  } catch {
    return failure;
  }
}

export function createCacheRulesService(getClient: () => ECRClient) {
  async function listCacheRules(): Promise<CacheRule[]> {
    const rules: CacheRule[] = [];
    for await (const page of paginateDescribePullThroughCacheRules({ client: getClient() }, {})) {
      rules.push(...(page.pullThroughCacheRules ?? []).map(toCacheRule));
    }
    return rules;
  }

  async function createCacheRule(input: CreateCacheRuleInput): Promise<CacheRule> {
    const rule = await getClient().send(
      new CreatePullThroughCacheRuleCommand({
        ecrRepositoryPrefix: input.cachePrefix,
        upstreamRegistryUrl: input.upstreamUrl,
        upstreamRepositoryPrefix: input.upstreamPrefix,
        credentialArn: input.credentialArn,
      }),
    );
    return toCacheRule(rule);
  }

  /** The credentials are all that can change in a rule. */
  async function updateCredentials(cachePrefix: string, credentialArn: string): Promise<void> {
    await getClient().send(
      new UpdatePullThroughCacheRuleCommand({ ecrRepositoryPrefix: cachePrefix, credentialArn }),
    );
  }

  async function validateCacheRule(cachePrefix: string): Promise<CacheRuleValidation> {
    const { isValid = false, failure } = await getClient().send(
      new ValidatePullThroughCacheRuleCommand({ ecrRepositoryPrefix: cachePrefix }),
    );
    return { isValid, failureReason: toFailureReason(failure) };
  }

  async function deleteCacheRule(cachePrefix: string): Promise<void> {
    await getClient().send(
      new DeletePullThroughCacheRuleCommand({ ecrRepositoryPrefix: cachePrefix }),
    );
  }

  return {
    listCacheRules,
    createCacheRule,
    updateCredentials,
    validateCacheRule,
    deleteCacheRule,
  };
}

export type CacheRulesService = ReturnType<typeof createCacheRulesService>;
