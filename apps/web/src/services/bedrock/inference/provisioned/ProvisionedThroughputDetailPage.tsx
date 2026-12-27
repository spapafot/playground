import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { formatDateTime } from '../../../../utils/format';
import { isMissingResource } from '../../bedrock-errors';
import { ResourceTags } from '../../components/ResourceTags';
import { StatusCell } from '../../components/StatusCell';
import { ResourceNotFound } from '../components/ResourceNotFound';
import { useModelNames } from '../components/use-model-names';
import { arnResourceId } from '../inference-format';
import { inferencePaths } from '../inference-paths';
import {
  useProvisionedThroughput,
  useProvisionedThroughputTags,
  useSetProvisionedThroughputTags,
} from '../inference-queries';
import type { ProvisionedThroughput } from '../inference-types';
import { DeleteThroughputModal } from './DeleteThroughputModal';
import { NoCapacityAlert } from './NoCapacityAlert';
import { ThroughputModelLink } from './ThroughputModelLink';
import { commitmentTermLabel, throughputStatus } from './throughput-format';

const LABEL = 'Provisioned Throughput';

function ThroughputOverview({ throughput }: { throughput: ProvisionedThroughput }) {
  const names = useModelNames();
  return (
    <Container header={<Header variant="h2">Provisioned Throughput overview</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Name', value: throughput.name },
          { label: 'Status', value: <StatusCell status={throughputStatus(throughput.status)} /> },
          { label: 'ARN', value: <CopyableValue label="ARN" value={throughput.arn} /> },
          {
            label: 'Model',
            value: <ThroughputModelLink modelArn={throughput.modelArn} names={names} />,
          },
          { label: 'Model ID', value: arnResourceId(throughput.modelArn) },
          { label: 'Model units', value: String(throughput.modelUnits) },
          { label: 'Commitment term', value: commitmentTermLabel(throughput.commitmentTerm) },
          { label: 'Creation time', value: formatDateTime(throughput.createdAt) },
          { label: 'End time', value: formatDateTime(throughput.commitmentEndsAt) },
        ]}
      />
    </Container>
  );
}

function ThroughputTags({ arn }: { arn: string }) {
  return (
    <ResourceTags
      query={useProvisionedThroughputTags(arn)}
      mutation={useSetProvisionedThroughputTags(arn)}
      resourceLabel={LABEL}
    />
  );
}

/** Built without a capture. */
export function ProvisionedThroughputDetailPage() {
  const { throughputArn = '' } = useParams();
  const navigate = useNavigate();
  const { data: throughput, error, refetch } = useProvisionedThroughput(throughputArn);
  const [isDeleting, setIsDeleting] = useState(false);

  if (isMissingResource(error)) {
    return (
      <ResourceNotFound
        resourceLabel={LABEL}
        id={arnResourceId(throughputArn)}
        backHref={inferencePaths.throughputs}
        backText="Go to Provisioned Throughput"
      />
    );
  }

  function renderContent() {
    if (throughput) {
      return (
        <SpaceBetween size="l">
          {throughput.failureMessage && (
            <Alert type="error" header="The Provisioned Throughput failed">
              {throughput.failureMessage}
            </Alert>
          )}
          <NoCapacityAlert />
          <ThroughputOverview throughput={throughput} />
          <ThroughputTags arn={throughput.arn} />
        </SpaceBetween>
      );
    }
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel={LABEL} onRetry={() => void refetch()} />
      );
    }
    return <LoadingState text="Loading Provisioned Throughput" />;
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={throughput && <Button onClick={() => setIsDeleting(true)}>Delete</Button>}
        >
          {throughput?.name ?? arnResourceId(throughputArn)}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && throughput && (
        <DeleteThroughputModal
          throughput={throughput}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(inferencePaths.throughputs)}
        />
      )}
    </ContentLayout>
  );
}
