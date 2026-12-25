import type {
  GetMicrovmImageOutput,
  GetMicrovmResponse,
  ListManagedMicrovmImageVersionsOutput,
  ListMicrovmsResponse,
  MicrovmImageBuildSummary,
  MicrovmImageSummary as SdkImageSummary,
  MicrovmImageVersionSummary,
} from '@aws-sdk/client-lambda-microvms';

type BaseImageVersionItem = NonNullable<ListManagedMicrovmImageVersionsOutput['items']>[number];
type MicrovmItem = NonNullable<ListMicrovmsResponse['items']>[number];

export interface MicrovmImageSummary {
  name: string;
  arn: string;
  state: string;
  latestActiveVersion: string | null;
  latestFailedVersion: string | null;
  createdAt: string | null;
}

export interface MicrovmImageVersion {
  version: string;
  state: string;
  status: string;
  stateReason: string | null;
  description: string | null;
  baseImageArn: string | null;
  baseImageVersion: string | null;
  buildRoleArn: string | null;
  codeUri: string | null;
  /** A VPC egress network connector, or null for internet access. */
  networkConnectorArn: string | null;
  architectures: string[];
  minimumMemoryInMiB: number | null;
  allOsCapabilities: boolean;
  kmsKeyArn: string | null;
  environment: Record<string, string>;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface MicrovmImageDetail extends MicrovmImageSummary {
  updatedAt: string | null;
  versions: MicrovmImageVersion[];
}

export interface MicrovmImageBuild {
  buildId: string;
  state: string;
  stateReason: string | null;
  architecture: string | null;
  chipset: string | null;
  chipsetGeneration: string | null;
  createdAt: string | null;
}

export interface BaseImageVersion {
  version: string;
  status: string;
  architectures: string[];
}

export interface BaseImage {
  name: string;
  arn: string;
  versions: BaseImageVersion[];
}

export interface IdlePolicySettings {
  maxIdleDurationSeconds: number;
  suspendedDurationSeconds: number;
  autoResumeEnabled: boolean;
}

export interface MicrovmSummary {
  id: string;
  state: string;
  imageArn: string | null;
  imageName: string | null;
  imageVersion: string | null;
  startedAt: string | null;
  terminatedAt: string | null;
}

export interface MicrovmDetail extends MicrovmSummary {
  /** The HTTPS address of the MicroVM, or null until it has one. */
  url: string | null;
  stateReason: string | null;
  executionRoleArn: string | null;
  maximumDurationInSeconds: number | null;
  idlePolicy: IdlePolicySettings | null;
  ingressNetworkConnectors: string[];
  /** A VPC egress network connector, or null for internet access. */
  networkConnectorArn: string | null;
}

const ANY_ADDRESS = '0.0.0.0';
/** The connectors AWS manages, such as INTERNET_EGRESS, belong to the account "aws". */
const AWS_MANAGED_CONNECTOR = ':aws:network-connector:';
const LOOPBACK_ADDRESS = '127.0.0.1';

/** The account's own egress connector; the AWS managed one means internet access. */
export function ownConnector(connectors: string[] | undefined): string | null {
  return connectors?.find((arn) => !arn.includes(AWS_MANAGED_CONNECTOR)) ?? null;
}

function isoDate(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

/** The image name at the end of an ARN such as arn:aws:lambda:<region>:<account>:microvm-image:<name>. */
export function imageNameFromArn(arn: string | undefined): string | null {
  return arn ? (arn.split(':').pop() ?? null) : null;
}

/** Numeric versions such as "1.0" and "10.0", newest first. */
export function compareVersionsDescending(first: string, second: string): number {
  return second.localeCompare(first, undefined, { numeric: true });
}

/** The emulator listens on every interface and names 0.0.0.0; clients reach it on loopback. */
export function toEndpointUrl(endpoint: string | undefined): string | null {
  if (!endpoint) return null;
  const host = endpoint.startsWith(`${ANY_ADDRESS}:`)
    ? endpoint.replace(ANY_ADDRESS, LOOPBACK_ADDRESS)
    : endpoint;
  return `https://${host}`;
}

export function toImageSummary(
  image: SdkImageSummary | GetMicrovmImageOutput,
): MicrovmImageSummary {
  return {
    name: image.name ?? '',
    arn: image.imageArn ?? '',
    state: image.state ?? '',
    latestActiveVersion: image.latestActiveImageVersion ?? null,
    latestFailedVersion: image.latestFailedImageVersion ?? null,
    createdAt: isoDate(image.createdAt),
  };
}

export function toImageVersion(version: MicrovmImageVersionSummary): MicrovmImageVersion {
  return {
    version: version.imageVersion ?? '',
    state: version.state ?? '',
    status: version.status ?? '',
    stateReason: version.stateReason ?? null,
    description: version.description ?? null,
    baseImageArn: version.baseImageArn ?? null,
    baseImageVersion: version.baseImageVersion ?? null,
    buildRoleArn: version.buildRoleArn ?? null,
    codeUri: version.codeArtifact?.uri ?? null,
    networkConnectorArn: ownConnector(version.egressNetworkConnectors),
    architectures: (version.cpuConfigurations ?? []).flatMap((cpu) =>
      cpu.architecture ? [cpu.architecture] : [],
    ),
    minimumMemoryInMiB: version.resources?.[0]?.minimumMemoryInMiB ?? null,
    allOsCapabilities: version.additionalOsCapabilities?.includes('ALL') ?? false,
    kmsKeyArn: version.kmsKeyIdentifier ?? null,
    environment: version.environmentVariables ?? {},
    createdAt: isoDate(version.createdAt),
    updatedAt: isoDate(version.updatedAt),
  };
}

export function toImageBuild(build: MicrovmImageBuildSummary): MicrovmImageBuild {
  return {
    buildId: build.buildId ?? '',
    state: build.buildState ?? '',
    stateReason: build.stateReason ?? null,
    architecture: build.architecture ?? null,
    chipset: build.chipset ?? null,
    chipsetGeneration: build.chipsetGeneration ?? null,
    createdAt: isoDate(build.createdAt),
  };
}

export function toBaseImageVersion(version: BaseImageVersionItem): BaseImageVersion {
  return {
    version: version.imageVersion ?? '',
    status: version.status ?? '',
    architectures: (version.supportedCpuConfigurations ?? []).flatMap((cpu) =>
      cpu.architecture ? [cpu.architecture] : [],
    ),
  };
}

export function toMicrovmSummary(microvm: MicrovmItem | GetMicrovmResponse): MicrovmSummary {
  return {
    id: microvm.microvmId ?? '',
    state: microvm.state ?? '',
    imageArn: microvm.imageArn ?? null,
    imageName: imageNameFromArn(microvm.imageArn),
    imageVersion: microvm.imageVersion ?? null,
    startedAt: isoDate(microvm.startedAt),
    terminatedAt: 'terminatedAt' in microvm ? isoDate(microvm.terminatedAt) : null,
  };
}

export function toMicrovmDetail(microvm: GetMicrovmResponse): MicrovmDetail {
  const idle = microvm.idlePolicy;
  return {
    ...toMicrovmSummary(microvm),
    url: toEndpointUrl(microvm.endpoint),
    stateReason: microvm.stateReason ?? null,
    executionRoleArn: microvm.executionRoleArn ?? null,
    maximumDurationInSeconds: microvm.maximumDurationInSeconds ?? null,
    idlePolicy: idle
      ? {
          maxIdleDurationSeconds: idle.maxIdleDurationSeconds ?? 0,
          suspendedDurationSeconds: idle.suspendedDurationSeconds ?? 0,
          autoResumeEnabled: idle.autoResumeEnabled ?? false,
        }
      : null,
    ingressNetworkConnectors: microvm.ingressNetworkConnectors ?? [],
    networkConnectorArn: ownConnector(microvm.egressNetworkConnectors),
  };
}
