import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { ResourceTags } from '../ApiTags';
import { apigatewayPaths } from '../apigateway-paths';
import { PlanApiKeysTable } from './PlanApiKeysTable';
import { PlanApiStagesTable } from './PlanApiStagesTable';
import { formatQuota, formatThrottle } from './usage-plan-format';
import { UsagePlanNotFound } from './UsagePlanNotFound';
import { DELETE_PLAN_WARNING } from './UsagePlansPage';
import { useDeleteUsagePlan, useSetUsagePlanTags, useUsagePlan } from './usage-plans-queries';

const DETAIL_COLUMNS = 3;

/** Built without a capture: one usage plan, its API stages, API keys and tags. */
export function UsagePlanDetailPage() {
  const usagePlanId = useParams().usagePlanId ?? '';
  const navigate = useNavigate();
  const { data: plan, error, isPending, refetch } = useUsagePlan(usagePlanId);
  const deletePlan = useDeleteUsagePlan();
  const setTags = useSetUsagePlanTags(usagePlanId);
  const [isDeleting, setIsDeleting] = useState(false);

  if (isNotFound(error)) return <UsagePlanNotFound usagePlanId={usagePlanId} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="usage plan" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading usage plan" />;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => setIsDeleting(true)}>Delete</Button>
              <Button onClick={() => navigate(apigatewayPaths.editUsagePlan(plan.id))}>Edit</Button>
            </SpaceBetween>
          }
        >
          {plan.name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Usage plan details</Header>}>
          <KeyValuePairs
            columns={DETAIL_COLUMNS}
            items={[
              { label: 'Name', value: plan.name },
              { label: 'ID', value: plan.id },
              { label: 'Description', value: plan.description ?? EMPTY_VALUE },
              { label: 'Throttling', value: formatThrottle(plan.throttle) },
              { label: 'Quota', value: formatQuota(plan.quota) },
            ]}
          />
        </Container>
        <Tabs
          tabs={[
            {
              id: 'stages',
              label: 'API stages',
              content: <PlanApiStagesTable plan={plan} />,
            },
            {
              id: 'keys',
              label: 'API keys',
              content: <PlanApiKeysTable plan={plan} />,
            },
            {
              id: 'tags',
              label: 'Tags',
              content: (
                <ResourceTags
                  tags={plan.tags}
                  resourceName={plan.name}
                  setTags={setTags}
                  emptyDescription="This usage plan has no tags."
                />
              ),
            },
          ]}
        />
      </SpaceBetween>
      {isDeleting && (
        <DeleteResourceModal
          resourceType="usage plan"
          name={plan.name}
          deletion={deletePlan}
          variables={plan.id}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(apigatewayPaths.usagePlans)}
        >
          {DELETE_PLAN_WARNING}
        </DeleteResourceModal>
      )}
    </ContentLayout>
  );
}
