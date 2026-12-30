import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { isChangedSinceOpened } from '../../../api/client';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { cloudFrontApi } from '../cloudfront-api';
import { behaviorLabel, orEmpty, VIEWER_PROTOCOL_LABELS } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import { cloudFrontKeys, useDistribution, useDistributionChange } from '../cloudfront-queries';
import type { Behavior, DistributionDetail } from '../cloudfront-types';
import { usePolicyName } from './PolicySelect';

const DEFAULT_KEY = '';

/** A new order that isn't saved yet. The default behavior is always the last one and not in it. */
export interface BehaviorOrder {
  patterns: string[];
  /**
   * The stored order when the user moved the first row, or the newer one that the page showed
   * after a refused save. The API refuses the new order when another one is stored by then.
   */
  loaded: string[];
  /** A save was refused, because the stored order was changed elsewhere. */
  hasChanged: boolean;
}

interface BehaviorRow extends Behavior {
  /** From 0, as in the console. */
  precedence: number;
}

function patternsOf(behaviors: readonly Behavior[]): string[] {
  return behaviors.flatMap(({ pathPattern }) => pathPattern ?? []);
}

/** The behaviors in the order that the user made, with those that it lacks before the default one. */
function toRows(behaviors: readonly Behavior[], order: BehaviorOrder | null): BehaviorRow[] {
  const placeOf = ({ pathPattern }: Behavior) => {
    if (pathPattern === null) return behaviors.length + 1;
    const place = order?.patterns.indexOf(pathPattern) ?? -1;
    return place === -1 ? behaviors.length : place;
  };
  const ordered = [...behaviors];
  if (order) ordered.sort((first, second) => placeOf(first) - placeOf(second));
  return ordered.map((behavior, precedence) => ({ ...behavior, precedence }));
}

export interface BehaviorsTabProps {
  distribution: DistributionDetail;
  /** The page has it, to ask before it is lost. */
  order: BehaviorOrder | null;
  onOrderChange: (order: BehaviorOrder | null) => void;
  /** Does what loses the new order, after a question when there is one. */
  leave: (action: () => void) => void;
}

export function BehaviorsTab({ distribution, order, onOrderChange, leave }: BehaviorsTabProps) {
  const { id, behaviors, originGroups } = distribution;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const policyName = usePolicyName({ keepsPrefix: true });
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
    const { loaded, hasChanged } = order ?? { loaded: patternsOf(behaviors), hasChanged: false };
    const isBack = isSameValue(moved, loaded) || isSameValue(moved, patternsOf(behaviors));
    onOrderChange(isBack ? null : { patterns: moved, loaded, hasChanged });
  }

  /** The other behaviors keep their new order. */
  function dropFromOrder(pattern: string): void {
    if (!order) return;
    const [rest, loaded] = [order.patterns, order.loaded].map((list) =>
      list.filter((other) => other !== pattern),
    ) as [string[], string[]];
    onOrderChange(isSameValue(rest, loaded) ? null : { ...order, patterns: rest, loaded });
  }

  function finishSave(): void {
    onOrderChange(null);
    notify({ type: 'success', content: 'The order of the behaviors was saved.' });
  }

  function save({ loaded }: BehaviorOrder): void {
    saveOrder.mutate(
      { pathPatterns: patterns, loaded },
      {
        onSuccess: finishSave,
        onError: (error) => {
          if (!isChangedSinceOpened(error)) {
            reportError(error, 'Failed to save the order of the behaviors');
            return;
          }
          const stored = queryClient.getQueryData<DistributionDetail>(
            cloudFrontKeys.distribution(id),
          );
          const storedPatterns = stored ? patternsOf(stored.behaviors) : loaded;
          // Somebody else made the same move, so nothing is left to save
          if (isSameValue(storedPatterns, patterns)) finishSave();
          else onOrderChange({ patterns, loaded: storedPatterns, hasChanged: true });
        },
      },
    );
  }

  function targetPath(targetId: string): string {
    return originGroups.some((group) => group.id === targetId)
      ? cloudFrontPaths.editOriginGroup(id, targetId)
      : cloudFrontPaths.editOrigin(id, targetId);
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
      cell: ({ pathPattern }) => (
        <RouterLink href={cloudFrontPaths.editBehavior(id, pathPattern)}>
          {behaviorLabel(pathPattern)}
        </RouterLink>
      ),
      isRowHeader: true,
      minWidth: 140,
    },
    {
      id: 'origin',
      header: 'Origin or origin group',
      cell: ({ targetOriginId }) => (
        <RouterLink href={targetPath(targetOriginId)}>{targetOriginId}</RouterLink>
      ),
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
    <SpaceBetween size="l">
      {order?.hasChanged && (
        <ChangedElsewhereAlert setting="The order of the behaviors">
          The table shows your order. Saving again replaces the stored one:
          <Box variant="p">{order.loaded.join(', ')}</Box>
          <Button onClick={() => onOrderChange(null)}>Use the stored order</Button>
        </ChangedElsewhereAlert>
      )}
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
        hidesPages
        renderActions={(selected) => {
          const isDefault = selected?.pathPattern === null;
          const isMovable = selected !== undefined && !isDefault && !saveOrder.isPending;
          return (
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={order === null}
                loading={saveOrder.isPending}
                onClick={() => order && save(order)}
              >
                Save
              </Button>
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
                disabled={!selected || isDefault}
                disabledReason={isDefault ? "The default behavior can't be deleted." : undefined}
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
          onDeleted={() => dropFromOrder(toDelete)}
          onDismiss={() => setToDelete(null)}
        />
      )}
    </SpaceBetween>
  );
}
