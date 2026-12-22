import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { lambdaPaths } from '../lambda-paths';
import { useFunctionLayers, type FunctionLayerDetail } from './layers-api';
import { formatArchitectures, formatRuntimes } from './LayerListPage';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<FunctionLayerDetail>[] = [
  { id: 'mergeOrder', header: 'Merge order', cell: (item) => item.mergeOrder },
  {
    id: 'name',
    header: 'Name',
    cell: ({ layerName, version }) => (
      <RouterLink href={lambdaPaths.layerVersion(layerName, version)}>{layerName}</RouterLink>
    ),
    isRowHeader: true,
  },
  { id: 'version', header: 'Layer version', cell: (item) => item.version },
  {
    id: 'runtimes',
    header: 'Compatible runtimes',
    cell: (item) => formatRuntimes(item.compatibleRuntimes),
  },
  {
    id: 'architectures',
    header: 'Compatible architectures',
    cell: (item) => formatArchitectures(item.compatibleArchitectures),
  },
  { id: 'arn', header: 'Version ARN', cell: (item) => item.layerVersionArn },
];

interface FunctionLayersContainerProps {
  functionName: string;
  /** A published version: its layers are fixed. */
  qualifier?: string;
}

/** "Layers" on the Code tab. */
export function FunctionLayersContainer({ functionName, qualifier }: FunctionLayersContainerProps) {
  const navigate = useNavigate();
  const { data, error, isPending, isFetching, refetch } = useFunctionLayers(
    functionName,
    qualifier,
  );
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="layers" onRetry={() => void refetch()} />
    );
  }
  return (
    <Table
      items={data ?? []}
      columnDefinitions={COLUMN_DEFINITIONS}
      trackBy="mergeOrder"
      wrapLines
      loading={isPending}
      loadingText="Loading layers"
      ariaLabels={{ tableLabel: 'Layers' }}
      header={
        <Header
          variant="h2"
          counter={`(${data?.length ?? 0})`}
          info={<InfoLink topic="Layers" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh layers"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
              {!qualifier && (
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    ariaLabel="Edit layers"
                    disabled={!data || data.length === 0}
                    onClick={() => navigate(lambdaPaths.editLayers(functionName))}
                  >
                    Edit
                  </Button>
                  <Button onClick={() => navigate(lambdaPaths.addLayer(functionName))}>
                    Add a layer
                  </Button>
                </SpaceBetween>
              )}
            </SpaceBetween>
          }
        >
          Layers
        </Header>
      }
      empty={<EmptyState title="No layers" description="There is no data to display." />}
    />
  );
}
