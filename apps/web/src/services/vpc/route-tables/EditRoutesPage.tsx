import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Autosuggest, { type AutosuggestProps } from '@cloudscape-design/components/autosuggest';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { isSameValue } from '../components/changed-values';
import { useFormFlash } from '../../../shell/use-form-flash';
import { isMissingResource } from '../components/missing-resource';
import { formatYesNo } from '../vpc-format';
import { vpcPaths } from '../vpc-paths';
import type { PrefixListSummary } from '../prefix-lists/prefix-lists-api';
import { usePrefixLists } from '../prefix-lists/prefix-lists-queries';
import { RouteDestination, RouteStatus, RouteTarget } from './route-display';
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

/** The blocks for all traffic and the prefix lists; a route cannot use a list of AWS. */
function toDestinationOptions(prefixLists: readonly PrefixListSummary[]): AutosuggestProps.Options {
  const ownLists = prefixLists.filter((list) => !list.isAwsManaged);
  return [
    { value: '0.0.0.0/0', description: 'All IPv4 traffic' },
    { value: '::/0', description: 'All IPv6 traffic' },
    ...ownLists.map((list) => ({
      value: list.prefixListId,
      description: list.name ?? undefined,
    })),
  ];
}

function RoutesForm({ routeTable }: { routeTable: RouteTableDetail }) {
  const navigate = useNavigate();
  const flash = useFormFlash(`vpc-edit-routes-${routeTable.routeTableId}`);
  const targets = useRouteTargets(routeTable.routeTableId);
  const save = useSaveRoutes(routeTable.routeTableId);
  const [savedDrafts] = useState(() => routeTable.routes.map(toRouteDraft));
  const [drafts, setDrafts] = useState<RouteDraft[]>(savedDrafts);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateRouteDrafts(drafts);
  const detailsPath = vpcPaths.routeTable(routeTable.routeTableId);
  const targetStatus = lookupStatusProps(targets, 'Loading targets');
  const prefixLists = usePrefixLists();
  const destinationOptions = toDestinationOptions(prefixLists.data ?? []);

  function update(key: number, changes: Partial<RouteDraft>): void {
    setDrafts((current) =>
      current.map((draft) => (draft.key === key ? { ...draft, ...changes } : draft)),
    );
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasRouteErrors(errors)) return;
    const input = { routes: toRouteInputs(drafts), previousRoutes: toRouteInputs(savedDrafts) };
    if (isSameValue(input.routes, input.previousRoutes)) {
      navigate(detailsPath);
      return;
    }
    save.mutate(input, {
      onSuccess: () => {
        flash.reportSuccess(`Updated routes for ${routeTable.routeTableId} successfully.`);
        navigate(detailsPath);
      },
      onError: (error) => flash.reportFailure(error, 'Failed to update routes'),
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
                  draft.readOnly && draft.savedRoute ? (
                    <Box>
                      <RouteDestination route={draft.savedRoute} />
                    </Box>
                  ) : (
                    <Autosuggest
                      ariaLabel={`Route ${index + 1} destination`}
                      // Without this the column's label replaces the name of the row's field
                      ariaLabelledby=""
                      value={draft.destination}
                      placeholder="0.0.0.0/0"
                      options={destinationOptions}
                      enteredTextLabel={(value) => `Use "${value}"`}
                      onChange={({ detail }) => update(draft.key, { destination: detail.value })}
                      {...lookupStatusProps(prefixLists, 'Loading prefix lists')}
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
 * Edit routes. The local route, propagated routes and those of a gateway endpoint are read-only; the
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
