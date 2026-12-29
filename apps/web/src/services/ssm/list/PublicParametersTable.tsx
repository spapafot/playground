import type { TableProps } from '@cloudscape-design/components/table';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatGmt } from '../ssm-format';
import { PUBLIC_SERVICE_SEARCH_PARAM, ssmPaths } from '../ssm-paths';
import { usePublicParameters, usePublicServices } from '../ssm-queries';
import type { ParameterSummary } from '../ssm-types';

const COLUMNS: TableProps.ColumnDefinition<ParameterSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ name }) => <RouterLink href={ssmPaths.parameter(name)}>{name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
    width: 640,
  },
  {
    id: 'type',
    header: 'Type',
    cell: ({ type }) => type ?? EMPTY_VALUE,
    sortingField: 'type',
    width: 130,
  },
  {
    id: 'dataType',
    header: 'Data type',
    cell: ({ dataType }) => dataType ?? EMPTY_VALUE,
    sortingField: 'dataType',
    width: 160,
  },
  {
    id: 'lastModified',
    header: 'Last modified',
    cell: ({ lastModifiedDate }) => formatGmt(lastModifiedDate),
    sortingField: 'lastModifiedDate',
    width: 280,
  },
];

/** Built without a capture. The chosen service is in the URL, so Back returns to its rows. */
export function PublicParametersTable() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const services = usePublicServices();
  const requestedService = searchParams.get(PUBLIC_SERVICE_SEARCH_PARAM);
  const service = services.data?.find((name) => name === requestedService) ?? null;
  const parameters = usePublicParameters(service);

  return (
    <SpaceBetween size="l">
      {services.error && (
        <ResourceErrorAlert
          error={services.error}
          resourceLabel="services"
          onRetry={() => void services.refetch()}
        />
      )}
      <FormField
        label="Select a service"
        description="AWS services publish these parameters. You can read them, but not change them."
      >
        <Select
          selectedOption={service === null ? null : { value: service, label: service }}
          options={(services.data ?? []).map((name) => ({ value: name, label: name }))}
          placeholder="Choose a service"
          filteringType="auto"
          filteringAriaLabel="Find a service"
          statusType={services.isPending ? 'loading' : 'finished'}
          loadingText="Loading services"
          onChange={({ detail }) =>
            navigate(ssmPaths.publicService(detail.selectedOption.value ?? ''), { replace: true })
          }
        />
      </FormField>
      {service !== null && (
        <ResourceTable
          // Another service starts without the last one's search and page
          key={service}
          title="Public parameters"
          variant="container"
          query={parameters}
          columnDefinitions={COLUMNS}
          getKey={({ name }) => name}
          getName={({ name }) => name}
          getSearchTexts={({ name, description }) => [name, description]}
          emptyTitle="No public parameters"
          emptyDescription="This service has no public parameters."
        />
      )}
    </SpaceBetween>
  );
}
