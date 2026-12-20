import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { downloadTextFile } from '../../../utils/download-text-file';
import { useAccountAnalyzer, useBucketFindings } from './access-analyzer-queries';
import { countExternalAccess, toFindingsCsv } from './access-analyzer-text';
import { CreateAnalyzerModal, DeleteAnalyzerModal } from './AccessAnalyzerModals';
import { PublicFindingsTable, SharedFindingsTable } from './FindingsTables';

const REPORT_FILE_NAME = 'access-analyzer-for-s3-report.csv';

type OpenModal = { kind: 'create' } | { kind: 'delete'; analyzerName: string } | null;

export function AccessAnalyzerPage() {
  const { data: analyzer, error, refetch } = useAccountAnalyzer();
  const findingsQuery = useBucketFindings({ hasAnalyzer: Boolean(analyzer) });
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const closeModal = () => setOpenModal(null);
  const findings = findingsQuery.data ?? [];
  const { publicBuckets } = countExternalAccess(findings);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Review buckets that allow access from the internet or from other AWS accounts. The findings cover bucket policies, not ACLs and access point policies."
          actions={
            analyzer && (
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  onClick={() => setOpenModal({ kind: 'delete', analyzerName: analyzer.name })}
                >
                  Delete analyzer
                </Button>
                <Button
                  iconName="download"
                  disabled={findings.length === 0}
                  onClick={() =>
                    downloadTextFile(REPORT_FILE_NAME, toFindingsCsv(findings), 'text/csv')
                  }
                >
                  Download report
                </Button>
              </SpaceBetween>
            )
          }
        >
          IAM Access Analyzer for S3
        </Header>
      }
    >
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="analyzer" onRetry={() => void refetch()} />
      )}
      {!error && analyzer === undefined && <LoadingState text="Loading analyzer" />}
      {analyzer === null && (
        <Container>
          <EmptyState
            title="No analyzer"
            description="IAM Access Analyzer for S3 needs an analyzer that has your account as the zone of trust."
            action={
              <Button variant="primary" onClick={() => setOpenModal({ kind: 'create' })}>
                Create analyzer
              </Button>
            }
          />
        </Container>
      )}
      {analyzer && (
        <SpaceBetween size="l">
          {publicBuckets > 0 && (
            <Alert
              type="warning"
              header={`${publicBuckets} ${publicBuckets === 1 ? 'bucket has' : 'buckets have'} public access`}
            >
              Anyone on the internet can access a public bucket. Block all public access unless you
              need it for a specific use case.
            </Alert>
          )}
          <PublicFindingsTable query={findingsQuery} />
          <SharedFindingsTable query={findingsQuery} />
        </SpaceBetween>
      )}
      {openModal?.kind === 'create' && <CreateAnalyzerModal onDismiss={closeModal} />}
      {openModal?.kind === 'delete' && (
        <DeleteAnalyzerModal analyzerName={openModal.analyzerName} onDismiss={closeModal} />
      )}
    </ContentLayout>
  );
}
