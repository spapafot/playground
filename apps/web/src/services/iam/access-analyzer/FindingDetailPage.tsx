import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { EMPTY_VALUE } from '../../../config';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatIamDate } from '../iam-format';
import { iamPaths } from '../iam-paths';
import type { Finding } from './access-analyzer-api';
import {
  formatActions,
  formatCondition,
  formatPrincipal,
  formatSources,
} from './access-analyzer-format';
import { useFinding, useRescanFinding } from './access-analyzer-queries';
import { FindingStatus } from './FindingStatus';

function FindingPage({ analyzerName, finding }: { analyzerName: string; finding: Finding }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const rescan = useRescanFinding(analyzerName);

  function rescanResource(): void {
    rescan.mutate(finding.id, {
      onSuccess: () =>
        notify({
          type: 'success',
          content: `The resource of finding ${finding.id} was analyzed again.`,
        }),
      onError: (error) => reportError(error, 'Failed to rescan the resource'),
    });
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <Button loading={rescan.isPending} onClick={rescanResource}>
              Rescan
            </Button>
          }
        >
          {finding.id}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Finding details</Header>}>
          <KeyValuePairs
            columns={3}
            items={[
              {
                label: 'Resource',
                value: <CopyableValue label="Resource" value={finding.resource} />,
              },
              { label: 'Resource type', value: finding.resourceType },
              { label: 'Resource owner account', value: finding.resourceOwnerAccount },
              { label: 'External principal', value: formatPrincipal(finding.principal) },
              { label: 'Condition', value: formatCondition(finding.condition) },
              { label: 'Actions', value: formatActions(finding) },
              { label: 'Shared through', value: formatSources(finding.sources) },
              { label: 'Public access', value: finding.isPublic ? 'Yes' : 'No' },
              { label: 'Status', value: <FindingStatus status={finding.status} /> },
              {
                label: 'Analyzer',
                value: (
                  <RouterLink href={iamPaths.analyzer(analyzerName)}>{analyzerName}</RouterLink>
                ),
              },
              { label: 'Created', value: formatIamDate(finding.createdAt) },
              { label: 'Updated', value: formatIamDate(finding.updatedAt) },
              { label: 'Last analyzed', value: formatIamDate(finding.analyzedAt) },
              { label: 'Error', value: finding.error ?? EMPTY_VALUE },
            ]}
          />
        </Container>
      </SpaceBetween>
    </ContentLayout>
  );
}

/** Built without a capture. */
export function FindingDetailPage() {
  const { analyzer = '', id = '' } = useParams();
  const { data: finding, error, isPending, refetch } = useFinding(analyzer, id);
  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Finding not found"
        message={`The finding ${id} does not exist in analyzer ${analyzer}.`}
        backHref={iamPaths.analyzerFindings(analyzer)}
        backText="Go to Resource analysis"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="finding" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading finding" />;
  return <FindingPage analyzerName={analyzer} finding={finding} />;
}
