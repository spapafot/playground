import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { isMissingResource } from '../components/missing-resource';
import { formatYesNo } from '../vpc-format';
import { vpcPaths } from '../vpc-paths';
import { RouteStatus, RouteTarget } from './route-display';
import {
  hasRouteErrors,
  newRouteDraft,
  TARGET_TYPE_OPTIONS,
  targetOptionsFor,
  toRouteDraft,
  toRouteInputs,
  validateRouteDrafts,
  type RouteDraft,
} from './route-drafts';
import type { EditableTargetType, RouteTableDetail } from './route-table-types';
import { useRouteTable, useRouteTargets, useSaveRoutes } from './route-tables-queries';

// EC2's default quota of routes per route table
const MAX_ROUTES = 50;

function RoutesForm({ routeTable }: { routeTable: RouteTableDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const targets = useRouteTargets(routeTable.routeTableId);
  const save = useSaveRoutes(routeTable.routeTableId);
  const [drafts, setDrafts] = useState<RouteDraft[]>(() => routeTable.routes.map(toRouteDraft));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateRouteDrafts(drafts);
  const detailsPath = vpcPaths.routeTable(routeTable.routeTableId);
  const targetStatus = lookupStatusProps(targets, 'Loading targets');

  function update(key: number, changes: Partial<RouteDraft>): void {
    setDrafts((current) =>
      current.map((draft) => (draft.key === key ? { ...draft, ...changes } : draft)),
    );
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasRouteErrors(errors)) return;
    save.mutate(toRouteInputs(drafts), {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Updated routes for ${routeTable.routeTableId} successfully.`,
        });
        navigate(detailsPath);
      },
      onError: (error) => reportError(error, 'Failed to update routes'),
    });
  }

  function targetControl(draft: RouteDraft, position: number) {
    if (draft.readOnly && draft.savedRoute) return <RouteTarget route={draft.savedRoute} />;
    const typeOptions: SelectProps.Option[] = TARGET_TYPE_OPTIONS.map((option) => ({ ...option }));
    const targetOptions: SelectProps.Option[] = targetOptionsFor(
      targets.data,
      draft.targetType,
      draft.targetId,
    ).map((target) => ({
      value: target.id,
      label: target.id,
      description: target.name ?? undefined,
      tags: target.state ? [target.state] : undefined,
    }));
    const rowErrors = hasSubmitted ? errors[position - 1] : undefined;
    return (
      <SpaceBetween size="xs">
        <Select
          ariaLabel={`Route ${position} target type`}
          placeholder="Choose a target type"
          invalid={rowErrors?.targetType !== undefined}
          options={typeOptions}
          selectedOption={typeOptions.find((option) => option.value === draft.targetType) ?? null}
          onChange={({ detail }) =>
            update(draft.key, {
              targetType: detail.selectedOption.value as EditableTargetType,
              targetId: null,
            })
          }
        />
        <Select
          ariaLabel={`Route ${position} target`}
          placeholder="Choose a target"
          filteringType="auto"
          disabled={!draft.targetType}
          invalid={rowErrors?.targetId !== undefined}
          empty="No resources of this type in the VPC"
          options={targetOptions}
          selectedOption={targetOptions.find((option) => option.value === draft.targetId) ?? null}
          onChange={({ detail }) =>
            update(draft.key, { targetId: detail.selectedOption.value ?? null })
          }
          {...targetStatus}
        />
      </SpaceBetween>
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Edit routes</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={save.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <Container>
          <AttributeEditor
            items={drafts}
            addButtonText="Add route"
            removeButtonText="Remove"
            disableAddButton={drafts.length >= MAX_ROUTES}
            isItemRemovable={(draft) => !draft.readOnly}
            onAddButtonClick={() => setDrafts((current) => [...current, newRouteDraft()])}
            onRemoveButtonClick={({ detail }) =>
              setDrafts((current) => current.filter((_draft, index) => index !== detail.itemIndex))
            }
            empty="This route table has no routes."
            definition={[
              {
                label: 'Destination',
                control: (draft, index) =>
                  draft.readOnly ? (
                    <Box>{draft.destination}</Box>
                  ) : (
                    <Input
                      ariaLabel={`Route ${index + 1} destination`}
                      value={draft.destination}
                      placeholder="0.0.0.0/0"
                      onChange={({ detail }) => update(draft.key, { destination: detail.value })}
                    />
                  ),
                errorText: (_draft, index) =>
                  hasSubmitted ? errors[index]?.destination : undefined,
              },
              {
                label: 'Target',
                control: (draft, index) => targetControl(draft, index + 1),
                errorText: (_draft, index) =>
                  hasSubmitted ? (errors[index]?.targetType ?? errors[index]?.targetId) : undefined,
              },
              {
                label: 'Status',
                control: (draft) => <RouteStatus state={draft.state} />,
              },
              {
                label: 'Propagated',
                control: (draft) => formatYesNo(draft.propagated),
              },
            ]}
          />
        </Container>
      </Form>
    </form>
  );
}

/**
 * Edit routes. The local route and the routes a gateway endpoint manages are read-only; the
 * API diffs the editable rows against the table (DeleteRoute, ReplaceRoute, CreateRoute).
 */
export function EditRoutesPage() {
  const { routeTableId = '' } = useParams();
  const { data, error, isPending, refetch } = useRouteTable(routeTableId);

  if (isMissingResource(error)) {
    return (
      <NotFoundState
        title="Route table not found"
        message={`The route table ${routeTableId} does not exist in this Region.`}
        backHref={vpcPaths.routeTables}
        backText="Back to Route tables"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="route table"
        onRetry={() => void refetch()}
      />
    );
  }
  if (isPending) return <LoadingState text="Loading route table" />;
  return <RoutesForm routeTable={data} />;
}
