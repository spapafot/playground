import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { isChangedSinceOpened } from '../../../api/client';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { cloudFrontApi } from '../cloudfront-api';
import { behaviorLabel, orEmpty, VIEWER_PROTOCOL_LABELS } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import { useDistribution, useDistributionChange } from '../cloudfront-queries';
import type { Behavior, DistributionDetail } from '../cloudfront-types';
import { usePolicyName } from './PolicySelect';

const DEFAULT_KEY = '';

interface BehaviorRow extends Behavior {
  /** From 0, as in the console. */
  precedence: number;
}

function patternsOf(behaviors: readonly Behavior[]): string[] {
  return behaviors.flatMap(({ pathPattern }) => pathPattern ?? []);
}

/** The behaviors in the order that the user made, with those that it lacks before the default one. */
function toRows(behaviors: readonly Behavior[], order: readonly string[] | null): BehaviorRow[] {
  const placeOf = ({ pathPattern }: Behavior) => {
    if (pathPattern === null) return behaviors.length + 1;
    const place = order?.indexOf(pathPattern) ?? -1;
    return place === -1 ? behaviors.length : place;
  };
  const ordered = [...behaviors];
  if (order) ordered.sort((first, second) => placeOf(first) - placeOf(second));
  return ordered.map((behavior, precedence) => ({ ...behavior, precedence }));
}

export interface BehaviorsTabProps {
  distribution: DistributionDetail;
  /** The new order that isn't saved yet. The page has it, to ask before it is lost. */
  order: string[] | null;
  onOrderChange: (order: string[] | null) => void;
  /** Does what loses the new order, after a question when there is one. */
  leave: (action: () => void) => void;
}

export function BehaviorsTab({ distribution, order, onOrderChange, leave }: BehaviorsTabProps) {
  const { id, behaviors } = distribution;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const policyName = usePolicyName();
  const query = useDistribution(id);
  const deletion = useDistributionChange((pathPattern: string) =>
    cloudFrontApi.deleteBehavior(id, pathPattern),
  );
  const saveOrder = useDistributionChange((change: { pathPatterns: string[]; loaded: string[] }) =>
    cloudFrontApi.reorderBehaviors(id, change),
  );
  const [toDelete, setToDelete] = useState<string | null>(null);
  const rows = toRows(behaviors, order);
  const patterns = patternsOf(rows);

  function move(row: BehaviorRow, step: -1 | 1): void {
    const moved = patterns.filter((_pattern, place) => place !== row.precedence);
    moved.splice(row.precedence + step, 0, ...patterns.slice(row.precedence, row.precedence + 1));
    onOrderChange(moved.join('\n') === patternsOf(behaviors).join('\n') ? null : moved);
  }

  function save(): void {
    saveOrder.mutate(
      { pathPatterns: patterns, loaded: patternsOf(behaviors) },
      {
        onSuccess: () => {
          onOrderChange(null);
          notify({ type: 'success', content: 'The order of the behaviors was saved.' });
        },
        onError: (error) =>
          reportError(
            error,
            isChangedSinceOpened(error)
              ? 'The behaviors were changed elsewhere. Check the order and save it again.'
              : 'Failed to save the order of the behaviors',
          ),
      },
    );
  }

  const columns: TableProps.ColumnDefinition<BehaviorRow>[] = [
    {
      id: 'precedence',
      header: 'Precedence',
      cell: ({ precedence }) => precedence,
      minWidth: 130,
    },
    {
      id: 'pattern',
      header: 'Path pattern',
      cell: ({ pathPattern }) => behaviorLabel(pathPattern),
      isRowHeader: true,
      minWidth: 140,
    },
    {
      id: 'origin',
      header: 'Origin or origin group',
      cell: ({ targetOriginId }) => targetOriginId,
      minWidth: 160,
    },
    {
      id: 'viewerProtocol',
      header: 'Viewer protocol policy',
      cell: ({ viewerProtocolPolicy }) =>
        VIEWER_PROTOCOL_LABELS[viewerProtocolPolicy] ?? viewerProtocolPolicy,
    },
    {
      id: 'cachePolicy',
      header: 'Cache policy name',
      cell: ({ cachePolicyId }) => orEmpty(policyName('cachePolicies', cachePolicyId)),
    },
    {
      id: 'originRequestPolicy',
      header: 'Origin request policy name',
      cell: ({ originRequestPolicyId }) =>
        orEmpty(policyName('originRequestPolicies', originRequestPolicyId)),
    },
    {
      id: 'responseHeadersPolicy',
      header: 'Response headers policy name',
      cell: ({ responseHeadersPolicyId }) =>
        orEmpty(policyName('responseHeadersPolicies', responseHeadersPolicyId)),
    },
  ];

  return (
    <>
      <ResourceTable
        variant="container"
        title="Behaviors"
        info={<InfoLink topic="Behaviors" />}
        query={{ ...query, data: rows }}
        columnDefinitions={columns}
        getKey={({ pathPattern }) => pathPattern ?? DEFAULT_KEY}
        getName={({ pathPattern }) => behaviorLabel(pathPattern)}
        getSearchTexts={(row) => [
          behaviorLabel(row.pathPattern),
          row.targetOriginId,
          VIEWER_PROTOCOL_LABELS[row.viewerProtocolPolicy] ?? '',
          policyName('cachePolicies', row.cachePolicyId) ?? '',
        ]}
        isSelectable
        renderActions={(selected) => {
          const isMovable = selected !== undefined && selected.pathPattern !== null;
          return (
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={!isMovable || selected.precedence === 0}
                onClick={() => selected && move(selected, -1)}
              >
                Move up
              </Button>
              <Button
                disabled={!isMovable || selected.precedence === patterns.length - 1}
                onClick={() => selected && move(selected, 1)}
              >
                Move down
              </Button>
              <Button disabled={order === null} loading={saveOrder.isPending} onClick={save}>
                Save
              </Button>
              <Button
                disabled={!selected}
                onClick={() =>
                  selected &&
                  leave(() => navigate(cloudFrontPaths.editBehavior(id, selected.pathPattern)))
                }
              >
                Edit
              </Button>
              <Button
                disabled={!isMovable}
                disabledReason={
                  selected && !isMovable ? "The default behavior can't be deleted." : undefined
                }
                onClick={() => selected?.pathPattern && setToDelete(selected.pathPattern)}
              >
                Delete
              </Button>
              <Button
                variant="primary"
                onClick={() => leave(() => navigate(cloudFrontPaths.createBehavior(id)))}
              >
                Create behavior
              </Button>
            </SpaceBetween>
          );
        }}
        emptyTitle="No behaviors"
        emptyDescription="You don't have any behaviors."
      />
      {toDelete !== null && (
        <DeleteResourceModal
          resourceType="behavior"
          name={toDelete}
          deletion={deletion}
          variables={toDelete}
          onDismiss={() => setToDelete(null)}
        />
      )}
    </>
  );
}
