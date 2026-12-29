import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useSearchParams } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { cloudformationPaths, EXPORT_SEARCH_PARAM, nameFromId } from '../cloudformation-paths';
import { useExports, useImports } from '../cloudformation-queries';
import { ListTable } from '../components/ListTable';

/** ListImports knows only the names of the stacks. The page of a stack takes a name too. */
function ImportsTable({ exportName }: { exportName: string }) {
  const { data, error, isPending, isFetching, refetch } = useImports(exportName);
  return (
    <ListTable
      title={`Stacks that import ${exportName}`}
      label="importing stacks"
      description="CloudFormation does not delete or change the export while one of these stacks uses it."
      source={{
        data: data?.map((name) => ({ name })),
        error,
        isPending,
        isFetching,
        refetch,
      }}
      columns={[
        {
          id: 'name',
          header: 'Stack name',
          cell: ({ name }) => (
            <RouterLink href={cloudformationPaths.stack(name)}>{name}</RouterLink>
          ),
          sortingField: 'name',
          isRowHeader: true,
        },
      ]}
      getKey={({ name }) => name}
      getSearchTexts={({ name }) => [name]}
      searchPlaceholder="Search importing stacks"
      emptyTitle="No imports"
      emptyDescription="No stack imports this output"
      hidesPreferences
    />
  );
}

export function ExportsPage() {
  const query = useExports();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedName = searchParams.get(EXPORT_SEARCH_PARAM);
  const selected = query.data?.find(({ name }) => name === selectedName);

  return (
    <SpaceBetween size="l">
      <ListTable
        title="Exports"
        label="exports"
        headingTag="h1"
        description="Outputs that stacks export, so that other stacks of the account can import them with Fn::ImportValue. Choose an export to see the stacks that import it."
        source={query}
        columns={[
          {
            id: 'name',
            header: 'Export name',
            cell: ({ name }) => name,
            sortingField: 'name',
            isRowHeader: true,
            width: 300,
          },
          {
            id: 'value',
            header: 'Export value',
            cell: ({ value }) => value ?? EMPTY_VALUE,
            sortingField: 'value',
            width: 480,
          },
          {
            id: 'stack',
            header: 'Exporting stack',
            cell: ({ stackId }) => (
              <RouterLink href={cloudformationPaths.stack(stackId)}>
                {nameFromId(stackId)}
              </RouterLink>
            ),
            sortingField: 'stackId',
            width: 300,
          },
        ]}
        getKey={({ name }) => name}
        getSearchTexts={({ name, value, stackId }) => [name, value, nameFromId(stackId)]}
        searchPlaceholder="Search exports"
        emptyTitle="No exports"
        emptyDescription="No exports to display"
        selection={{
          selectedKey: selectedName,
          onSelect: (name) => setSearchParams({ [EXPORT_SEARCH_PARAM]: name }, { replace: true }),
        }}
      />
      {selected ? (
        <ImportsTable key={selected.name} exportName={selected.name} />
      ) : (
        query.isSuccess &&
        selectedName !== null && (
          <Box color="text-body-secondary">
            There is no export {selectedName}. Its stack can have been deleted or updated.
          </Box>
        )
      )}
    </SpaceBetween>
  );
}
