import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import type { UseQueryResult } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';

import type { ApiError } from '../../../../../api/client';
import { DialogError } from '../../../../../components/DialogError';
import { DoubleClickGuard } from '../../../../../components/DoubleClickGuard';
import { dialogFailure } from '../../../../../components/dialog-failure';
import { LoadingState } from '../../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../../../shell/notifications';
import { isBuildRunning, testResultLabel } from '../../safeguards-format';
import { useBuildResults, useBuildWorkflow, usePolicyDefinition } from '../../safeguards-queries';
import type { BuildResults, BuildWorkflow, PolicyScenario } from '../../safeguards-types';
import { isSameDefinition } from '../policy-builds';
import { useCreatePolicyTest } from './policy-tests-queries';
import type { PolicyTest } from './policy-tests-types';
import './generate-scenarios.css';

interface GenerateScenariosModalProps {
  policyId: string;
  /** The build that generates the scenarios, running or completed. */
  workflowId: string;
  tests: readonly PolicyTest[];
  onDismiss: () => void;
}

/** What a test of the scenario checks. */
function scenarioText({ alternateExpression, expression }: PolicyScenario): string {
  return alternateExpression || expression;
}

/** "Related rules" and "Expected result" are Playground's own. */
function ScenarioDetails({
  scenario,
  definition,
  regenerateButton,
}: {
  scenario: PolicyScenario;
  definition: BuildResults['definition'];
  regenerateButton: ReactNode;
}) {
  const [showsLogic, setShowsLogic] = useState(false);
  const rules = scenario.ruleIds.map((ruleId) => {
    const rule = definition?.rules.find(({ id }) => id === ruleId);
    const text = showsLogic ? rule?.expression : rule?.alternateExpression;
    return { ruleId, text: text ?? rule?.expression };
  });
  return (
    <SpaceBetween size="m">
      <div className="bedrock-scenario-tools">
        <Toggle checked={showsLogic} onChange={({ detail }) => setShowsLogic(detail.checked)}>
          Show SMT-LIB
        </Toggle>
        {regenerateButton}
      </div>
      <FormField
        stretch
        label="Based on the rules in this policy, Automated Reasoning checks thinks this is a possible scenario"
      >
        <Box variant="code">{showsLogic ? scenario.expression : scenarioText(scenario)}</Box>
      </FormField>
      <FormField stretch label="Is this possible?">
        <Box>
          Save the scenario as a test if it is. If it isn&apos;t, a rule of the policy is wrong or
          missing.
        </Box>
      </FormField>
      <KeyValuePairs
        items={[
          {
            label: 'Related rules',
            value: (
              <ul>
                {rules.map(({ ruleId, text }) => (
                  <li key={ruleId}>{text ? `${ruleId}: ${text}` : ruleId}</li>
                ))}
              </ul>
            ),
          },
          { label: 'Expected result', value: testResultLabel(scenario.expectedResult) },
        ]}
      />
    </SpaceBetween>
  );
}

/** Why there is no scenario to review yet, or at all. */
function ScenariosProgress({
  build,
  results,
}: {
  build: UseQueryResult<BuildWorkflow, ApiError>;
  results: UseQueryResult<BuildResults, ApiError>;
}) {
  const failed = build.error ? build : results;
  if (failed.error) {
    return (
      <ResourceErrorAlert
        error={failed.error}
        resourceLabel="scenarios"
        onRetry={() => void failed.refetch()}
      />
    );
  }
  if (results.data) {
    const { scenarios, definition } = results.data;
    if (scenarios?.length) return 'Every scenario of the policy is a test already.';
    return definition?.rules.length
      ? 'No scenarios were generated. The emulator makes them only from rules about custom types and Boolean variables, not from rules about numbers.'
      : 'The policy has no rules to generate scenarios from.';
  }
  if (build.data && build.data.status !== 'COMPLETED' && !isBuildRunning(build.data.status)) {
    return <Alert type="error">The build of the scenarios did not complete.</Alert>;
  }
  return <LoadingState text="Generating policy scenarios..." />;
}

/**
 * "Generate test from policy rules": the scenarios of a GENERATE_POLICY_SCENARIOS build, one after
 * the other. Mount it only while it is open.
 */
export function GenerateScenariosModal({
  policyId,
  workflowId,
  tests,
  onDismiss,
}: GenerateScenariosModalProps) {
  const { notify } = useNotifications();
  const build = useBuildWorkflow(policyId, workflowId);
  const results = useBuildResults(policyId, workflowId, build.data?.status === 'COMPLETED');
  const createTest = useCreatePolicyTest(policyId);
  const [position, setPosition] = useState(0);
  // A saved scenario leaves the list, so the next one moves up to its position
  const unsaved = (results.data?.scenarios ?? []).filter(
    (candidate) => !tests.some((test) => test.output === scenarioText(candidate)),
  );
  const scenario = unsaved[position % Math.max(unsaved.length, 1)];
  const { data: definition } = usePolicyDefinition(policyId);
  const built = results.data?.definition;
  const isOutdated = Boolean(built && definition && !isSameDefinition(built, definition));
  const failure = dialogFailure(createTest.error, 'Failed to create the test');

  function save(shown: PolicyScenario, onSaved?: () => void): void {
    createTest.mutate(
      { output: scenarioText(shown), expectedResult: shown.expectedResult },
      {
        onSuccess: ({ id }) => {
          notify({ type: 'success', content: `Test ${id} created.` });
          onSaved?.();
        },
      },
    );
  }

  function showNext(): void {
    createTest.reset();
    setPosition((current) => (current + 1) % unsaved.length);
  }

  return (
    <Modal
      visible
      size="large"
      header="Generate test from policy rules"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Close
            </Button>
            <DoubleClickGuard>
              <Button
                disabled={!scenario || createTest.isPending}
                onClick={() => scenario && save(scenario, onDismiss)}
              >
                Save and close
              </Button>
            </DoubleClickGuard>
            {/* The next scenario takes the place of the saved one, under the same buttons */}
            <DoubleClickGuard>
              <Button
                variant="primary"
                disabled={!scenario}
                loading={createTest.isPending}
                onClick={() => scenario && save(scenario)}
              >
                Save and add another
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      {scenario ? (
        <SpaceBetween size="l">
          {isOutdated && (
            <Alert type="warning">
              The definition changed after these scenarios were generated. Close the dialog and
              choose Generate to get those of the new one.
            </Alert>
          )}
          <ScenarioDetails
            scenario={scenario}
            definition={results.data?.definition ?? null}
            regenerateButton={
              <Button
                variant="inline-link"
                iconName="refresh"
                disabled={createTest.isPending || unsaved.length < 2}
                onClick={showNext}
              >
                Regenerate scenario
              </Button>
            }
          />
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      ) : (
        <ScenariosProgress build={build} results={results} />
      )}
    </Modal>
  );
}
