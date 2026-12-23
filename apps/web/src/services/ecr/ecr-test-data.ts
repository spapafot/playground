import type { ImageSummary, RegistryInfo, RepositorySummary } from './ecr-types';

const REGISTRY_HOST = '127.0.0.1:9297';

export const registryInfo: RegistryInfo = {
  host: REGISTRY_HOST,
  endpoint: `https://${REGISTRY_HOST}`,
  region: 'us-east-1',
  configFile: 'C:/repo/.emulator/9297/config',
  credentialsFile: 'C:/repo/.emulator/9297/emulator_credentials',
  caFile: 'C:/repo/.emulator/9297/ca.pem',
};

export function createRepository(
  name: string,
  overrides: Partial<RepositorySummary> = {},
): RepositorySummary {
  return {
    name,
    arn: `arn:aws:ecr:us-east-1:000000000000:repository/${name}`,
    uri: `${REGISTRY_HOST}/${name}`,
    emulatorUri: `000000000000.dkr.ecr.us-east-1.amazonaws.com/${name}`,
    createdAt: '2026-11-20T15:02:28.940Z',
    tagMutability: 'MUTABLE',
    tagMutabilityExclusions: [],
    encryptionType: 'AES256',
    kmsKey: null,
    scanOnPush: false,
    ...overrides,
  };
}

export function digestOf(seed: string): string {
  return `sha256:${seed.repeat(64).slice(0, 64)}`;
}

export function createImage(tags: string[], overrides: Partial<ImageSummary> = {}): ImageSummary {
  return {
    digest: digestOf(tags[0]?.charAt(0) === 'v' ? 'a' : 'b'),
    tags,
    type: 'Image',
    pushedAt: '2026-11-20T15:03:43.481Z',
    sizeInBytes: 441_296_281,
    lastPulledAt: null,
    manifestMediaType: 'application/vnd.oci.image.manifest.v1+json',
    artifactMediaType: 'application/vnd.oci.image.config.v1+json',
    ...overrides,
  };
}

/** The API path of a repository, as the page requests it. */
export function repositoryApiUrl(name: string, suffix = ''): string {
  return `/api/ecr/repositories/${encodeURIComponent(name)}${suffix}`;
}
