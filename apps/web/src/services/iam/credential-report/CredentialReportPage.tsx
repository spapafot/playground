import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMutation } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { useReportError } from '../../../shell/notifications';
import { downloadTextFile } from '../../../utils/download-text-file';
import { formatDateTime } from '../../../utils/format';
import { type CredentialReport, credentialReportApi } from './credential-report-api';

/** "status_reports_2026-12-19T09_00_00.csv": colons are not allowed in Windows file names. */
export function credentialReportFileName(generatedTime: string | null): string {
  const stamp = (generatedTime ?? new Date().toISOString()).slice(0, 19).replaceAll(':', '_');
  return `status_reports_${stamp}.csv`;
}

export function CredentialReportPage() {
  const reportError = useReportError();
  const download = useMutation<CredentialReport, ApiError>({
    mutationFn: credentialReportApi.getReport,
    onSuccess: (report) =>
      downloadTextFile(credentialReportFileName(report.generatedTime), report.content, 'text/csv'),
    onError: (error) => reportError(error, 'Failed to download the credential report'),
  });
  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Credential report" />}>
          Credential report
        </Header>
      }
    >
      <Container>
        <SpaceBetween size="m">
          <Box variant="p">
            Download a report that lists all your account&apos;s users and the status of their
            various credentials, including passwords, access keys, MFA devices, and signing
            certificates. After a report is created, it is stored for up to four hours, and each
            download until then returns the same report.
          </Box>
          {download.data && (
            <Box variant="p" color="text-body-secondary">
              Report generated {formatDateTime(download.data.generatedTime)}
            </Box>
          )}
          <Button variant="primary" loading={download.isPending} onClick={() => download.mutate()}>
            Download credentials report
          </Button>
        </SpaceBetween>
      </Container>
    </ContentLayout>
  );
}
