import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../components/RouterLink';
import { STATE_MACHINE_COLUMNS } from '../../stepfunctions/state-machine-columns';
import { stepFunctionsPaths } from '../../stepfunctions/stepfunctions-paths';
import { useStateMachinesOfFunction } from '../../stepfunctions/stepfunctions-queries';

function CreateStateMachineButton() {
  const followLink = useFollowLink();
  return (
    <Button href={stepFunctionsPaths.createStateMachine} onFollow={followLink}>
      Create state machine
    </Button>
  );
}

/** Configuration > State machines. Built without a capture. */
export function StateMachinesSection({ functionName }: { functionName: string }) {
  const { data, error, isPending, isFetching, refetch } = useStateMachinesOfFunction(functionName);

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="state machines"
        onRetry={() => void refetch()}
      />
    );
  }
  return (
    <Table
      items={data ?? []}
      columnDefinitions={STATE_MACHINE_COLUMNS}
      sortingDisabled
      trackBy="name"
      loading={isPending}
      loadingText="Loading state machines"
      ariaLabels={{ tableLabel: 'State machines' }}
      header={
        <Header
          variant="h2"
          counter={data && `(${data.length})`}
          info={<InfoLink topic="State machines" />}
          description="The Step Functions state machines whose definition calls this function."
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh state machines"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
              <CreateStateMachineButton />
            </SpaceBetween>
          }
        >
          State machines
        </Header>
      }
      empty={
        <EmptyState
          title="No state machines"
          description="No state machine calls this function."
          action={<CreateStateMachineButton />}
        />
      }
    />
  );
}
