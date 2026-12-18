import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { QueryGate } from '../components/QueryGate';
import { buildS3Uri, formatBytes } from '../s3-format';
import { s3Paths } from '../s3-paths';
import { s3QueryKeys } from '../s3-queries';
import { objectActionsApi, toActionTargets, type TotalSize } from './object-actions-api';
import { ObjectActionPage, type ObjectSelection } from './ObjectActionPage';
import { SpecifiedObjectsTable } from './SpecifiedObjectsTable';

const SUMMARY_COLUMNS = 3;

function TotalSizeSummary({ bucketName, prefix, rows, returnPath }: ObjectSelection) {
  const navigate = useNavigate();
  const targets = toActionTargets(rows);
  const query = useQuery<TotalSize, ApiError>({
    queryKey: [...s3QueryKeys.objects(bucketName), 'total-size', targets],
    queryFn: () => objectActionsApi.getTotalSize(bucketName, targets),
  });

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Calculate total size" />}
          actions={
            <Button variant="primary" onClick={() => navigate(returnPath)}>
              Close
            </Button>
          }
        >
          Calculate total size
        </Header>
      }
    >
      <SpaceBetween size="l">
        <QueryGate query={query} resourceLabel="total size">
          {({ objectCount, totalSize }) => (
            <Container header={<Header variant="h2">Summary</Header>}>
              <KeyValuePairs
                columns={SUMMARY_COLUMNS}
                items={[
                  {
                    label: 'Source',
                    value: (
                      <RouterLink href={s3Paths.folder(bucketName, prefix)}>
                        {buildS3Uri(bucketName, prefix)}
                      </RouterLink>
                    ),
                  },
                  { label: 'Total number of objects', value: objectCount },
                  { label: 'Total size', value: formatBytes(totalSize) },
                ]}
              />
            </Container>
          )}
        </QueryGate>
        <SpecifiedObjectsTable bucketName={bucketName} rows={rows} />
      </SpaceBetween>
    </ContentLayout>
  );
}

export function CalculateSizePage() {
  return <ObjectActionPage>{(selection) => <TotalSizeSummary {...selection} />}</ObjectActionPage>;
}
