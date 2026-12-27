import { useCollection } from '@cloudscape-design/collection-hooks';
import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { type ParameterGroupKind, rdsPaths } from '../../rds-paths';
import { matchesCountText, NoMatch, PAGINATION_LABELS } from '../components/table-parts';
import {
  applyMethodFor,
  DEFAULT_GROUP_NOTICE,
  formatValue,
  parameterValueError,
} from '../groups-format';
import { useModifyParameters, useParameterGroup, useParameters } from '../groups-queries';
import type { Parameter, ParameterChange, ParameterGroup } from '../groups-types';
import { matchesParameter, parameterColumns } from './parameter-columns';
import { ParameterGroupNotFound } from './ParameterGroupNotFound';

const PAGE_DESCRIPTION =
  'Edit the values of modifiable parameters. Dynamic parameters apply immediately; static parameters apply after the DB instances that use the group reboot.';

interface ParameterEditorProps {
  group: ParameterGroup;
  parameters: Parameter[];
}

function ParameterEditor({ group, parameters }: ParameterEditorProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const modifyParameters = useModifyParameters();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [wrapLines, setWrapLines] = useState(false);
  // Edited values by parameter name; they survive filtering and paging
  const [edits, setEdits] = useState<ReadonlyMap<string, string>>(new Map());
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const detailsPath = rdsPaths.parameterGroup(group.kind, group.name);

  const changed = parameters.filter((parameter) => {
    const edited = edits.get(parameter.name);
    return edited !== undefined && edited !== (parameter.value ?? '');
  });
  const errors = new Map(
    changed.flatMap((parameter) => {
      const error = parameterValueError(parameter, edits.get(parameter.name) ?? '');
      return error === null ? [] : [[parameter.name, error] as const];
    }),
  );
  const shownErrors = hasSubmitted ? errors : new Map<string, string>();

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(parameters, {
      filtering: {
        filteringFunction: matchesParameter,
        empty: 'No parameters',
        noMatch: <NoMatch resourceLabel="parameters" onClear={() => actions.setFiltering('')} />,
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
    });

  function valueCell(parameter: Parameter) {
    if (!parameter.isModifiable) return formatValue(parameter.value);
    const error = shownErrors.get(parameter.name);
    return (
      <FormField errorText={error} stretch>
        <Input
          ariaLabel={`Value of ${parameter.name}`}
          value={edits.get(parameter.name) ?? parameter.value ?? ''}
          invalid={error !== undefined}
          onChange={({ detail }) =>
            setEdits((current) => new Map(current).set(parameter.name, detail.value))
          }
        />
      </FormField>
    );
  }

  function save(): void {
    setHasSubmitted(true);
    if (errors.size > 0) return;
    const changes: ParameterChange[] = changed.map((parameter) => ({
      name: parameter.name,
      value: edits.get(parameter.name) ?? '',
      applyMethod: applyMethodFor(parameter),
    }));
    modifyParameters.mutate(
      { kind: group.kind, name: group.name, parameters: changes },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully modified ${group.name}.` });
          navigate(detailsPath);
        },
        onError: (error) => reportError(error, `Failed to modify ${group.name}`),
      },
    );
  }

  return (
    <Form
      header={
        <Header variant="h1" description={PAGE_DESCRIPTION}>
          {group.name}
        </Header>
      }
      actions={
        <SpaceBetween direction="horizontal" size="xs">
          <Button variant="link" onClick={() => navigate(detailsPath)}>
            Cancel
          </Button>
          <DoubleClickGuard>
            <Button
              variant="primary"
              disabled={changed.length === 0}
              loading={modifyParameters.isPending}
              onClick={save}
            >
              Save changes
            </Button>
          </DoubleClickGuard>
        </SpaceBetween>
      }
    >
      <SpaceBetween size="l">
        {shownErrors.size > 0 && (
          <Alert type="error" header="Some values are not allowed">
            <ul>
              {[...shownErrors].map(([parameterName, error]) => (
                <li key={parameterName}>
                  {parameterName}: {error}
                </li>
              ))}
            </ul>
          </Alert>
        )}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={parameterColumns(valueCell)}
          variant="container"
          resizableColumns
          wrapLines={wrapLines}
          trackBy="name"
          ariaLabels={{ tableLabel: 'Parameters' }}
          header={
            <Header
              counter={`(${parameters.length})`}
              description={changed.length > 0 ? `${changed.length} changed` : undefined}
            >
              Parameters
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Filter parameters"
              filteringAriaLabel="Filter parameters"
              countText={matchesCountText(filteredItemsCount)}
            />
          }
          pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
          preferences={
            <TablePreferences
              pageSize={pageSize}
              resourceLabel="parameters"
              onPageSizeChange={setPageSize}
              wrapLines={{ value: wrapLines, onChange: setWrapLines }}
            />
          }
        />
      </SpaceBetween>
    </Form>
  );
}

/** Built without a capture: the details page's Parameters table with editable values. */
function EditParametersPage({ kind }: { kind: ParameterGroupKind }) {
  const { name = '' } = useParams();
  const group = useParameterGroup(kind, name);
  const parameters = useParameters(kind, name);

  if (group.isPending || parameters.isPending) return <LoadingState text="Loading parameters" />;
  if (isNotFound(group.error)) return <ParameterGroupNotFound name={name} />;
  const failure = group.isError ? group.error : parameters.isError ? parameters.error : null;
  if (failure) {
    return (
      <ResourceErrorAlert
        error={failure}
        resourceLabel="parameters"
        onRetry={() => {
          void group.refetch();
          void parameters.refetch();
        }}
      />
    );
  }
  if (!group.isSuccess || !parameters.isSuccess) return null;
  if (group.data.isDefault) return <Alert type="info">{DEFAULT_GROUP_NOTICE}</Alert>;
  return <ParameterEditor group={group.data} parameters={parameters.data} />;
}

export function EditInstanceParameterGroupPage() {
  return <EditParametersPage kind="instance" />;
}

export function EditClusterParameterGroupPage() {
  return <EditParametersPage kind="cluster" />;
}
