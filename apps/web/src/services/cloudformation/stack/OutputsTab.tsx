import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { cloudformationPaths } from '../cloudformation-paths';
import { useStack } from '../cloudformation-queries';
import type { StackDetail } from '../cloudformation-types';
import { ListTable } from '../components/ListTable';
import { isDeleted } from '../stack-status';

export function OutputsTab({ stack }: { stack: StackDetail }) {
  const { error, isFetching, refetch } = useStack(stack.id);
  const hasExports = !isDeleted(stack);
  return (
    <ListTable
      title="Outputs"
      label="outputs"
      source={{ data: stack.outputs, error, isFetching, refetch }}
      columns={[
        {
          id: 'key',
          header: 'Key',
          cell: ({ key }) => key,
          sortingField: 'key',
          isRowHeader: true,
          width: 200,
        },
        {
          id: 'value',
          header: 'Value',
          cell: ({ value }) => value ?? EMPTY_VALUE,
          sortingField: 'value',
          width: 340,
        },
        {
          id: 'description',
          header: 'Description',
          cell: ({ description }) => description ?? EMPTY_VALUE,
          sortingField: 'description',
          width: 240,
        },
        {
          id: 'exportName',
          header: 'Export name',
          cell: ({ exportName }) => {
            if (!exportName) return EMPTY_VALUE;
            return hasExports ? (
              <RouterLink href={cloudformationPaths.export(exportName)}>{exportName}</RouterLink>
            ) : (
              exportName
            );
          },
          sortingField: 'exportName',
          width: 220,
        },
      ]}
      getKey={({ key }) => key}
      getSearchTexts={({ key, value, description, exportName }) => [
        key,
        value,
        description,
        exportName,
      ]}
      searchPlaceholder="Search outputs"
      emptyTitle="No outputs"
      emptyDescription="No outputs to display"
    />
  );
}
