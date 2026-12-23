import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatEcrDateTime } from '../ecr-format';
import {
  compareSeverities,
  formatSeverity,
  formatSeverityCounts,
  scanStatusLabel,
} from './scan-format';
import { useImageScan, useStartScan, type ImageScan, type ScanFinding } from './scanning-queries';

const COMPLETE_STATUS = 'COMPLETE';

function FindingsTable({ findings }: { findings: ScanFinding[] }) {
  const sortedFindings = [...findings].sort((left, right) =>
    compareSeverities(left.severity, right.severity),
  );
  return (
    <Table<ScanFinding>
      variant="embedded"
      items={sortedFindings}
      resizableColumns
      wrapLines
      ariaLabels={{ tableLabel: 'Vulnerabilities' }}
      header={
        <Header variant="h3" counter={`(${findings.length})`}>
          Vulnerabilities
        </Header>
      }
      columnDefinitions={[
        {
          id: 'name',
          header: 'Name',
          cell: (finding) =>
            finding.uri ? (
              <Link href={finding.uri} external>
                {finding.name}
              </Link>
            ) : (
              finding.name
            ),
          isRowHeader: true,
        },
        {
          id: 'package',
          header: 'Package',
          cell: ({ packageName, packageVersion }) =>
            packageName ? [packageName, packageVersion].filter(Boolean).join(':') : EMPTY_VALUE,
        },
        {
          id: 'severity',
          header: 'Severity',
          cell: (finding) => formatSeverity(finding.severity),
        },
        {
          id: 'description',
          header: 'Description',
          cell: (finding) => finding.description ?? EMPTY_VALUE,
        },
      ]}
    />
  );
}

function ScanResult({ scan }: { scan: ImageScan }) {
  const status = scanStatusLabel(scan.status);
  return (
    <SpaceBetween size="l">
      <KeyValuePairs
        columns={3}
        items={[
          {
            label: 'Scan status',
            value: (
              <SpaceBetween size="xxs">
                <StatusIndicator type={status.type}>{status.label}</StatusIndicator>
                {scan.status !== COMPLETE_STATUS && scan.description && (
                  <Box color="text-body-secondary">{scan.description}</Box>
                )}
              </SpaceBetween>
            ),
          },
          { label: 'Scan completed at', value: formatEcrDateTime(scan.completedAt) },
          {
            label: 'Severity counts',
            value:
              scan.status === COMPLETE_STATUS
                ? formatSeverityCounts(scan.severityCounts)
                : EMPTY_VALUE,
          },
        ]}
      />
      {scan.status === COMPLETE_STATUS && scan.findings.length > 0 && (
        <FindingsTable findings={scan.findings} />
      )}
    </SpaceBetween>
  );
}

interface ImageScanContainerProps {
  repositoryName: string;
  digest: string;
  /** Names the image in messages: its first tag or short digest. */
  imageLabel: string;
}

/** The last vulnerability scan of an image. */
export function ImageScanContainer({
  repositoryName,
  digest,
  imageLabel,
}: ImageScanContainerProps) {
  const { data: scan, error, isPending, refetch } = useImageScan(repositoryName, digest);
  const startScan = useStartScan(repositoryName);
  const start = () => startScan.mutate({ digest, label: imageLabel });

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="scan" onRetry={() => void refetch()} />
      );
    }
    if (isPending) return <LoadingState text="Loading scan" />;
    if (!scan) {
      return <EmptyState title="Not scanned" description="This image has not been scanned." />;
    }
    return <ScanResult scan={scan} />;
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The emulator has no vulnerability data, so a completed scan never finds anything."
          actions={
            <Button loading={startScan.isPending} onClick={start}>
              Scan
            </Button>
          }
        >
          Scanning and vulnerabilities
        </Header>
      }
    >
      {renderContent()}
    </Container>
  );
}
