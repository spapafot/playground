import type { TableProps } from '@cloudscape-design/components/table';

import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { ResourceListPage } from '../components/ResourceListPage';
import { formatRelativeTime, runtimeLabel } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { useLayers, type LayerVersion } from './layers-api';

export function formatRuntimes(runtimes: string[] | null): string {
  return runtimes?.map(runtimeLabel).join(', ') || EMPTY_VALUE;
}

export function formatArchitectures(architectures: string[] | null): string {
  return architectures?.join(', ') || EMPTY_VALUE;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<LayerVersion>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ layerName, version }) => (
      <RouterLink href={lambdaPaths.layerVersion(layerName, version)}>{layerName}</RouterLink>
    ),
    sortingField: 'layerName',
    isRowHeader: true,
  },
  { id: 'version', header: 'Version', cell: (item) => item.version, sortingField: 'version' },
  {
    id: 'description',
    header: 'Description',
    cell: (item) => item.description || EMPTY_VALUE,
    sortingField: 'description',
  },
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
  {
    id: 'created',
    header: 'Created',
    cell: (item) => formatRelativeTime(item.createdDate),
    sortingField: 'createdDate',
  },
];

/** Side navigation > Layers. */
export function LayerListPage() {
  return (
    <ResourceListPage
      title="Layers"
      description="A layer is a .zip file with libraries, data or other files that several functions can share. The list shows the latest version of each layer."
      resourceLabel="layers"
      query={useLayers()}
      columns={COLUMN_DEFINITIONS}
      rowId={(item) => item.layerName}
      searchText={(item) =>
        `${item.layerName} ${item.description} ${formatRuntimes(item.compatibleRuntimes)}`
      }
      defaultSortingField="layerName"
      createLabel="Create layer"
      createHref={lambdaPaths.createLayer}
    />
  );
}
