import {
  BatchGetRepositoryScanningConfigurationCommand,
  type DescribeImageScanFindingsResponse,
  type ECRClient,
  type ImageScanFinding,
  StartImageScanCommand,
  paginateDescribeImageScanFindings,
} from '@aws-sdk/client-ecr';

const SCAN_NOT_FOUND = 'ScanNotFoundException';
const PACKAGE_NAME_ATTRIBUTE = 'package_name';
const PACKAGE_VERSION_ATTRIBUTE = 'package_version';

export interface ScanSettings {
  /** MANUAL, SCAN_ON_PUSH or CONTINUOUS_SCAN, after the registry's rules are applied. */
  scanFrequency: string;
  /** The registry rules' filters that match the repository. */
  appliedFilters: string[];
}

export interface ScanFinding {
  name: string;
  severity: string;
  description: string | null;
  uri: string | null;
  packageName: string | null;
  packageVersion: string | null;
}

export interface ImageScan {
  status: string;
  description: string | null;
  completedAt: string | null;
  severityCounts: Record<string, number>;
  findings: ScanFinding[];
}

function attributeOf(finding: ImageScanFinding, key: string): string | null {
  return finding.attributes?.find((attribute) => attribute.key === key)?.value ?? null;
}

export function toScanFinding(finding: ImageScanFinding): ScanFinding {
  return {
    name: finding.name ?? '',
    severity: finding.severity ?? 'UNDEFINED',
    description: finding.description ?? null,
    uri: finding.uri ?? null,
    packageName: attributeOf(finding, PACKAGE_NAME_ATTRIBUTE),
    packageVersion: attributeOf(finding, PACKAGE_VERSION_ATTRIBUTE),
  };
}

function toImageScan(page: DescribeImageScanFindingsResponse): ImageScan {
  return {
    status: page.imageScanStatus?.status ?? '',
    description: page.imageScanStatus?.description ?? null,
    completedAt: page.imageScanFindings?.imageScanCompletedAt?.toISOString() ?? null,
    severityCounts: page.imageScanFindings?.findingSeverityCounts ?? {},
    findings: [],
  };
}

export function createScanningService(getClient: () => ECRClient) {
  async function getScanSettings(repositoryName: string): Promise<ScanSettings> {
    const response = await getClient().send(
      new BatchGetRepositoryScanningConfigurationCommand({ repositoryNames: [repositoryName] }),
    );
    const [configuration] = response.scanningConfigurations ?? [];
    if (!configuration) {
      // The batch reports a missing repository as a failure, not as an error
      throw Object.assign(new Error(`The repository ${repositoryName} does not exist.`), {
        name: 'RepositoryNotFoundException',
        $metadata: { httpStatusCode: 404 },
      });
    }
    return {
      scanFrequency: configuration.scanFrequency ?? 'MANUAL',
      appliedFilters: (configuration.appliedScanFilters ?? []).map(({ filter }) => filter ?? ''),
    };
  }

  async function startScan(repositoryName: string, imageDigest: string): Promise<void> {
    await getClient().send(new StartImageScanCommand({ repositoryName, imageId: { imageDigest } }));
  }

  /** The last scan of an image with all its findings, or null when it was never scanned. */
  async function getScan(repositoryName: string, imageDigest: string): Promise<ImageScan | null> {
    let scan: ImageScan | null = null;
    try {
      const pages = paginateDescribeImageScanFindings(
        { client: getClient() },
        { repositoryName, imageId: { imageDigest } },
      );
      for await (const page of pages) {
        scan ??= toImageScan(page);
        scan.findings.push(...(page.imageScanFindings?.findings ?? []).map(toScanFinding));
      }
    } catch (error) {
      if (error instanceof Error && error.name === SCAN_NOT_FOUND) return null;
      throw error;
    }
    return scan;
  }

  return { getScanSettings, startScan, getScan };
}

export type ScanningService = ReturnType<typeof createScanningService>;
