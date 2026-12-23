import {
  isRootPrefix,
  prefixToSend,
  validatePrefix,
  type PrefixChoice,
} from '../registry/registry-prefix';
import type { CreateCacheRuleInput } from './cache-rules-queries';

export type UpstreamRegistryId =
  'ecr-public' | 'kubernetes' | 'quay' | 'docker-hub' | 'github' | 'gitlab' | 'azure';

interface UpstreamRegistry {
  id: UpstreamRegistryId;
  name: string;
  /** Null when each customer has an own host. */
  url: string | null;
  needsCredentials: boolean;
}

/** Only the registries that the emulator takes, in the console's order. */
export const UPSTREAM_REGISTRIES: readonly UpstreamRegistry[] = [
  { id: 'ecr-public', name: 'Amazon ECR Public', url: 'public.ecr.aws', needsCredentials: false },
  { id: 'kubernetes', name: 'Kubernetes', url: 'registry.k8s.io', needsCredentials: false },
  { id: 'quay', name: 'Quay', url: 'quay.io', needsCredentials: false },
  { id: 'docker-hub', name: 'Docker Hub', url: 'registry-1.docker.io', needsCredentials: true },
  { id: 'github', name: 'GitHub Container Registry', url: 'ghcr.io', needsCredentials: true },
  {
    id: 'gitlab',
    name: 'GitLab Container Registry',
    url: 'registry.gitlab.com',
    needsCredentials: true,
  },
  { id: 'azure', name: 'Microsoft Azure Container Registry', url: null, needsCredentials: true },
];

export const AZURE_URL_SUFFIX = '.azurecr.io';
export const SECRET_NAME_PREFIX = 'ecr-pullthroughcache/';
export const PREFIX_LENGTHS = { minLength: 2, maxLength: 30 };
const AZURE_URL_PATTERN = /^[a-z0-9]+\.azurecr\.io$/;
const DEFAULT_REGISTRY: UpstreamRegistryId = 'ecr-public';

export interface CacheRuleFormValues {
  registryId: UpstreamRegistryId;
  /** Used for a registry without a fixed host. */
  customUrl: string;
  credentialArn: string | null;
  cachePrefix: PrefixChoice;
  upstreamPrefix: PrefixChoice;
}

export interface CacheRuleFormErrors {
  customUrl: string | null;
  credentialArn: string | null;
  cachePrefix: string | null;
  upstreamPrefix: string | null;
}

export function createCacheRuleValues(): CacheRuleFormValues {
  return {
    registryId: DEFAULT_REGISTRY,
    customUrl: '',
    credentialArn: null,
    cachePrefix: { isRoot: false, prefix: DEFAULT_REGISTRY },
    upstreamPrefix: { isRoot: true, prefix: '' },
  };
}

export function upstreamRegistryOf(id: UpstreamRegistryId): UpstreamRegistry {
  const registry = UPSTREAM_REGISTRIES.find((candidate) => candidate.id === id);
  if (!registry) throw new Error(`Unknown upstream registry ${id}`);
  return registry;
}

/** Another registry suggests its own prefix, unless the user wrote one. */
export function chooseRegistry(
  values: CacheRuleFormValues,
  registryId: UpstreamRegistryId,
): CacheRuleFormValues {
  const isSuggested = values.cachePrefix.prefix === values.registryId;
  return {
    ...values,
    registryId,
    cachePrefix: isSuggested ? { ...values.cachePrefix, prefix: registryId } : values.cachePrefix,
  };
}

export function validateCacheRuleForm(values: CacheRuleFormValues): CacheRuleFormErrors {
  const { url, needsCredentials } = upstreamRegistryOf(values.registryId);
  return {
    customUrl:
      url === null && !AZURE_URL_PATTERN.test(values.customUrl.trim())
        ? `Enter the host of the registry, such as myregistry${AZURE_URL_SUFFIX}.`
        : null,
    credentialArn: needsCredentials && !values.credentialArn ? 'Choose a secret.' : null,
    cachePrefix: validatePrefix(values.cachePrefix, PREFIX_LENGTHS),
    upstreamPrefix: validatePrefix(values.upstreamPrefix, PREFIX_LENGTHS),
  };
}

export function toCacheRuleInput(values: CacheRuleFormValues): CreateCacheRuleInput {
  const { url, needsCredentials } = upstreamRegistryOf(values.registryId);
  return {
    cachePrefix: prefixToSend(values.cachePrefix),
    upstreamUrl: url ?? values.customUrl.trim(),
    upstreamPrefix: prefixToSend(values.upstreamPrefix),
    credentialArn: needsCredentials ? (values.credentialArn ?? undefined) : undefined,
  };
}

/** "Docker Hub" for "registry-1.docker.io"; an unknown host as it is. */
export function upstreamRegistryName(upstreamUrl: string): string {
  if (upstreamUrl.endsWith(AZURE_URL_SUFFIX)) return upstreamRegistryOf('azure').name;
  return UPSTREAM_REGISTRIES.find(({ url }) => url === upstreamUrl)?.name ?? upstreamUrl;
}

export function formatCachePrefix(prefix: string): string {
  return isRootPrefix(prefix) ? 'No prefix (ROOT)' : prefix;
}

/** The name inside a secret's ARN, without the six characters Secrets Manager adds to it. */
export function secretNameOf(secretArn: string): string {
  return (secretArn.split(':secret:')[1] ?? secretArn).replace(/-[A-Za-z0-9]{6}$/, '');
}
