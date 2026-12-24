import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { saveFailure } from '../../../api/use-loaded-state';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { accessPointNameOf } from '../filters/object-filter';
import { DeleteResourceModal } from '../shared/DeleteResourceModal';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import {
  useDeleteRequestMetricsFilter,
  useCreateRequestMetricsFilter,
  useRequestMetricsFilters,
  type RequestMetricsFilter,
} from './directory-buckets-queries';

// S3's rule for metrics configuration IDs
const FILTER_NAME_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

interface FilterErrors {
  name?: string;
  prefix?: string;
}

function describeScope({ prefix, accessPointArn }: RequestMetricsFilter): string {
  if (accessPointArn) return `Access point ${accessPointNameOf(accessPointArn)}`;
  return prefix === null ? 'Entire bucket' : `Directory ${prefix}`;
}

function filterErrors(
  name: string,
  isLimited: boolean,
  prefix: string,
  takenNames: string[],
): FilterErrors {
  const errors: FilterErrors = {};
  if (!FILTER_NAME_PATTERN.test(name)) {
    errors.name = 'Use 1 to 64 letters, numbers, periods, hyphens and underscores.';
  } else if (takenNames.includes(name)) {
    errors.name = 'Another filter of this bucket has this name.';
  }
  if (isLimited && !prefix) errors.prefix = 'Enter a directory.';
  return errors;
}

function CreateFilterModal({
  bucketName,
  takenNames,
  onDismiss,
}: {
  bucketName: string;
  takenNames: string[];
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const putFilter = useCreateRequestMetricsFilter(bucketName);
  const [name, setName] = useState('');
  const [isLimited, setIsLimited] = useState(false);
  const [prefix, setPrefix] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = filterErrors(name, isLimited, prefix, takenNames);
  const shown = isSubmitted ? errors : {};

  function submit(): void {
    setIsSubmitted(true);
    if (Object.keys(errors).length > 0) return;
    putFilter.mutate(
      { name, prefix: isLimited ? prefix : null },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created filter "${name}"` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      size="large"
      header="Create filter"
      saveLabel="Create filter"
      error={saveFailure(putFilter.error, 'Failed to create filter')}
      saving={putFilter.isPending}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField
          label="Filter name"
          constraintText="Up to 64 letters, numbers, periods, hyphens and underscores."
          errorText={shown.name}
        >
          <Input value={name} onChange={({ detail }) => setName(detail.value)} />
        </FormField>
        <FormField label="Filter scope">
          <RadioGroup
            value={isLimited ? 'directory' : 'all'}
            onChange={({ detail }) => setIsLimited(detail.value === 'directory')}
            items={[
              { value: 'all', label: 'This filter applies to all objects in the bucket' },
              { value: 'directory', label: 'Limit the scope of this filter using a directory' },
            ]}
          />
        </FormField>
        {isLimited && (
          <FormField label="Directory" errorText={shown.prefix}>
            <Input
              value={prefix}
              placeholder="logs/"
              onChange={({ detail }) => setPrefix(detail.value)}
            />
          </FormField>
        )}
      </SpaceBetween>
    </FormModal>
  );
}

export function RequestMetricsTab({ bucketName }: { bucketName: string }) {
  const query = useRequestMetricsFilters(bucketName);
  const deleteFilter = useDeleteRequestMetricsFilter(bucketName);
  const [isCreating, setIsCreating] = useState(false);
  const [deletedName, setDeletedName] = useState<string | null>(null);
  const filters = query.data ?? [];

  function openDelete(name: string): void {
    // Otherwise the dialog opens with the error of the last try
    deleteFilter.reset();
    setDeletedName(name);
  }

  function renderActions(selected: RequestMetricsFilter | undefined) {
    return (
      <SpaceBetween direction="horizontal" size="xs">
        <Button disabled={!selected} onClick={() => selected && openDelete(selected.name)}>
          Delete
        </Button>
        <Button variant="primary" onClick={() => setIsCreating(true)}>
          Create filter
        </Button>
      </SpaceBetween>
    );
  }

  return (
    <>
      <S3ResourceTable
        title="Request metrics"
        resourceLabel="filters"
        description="Filters choose the requests that S3 reports as CloudWatch request metrics: for the whole bucket or one directory."
        query={query}
        itemKey={(filter) => filter.name}
        filterPlaceholder="Find filters by name"
        emptyDescription="There are no request metrics filters for this bucket."
        emptyAction={<Button onClick={() => setIsCreating(true)}>Create filter</Button>}
        defaultSortingField="name"
        renderActions={renderActions}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Filter name',
            cell: ({ name }) => name,
            sortingField: 'name',
            isRowHeader: true,
          },
          {
            id: 'scope',
            header: 'Filter scope',
            cell: describeScope,
          },
        ]}
      />
      {isCreating && (
        <CreateFilterModal
          bucketName={bucketName}
          takenNames={filters.map((filter) => filter.name)}
          onDismiss={() => setIsCreating(false)}
        />
      )}
      {deletedName !== null && (
        <DeleteResourceModal
          resourceType="filter"
          resourceName={deletedName}
          mutation={deleteFilter}
          input={deletedName}
          onDismiss={() => setDeletedName(null)}
        >
          S3 stops reporting request metrics for this filter.
        </DeleteResourceModal>
      )}
    </>
  );
}
