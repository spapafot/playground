import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { ResourceTable } from '../../../../components/ResourceTable';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { StatusCell } from '../../components/StatusCell';
import { useModelNames } from '../components/use-model-names';
import type { ModelNames } from '../inference-format';
import { inferencePaths } from '../inference-paths';
import { useProvisionedThroughputs } from '../inference-queries';
import type { ProvisionedThroughput } from '../inference-types';
import { DeleteThroughputModal } from './DeleteThroughputModal';
import { ThroughputModelLink } from './ThroughputModelLink';
import { commitmentTermLabel, countByState, throughputStatus } from './throughput-format';

const TITLE = 'Provisioned Throughput';
const PURCHASE_LABEL = 'Purchase Provisioned Throughput';

function columns(names: ModelNames): TableProps.ColumnDefinition<ProvisionedThroughput>[] {
  return [
    {
      id: 'name',
      header: 'Name',
      cell: ({ arn, name }) => (
        <RouterLink href={inferencePaths.throughput(arn)}>{name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: ({ status }) => <StatusCell status={throughputStatus(status)} />,
      sortingField: 'status',
    },
    {
      id: 'model',
      header: 'Model',
      cell: ({ modelArn }) => <ThroughputModelLink modelArn={modelArn} names={names} />,
    },
    {
      id: 'modelUnits',
      header: 'Model units',
      cell: ({ modelUnits }) => modelUnits,
      sortingField: 'modelUnits',
    },
    {
      id: 'commitmentTerm',
      header: 'Commitment term',
      cell: ({ commitmentTerm }) => commitmentTermLabel(commitmentTerm),
    },
    {
      id: 'createdAt',
      header: 'Creation time',
      cell: ({ createdAt }) => formatDateTime(createdAt),
      sortingField: 'createdAt',
    },
    {
      id: 'commitmentEndsAt',
      header: 'End time',
      cell: ({ commitmentEndsAt }) => formatDateTime(commitmentEndsAt),
      sortingField: 'commitmentEndsAt',
    },
  ];
}

function Overview({ throughputs }: { throughputs: readonly ProvisionedThroughput[] | undefined }) {
  return (
    <Container header={<Header variant="h2">Overview</Header>}>
      <ColumnLayout columns={4} variant="text-grid">
        {countByState(throughputs ?? []).map(({ label, count }) => (
          <div key={label}>
            <Box variant="awsui-key-label">{label}</Box>
            <Box fontSize="display-l" fontWeight="bold">
              {throughputs ? count : EMPTY_VALUE}
            </Box>
          </div>
        ))}
      </ColumnLayout>
    </Container>
  );
}

/** 17-provisioned-throughput.html. "Edit" is left out: the emulator can't change one. */
export function ProvisionedThroughputPage() {
  const navigate = useNavigate();
  const query = useProvisionedThroughputs();
  const names = useModelNames();
  const [deletingThroughput, setDeletingThroughput] = useState<ProvisionedThroughput | null>(null);
  const columnDefinitions = useMemo(() => columns(names), [names]);
  const goToPurchase = () => navigate(inferencePaths.purchaseThroughput);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic={TITLE} />}
          description="Provisioned Throughput allows you to have dedicated capacity to deploy your models."
        >
          {TITLE}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Overview throughputs={query.data} />
        <ResourceTable
          title={TITLE}
          resourceLabel={TITLE}
          description={TITLE}
          variant="container"
          query={query}
          columnDefinitions={columnDefinitions}
          getKey={({ arn }) => arn}
          getName={({ name }) => name}
          getSearchTexts={({ name, modelArn }) => [name, modelArn, names.modelName(modelArn)]}
          defaultSorting={{ columnId: 'createdAt', isDescending: true }}
          emptyTitle="No Provisioned Throughput"
          emptyDescription="There are currently no resources."
          emptyAction={<Button onClick={goToPurchase}>{PURCHASE_LABEL}</Button>}
          isSelectable
          renderActions={(selected) => (
            <SpaceBetween direction="horizontal" size="xs">
              <ButtonDropdown
                items={[{ id: 'delete', text: 'Delete' }]}
                disabled={!selected}
                onItemClick={() => selected && setDeletingThroughput(selected)}
              >
                Actions
              </ButtonDropdown>
              <Button variant="primary" onClick={goToPurchase}>
                {PURCHASE_LABEL}
              </Button>
            </SpaceBetween>
          )}
        />
      </SpaceBetween>
      {deletingThroughput && (
        <DeleteThroughputModal
          throughput={deletingThroughput}
          onDismiss={() => setDeletingThroughput(null)}
          onDeleted={() => setDeletingThroughput(null)}
        />
      )}
    </ContentLayout>
  );
}
