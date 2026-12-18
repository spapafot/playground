import { ResourceTable } from '../../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../../config';
import { useLogDataSources } from '../log-group/settings/log-settings-queries';
import type { DataSourceSummary } from '../log-group/settings/log-settings-types';

function sourceKey(source: DataSourceSummary): string {
  return `${source.name}|${source.type}|${source.format ?? ''}`;
}

/** Built without a capture: the log groups counted by the data source that sends to them. */
export function DataSourcesTab() {
  const query = useLogDataSources();
  return (
    <ResourceTable<DataSourceSummary>
      title="Data sources"
      variant="container"
      query={query}
      description="The services and formats that send logs to your log groups."
      getKey={sourceKey}
      getName={(source) => source.name}
      getSearchTexts={(source) => [source.name, source.type, source.format ?? '']}
      emptyTitle="No data sources"
      emptyDescription="Log groups appear here once they receive logs."
      columnDefinitions={[
        {
          id: 'name',
          header: 'Data source',
          cell: (source) => source.name || EMPTY_VALUE,
          sortingField: 'name',
        },
        { id: 'type', header: 'Type', cell: (source) => source.type || EMPTY_VALUE },
        { id: 'format', header: 'Format', cell: (source) => source.format ?? EMPTY_VALUE },
        {
          id: 'count',
          header: 'Log groups',
          cell: (source) => source.logGroupCount,
          sortingField: 'logGroupCount',
        },
      ]}
    />
  );
}
