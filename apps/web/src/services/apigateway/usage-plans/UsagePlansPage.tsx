import Button from '@cloudscape-design/components/button';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { apigatewayPaths } from '../apigateway-paths';
import { formatQuota, formatThrottle } from './usage-plan-format';
import { useDeleteUsagePlan, useUsagePlans } from './usage-plans-queries';
import type { UsagePlan } from './usage-plans-types';

/** The dialog keeps its plan, so it outlives the row the refreshed list drops. */
type OpenModal = { kind: 'delete'; id: string; name: string } | null;

export const DELETE_PLAN_WARNING =
  'Its API stages and API keys are removed from it, so the keys no longer reach those stages.';

/** Built without a capture: the account's usage plans. */
export function UsagePlansPage() {
  const navigate = useNavigate();
  const usagePlans = useUsagePlans();
  const deletePlan = useDeleteUsagePlan();
  const [modal, setModal] = useState<OpenModal>(null);

  return (
    <>
      <ResourceTable<UsagePlan>
        title="Usage plans"
        variant="full-page"
        description="A usage plan sets who can call which REST and WebSocket API stages, and how often: its API keys get the plan's throttling and quota on its stages."
        query={usagePlans}
        isSelectable
        getKey={(plan) => plan.id}
        getName={(plan) => plan.name}
        getSearchTexts={(plan) => [plan.name, plan.id, plan.description ?? '']}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: (plan) => (
              <Link
                href={apigatewayPaths.usagePlan(plan.id)}
                onFollow={(event) => {
                  event.preventDefault();
                  navigate(apigatewayPaths.usagePlan(plan.id));
                }}
              >
                {plan.name}
              </Link>
            ),
            sortingField: 'name',
            isRowHeader: true,
          },
          { id: 'id', header: 'ID', cell: (plan) => plan.id },
          {
            id: 'description',
            header: 'Description',
            cell: (plan) => plan.description ?? EMPTY_VALUE,
          },
          { id: 'throttle', header: 'Throttling', cell: (plan) => formatThrottle(plan.throttle) },
          { id: 'quota', header: 'Quota', cell: (plan) => formatQuota(plan.quota) },
          { id: 'stages', header: 'API stages', cell: (plan) => plan.apiStages.length },
        ]}
        emptyTitle="No usage plans"
        emptyDescription="Create a usage plan to give API keys access to REST and WebSocket API stages."
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              ariaLabel="Delete usage plan"
              disabled={!selected}
              onClick={() =>
                selected && setModal({ kind: 'delete', id: selected.id, name: selected.name })
              }
            >
              Delete
            </Button>
            <Button variant="primary" onClick={() => navigate(apigatewayPaths.createUsagePlan)}>
              Create usage plan
            </Button>
          </SpaceBetween>
        )}
      />
      {modal && (
        <DeleteResourceModal
          resourceType="usage plan"
          name={modal.name}
          deletion={deletePlan}
          variables={modal.id}
          onDismiss={() => setModal(null)}
        >
          {DELETE_PLAN_WARNING}
        </DeleteResourceModal>
      )}
    </>
  );
}
