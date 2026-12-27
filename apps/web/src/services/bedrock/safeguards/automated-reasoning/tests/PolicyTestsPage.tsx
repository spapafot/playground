import Alert from '@cloudscape-design/components/alert';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { DeleteResourceModal } from '../../../../../components/DeleteResourceModal';
import { NotFoundState } from '../../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../../shell/notifications';
import { isMissingResource } from '../../../bedrock-errors';
import { safeguardsPaths } from '../../safeguards-paths';
import { useBuildWorkflows } from '../../safeguards-queries';
import { policyBuildsOf, useUnbuiltDefinition } from '../policy-builds';
import { UnbuiltDefinitionAlert } from '../UnbuiltDefinitionAlert';
import { GenerateScenariosButton } from './GenerateScenariosButton';
import { useDeletePolicyTest, usePolicyTests, useRunPolicyTests } from './policy-tests-queries';
import type { PolicyTest } from './policy-tests-types';
import { AddPolicyTestModal, EditPolicyTestModal } from './PolicyTestModals';
import { type PolicyTestAction, PolicyTestsTable } from './PolicyTestsTable';

/** The tests of a policy ("View tests"), built without a capture. */
export function PolicyTestsPage() {
  const { policyId = '' } = useParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const buildList = useBuildWorkflows(policyId);
  const builds = policyBuildsOf(buildList.data ?? []);
  const unbuilt = useUnbuiltDefinition(policyId, buildList.data);
  const tests = usePolicyTests(policyId, builds.latest?.id, buildList.isSuccess);
  const runTests = useRunPolicyTests(policyId);
  const deletion = useDeletePolicyTest(policyId);
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string>();
  const [deletingTest, setDeletingTest] = useState<PolicyTest>();

  const failed = buildList.error ? buildList : tests;
  if (isMissingResource(failed.error)) {
    return (
      <NotFoundState
        title="Policy not found"
        message={`No Automated Reasoning policy has the ID ${policyId}.`}
        backHref={safeguardsPaths.policies}
        backText="View policies"
      />
    );
  }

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
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Check that the rules are right, and that text is translated into the right logic."
        >
          Tests
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Alert type="info">
          The emulator can&apos;t translate text into logic. The actual result of every test is
          &quot;No translation&quot;, so a test passes only when it expects that.
        </Alert>
        {unbuilt && (
          <UnbuiltDefinitionAlert
            policyId={policyId}
            unbuilt={unbuilt}
            isBuildRunning={builds.running !== undefined}
          />
        )}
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
    </ContentLayout>
  );
}
