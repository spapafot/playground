import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../../../api/client';
import { DeleteResourceModal } from '../../../../../components/DeleteResourceModal';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../../shell/notifications';
import type { BuildWorkflow } from '../../safeguards-types';
import { policyBuildsOf } from '../policy-builds';
import { GenerateScenariosButton } from './GenerateScenariosButton';
import { useDeletePolicyTest, usePolicyTests, useRunPolicyTests } from './policy-tests-queries';
import type { PolicyTest } from './policy-tests-types';
import { AddPolicyTestModal, EditPolicyTestModal } from './PolicyTestModals';
import { type PolicyTestAction, PolicyTestsTable } from './PolicyTestsTable';

interface PolicyTestsTabProps {
  policyId: string;
  buildList: UseQueryResult<BuildWorkflow[], ApiError>;
}

/** The "Tests" tab of a policy; its content is built without a capture. */
export function PolicyTestsTab({ policyId, buildList }: PolicyTestsTabProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const builds = policyBuildsOf(buildList.data ?? []);
  const tests = usePolicyTests(policyId, builds.latest?.id, buildList.isSuccess);
  const runTests = useRunPolicyTests(policyId);
  const deletion = useDeletePolicyTest(policyId);
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string>();
  const [deletingTest, setDeletingTest] = useState<PolicyTest>();
  const failed = buildList.error ? buildList : tests;

  function run(test?: PolicyTest): void {
    runTests.mutate(test && [test.id], {
      onSuccess: () =>
        notify({
          type: 'success',
          content: test ? `Test ${test.id} is running.` : 'The tests are running.',
        }),
      onError: (error) => reportError(error, 'Failed to run the tests'),
    });
  }

  function handleAction(action: PolicyTestAction, test: PolicyTest): void {
    if (action === 'validate') run(test);
    else if (action === 'edit') setEditingId(test.id);
    else setDeletingTest(test);
  }

  return (
    <>
      <SpaceBetween size="l">
        <Alert type="info">
          The emulator can&apos;t translate text into logic. The actual result of every test is
          &quot;No translation&quot;, so a test passes only when it expects that.
        </Alert>
        {failed.error ? (
          <ResourceErrorAlert
            error={failed.error}
            resourceLabel="tests"
            onRetry={() => void failed.refetch()}
          />
        ) : (
          <PolicyTestsTable
            policyId={policyId}
            builds={builds}
            data={tests.data}
            isStartingRun={runTests.isPending}
            generateButton={
              <GenerateScenariosButton
                policyId={policyId}
                builds={builds}
                tests={tests.data?.tests ?? []}
              />
            }
            onAdd={() => setIsAdding(true)}
            onRunAll={() => run()}
            onAction={handleAction}
          />
        )}
      </SpaceBetween>
      {isAdding && <AddPolicyTestModal policyId={policyId} onDismiss={() => setIsAdding(false)} />}
      {editingId && (
        <EditPolicyTestModal
          policyId={policyId}
          testId={editingId}
          onDismiss={() => setEditingId(undefined)}
        />
      )}
      {deletingTest && (
        <DeleteResourceModal
          resourceType="test"
          name={deletingTest.id}
          deletion={deletion}
          variables={deletingTest}
          onDismiss={() => setDeletingTest(undefined)}
        />
      )}
    </>
  );
}
