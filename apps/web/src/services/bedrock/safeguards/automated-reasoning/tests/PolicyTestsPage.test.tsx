import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../../test/changed-elsewhere';
import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../../../test/test-utils';
import {
  POLICY_API,
  POLICY_ID,
  WORKFLOW_ID,
  buildResults,
  buildWorkflow,
  policySummary,
} from '../../safeguards-test-data';
import type { PolicyTest, PolicyTestWithResult } from './policy-tests-types';

const PAGE_PATH = `/bedrock/automated-reasoning/${POLICY_ID}/tests`;
const TESTS_API = `${POLICY_API}/tests`;
const TEST_API = `${TESTS_API}/TEST00000001`;
const RUNS_API = `${POLICY_API}/test-runs`;
const BUILDS_API = `${POLICY_API}/build-workflows`;
const UPDATED_AT = '2026-12-20T10:05:00.250Z';

function policyTest(overrides: Partial<PolicyTest> = {}): PolicyTest {
  return {
    id: 'TEST00000001',
    input: 'Can I work remotely?',
    output: 'Yes, you can.',
    expectedResult: 'VALID',
    confidenceThreshold: 0.8,
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

const LOADED = {
  input: 'Can I work remotely?',
  output: 'Yes, you can.',
  expectedResult: 'VALID',
  confidenceThreshold: 0.8,
};

const FAILED_RESULT = {
  status: 'COMPLETED',
  runResult: 'FAILED',
  actualResult: 'NO_TRANSLATION',
  updatedAt: UPDATED_AT,
};

function testsBody(
  tests: PolicyTestWithResult[] = [{ ...policyTest(), result: FAILED_RESULT }],
  buildWorkflowId: string | null = WORKFLOW_ID,
) {
  return { body: { buildWorkflowId, tests } };
}

function mockTestsApi(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`GET ${POLICY_API}`]: { body: { policy: policySummary() } },
    [`GET ${BUILDS_API}`]: { body: { buildWorkflows: [buildWorkflow()] } },
    [`GET ${TESTS_API}`]: testsBody(),
    [`GET ${TEST_API}`]: { body: { test: policyTest() } },
    ...routes,
  });
}

async function chooseAction(user: UserEvent, action: string): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Actions for TEST00000001' }));
  await user.click(await screen.findByRole('menuitem', { name: action }));
}

async function openEdit(user: UserEvent): Promise<HTMLElement> {
  await chooseAction(user, 'Edit');
  const dialog = await screen.findByRole('dialog', { name: 'Edit test TEST00000001' });
  await within(dialog).findByRole('textbox', { name: 'Output' });
  return dialog;
}

describe('PolicyTestsPage', () => {
  it('should show the tests with the results of their last run', async () => {
    // Arrange
    mockTestsApi();

    // Act
    renderApp(PAGE_PATH);

    // Assert
    const row = (await screen.findByRole('rowheader', { name: 'TEST00000001' })).closest('tr');
    expect(row).not.toBeNull();
    const cells = within(row as HTMLElement);
    expect(cells.getByRole('cell', { name: 'Valid' })).toBeInTheDocument();
    expect(cells.getByRole('cell', { name: 'No translation' })).toBeInTheDocument();
    expect(cells.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: WORKFLOW_ID })).toBeInTheDocument();
    expect(screen.getByText(/The emulator can't translate text into logic/)).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'lc-policy' })).toBeInTheDocument();
  });

  it('should offer no run without a completed build', async () => {
    // Arrange
    mockTestsApi({ [`GET ${TESTS_API}`]: testsBody([{ ...policyTest(), result: null }], null) });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    await screen.findByRole('rowheader', { name: 'TEST00000001' });
    expect(screen.getByRole('button', { name: 'Validate all tests' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getAllByText(/Tests run on a completed build/)[0]).toBeInTheDocument();
  });

  it('should run all tests, and one alone, on the build that it shows', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTestsApi({ [`POST ${RUNS_API}`]: { status: 204 } });
    renderApp(PAGE_PATH);
    await screen.findByRole('rowheader', { name: 'TEST00000001' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Validate all tests' }));
    await screen.findByText('The tests are running.');
    await chooseAction(user, 'Validate');

    // Assert
    expect(await screen.findByText('Test TEST00000001 is running.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', RUNS_API)).toEqual([
      { buildWorkflowId: WORKFLOW_ID },
      { buildWorkflowId: WORKFLOW_ID, testIds: ['TEST00000001'] },
    ]);
  });

  it('should read the results again until a running test has ended', async () => {
    // Arrange
    let reads = 0;
    const running = { status: 'SCHEDULED', runResult: null, actualResult: null, updatedAt: null };
    mockTestsApi({
      [`GET ${TESTS_API}`]: () => {
        reads += 1;
        return testsBody([{ ...policyTest(), result: reads === 1 ? running : FAILED_RESULT }]);
      },
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByText('In progress')).toBeInTheDocument();
    expect(await screen.findByText('Failed', {}, { timeout: 3000 })).toBeInTheDocument();
  });

  describe('Add tests', () => {
    it('should check the fields, then create the test', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTestsApi({
        [`POST ${TESTS_API}`]: { status: 201, body: { test: policyTest({ id: 'TEST00000002' }) } },
      });
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Add' }));
      const dialog = await screen.findByRole('dialog', { name: 'Add tests' });
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      const missing = await within(dialog).findByText('Enter an output.');
      const missingResult = within(dialog).getByText('Choose the result that you expect.');
      await user.type(within(dialog).getByRole('textbox', { name: 'Output' }), 'No.');
      await user.click(within(dialog).getByRole('button', { name: /^Expected result/ }));
      await user.click(await screen.findByRole('option', { name: 'No translation' }));

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(await screen.findByText('Test TEST00000002 created.')).toBeInTheDocument();
      expect(missing).not.toBeInTheDocument();
      expect(missingResult).not.toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', TESTS_API)).toEqual([
        { output: 'No.', expectedResult: 'NO_TRANSLATION' },
      ]);
    });

    it('should show a refused test in the dialog', async () => {
      // Arrange
      const user = userEvent.setup();
      const message = 'The policy has too many tests.';
      mockTestsApi({
        [`POST ${TESTS_API}`]: {
          status: 400,
          body: errorBody('ServiceQuotaExceededException', message),
        },
      });
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Add' }));
      const dialog = await screen.findByRole('dialog', { name: 'Add tests' });
      await user.type(within(dialog).getByRole('textbox', { name: 'Output' }), 'No.');
      await user.click(within(dialog).getByRole('button', { name: /^Expected result/ }));
      await user.click(await screen.findByRole('option', { name: 'Invalid' }));

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      await expectErrorInDialog('Add tests', { header: 'Failed to create the test', message });
    });
  });

  describe('Edit test', () => {
    it('should send the edit with the settings that it opened with', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTestsApi({ [`PUT ${TEST_API}`]: { status: 204 } });
      renderApp(PAGE_PATH);
      const dialog = await openEdit(user);
      await user.clear(within(dialog).getByRole('spinbutton', { name: /^Confidence threshold/ }));

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText('Test TEST00000001 updated.')).toBeInTheDocument();
      const { input, output, expectedResult } = LOADED;
      expect(getRequestBodies(fetchMock, 'PUT', TEST_API)).toEqual([
        { input, output, expectedResult, loaded: LOADED },
      ]);
    });

    it('should send nothing without a change', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTestsApi();
      renderApp(PAGE_PATH);
      const dialog = await openEdit(user);

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      // Assert
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(getRequestBodies(fetchMock, 'PUT', TEST_API)).toHaveLength(0);
    });

    it('should let a stored output pass that a new test may not have', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTestsApi({
        [`GET ${TEST_API}`]: { body: { test: policyTest({ output: '' }) } },
        [`PUT ${TEST_API}`]: { status: 204 },
      });
      renderApp(PAGE_PATH);
      const dialog = await openEdit(user);
      const threshold = within(dialog).getByRole('spinbutton', { name: /^Confidence threshold/ });
      await user.clear(threshold);
      await user.type(threshold, '0.5');

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      // Assert
      await screen.findByText('Test TEST00000001 updated.');
      expect(getRequestBodies(fetchMock, 'PUT', TEST_API)).toEqual([
        {
          ...LOADED,
          output: '',
          confidenceThreshold: 0.5,
          loaded: { ...LOADED, output: '' },
        },
      ]);
    });

    it('should keep texts and result together after a change made elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const changed = policyTest({
        output: 'Only on Fridays.',
        expectedResult: 'SATISFIABLE',
        confidenceThreshold: 0.5,
      });
      const fetchMock = mockTestsApi(
        changedElsewhere({
          read: `GET ${TEST_API}`,
          save: `PUT ${TEST_API}`,
          before: { test: policyTest() },
          after: { test: changed },
        }),
      );
      renderApp(PAGE_PATH);
      const dialog = await openEdit(user);
      await user.click(within(dialog).getByRole('button', { name: /^Expected result/ }));
      await user.click(await screen.findByRole('option', { name: 'Invalid' }));

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
      const alert = await within(dialog).findByText(/^The test changed since you opened this page/);
      const shown = dialog.textContent;
      const threshold = within(dialog).getByRole('spinbutton', { name: /^Confidence threshold/ });
      const shownThreshold = (threshold as HTMLInputElement).value;
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      // Assert
      await screen.findByText('Test TEST00000001 updated.');
      expect(alert).not.toBeInTheDocument();
      expect(shown).toContain('Output: Only on Fridays.');
      expect(shown).toContain('Expected result: Satisfiable');
      expect(shown).not.toContain('Confidence threshold: 0.5');
      expect(shownThreshold).toBe('0.5');
      expect(getRequestBodies(fetchMock, 'PUT', TEST_API)[1]).toEqual({
        ...LOADED,
        expectedResult: 'INVALID',
        confidenceThreshold: 0.5,
        loaded: {
          input: LOADED.input,
          output: 'Only on Fridays.',
          expectedResult: 'SATISFIABLE',
          confidenceThreshold: 0.5,
        },
      });
    });
  });

  it('should delete the test in the state that the table shows', async () => {
    // Arrange
    const user = userEvent.setup();
    const deleteApi = `${TEST_API}?updatedAt=${encodeURIComponent(UPDATED_AT)}`;
    mockTestsApi({ [`DELETE ${deleteApi}`]: { status: 204 } });
    renderApp(PAGE_PATH);
    await chooseAction(user, 'Delete');
    const dialog = await screen.findByRole('dialog', { name: 'Delete test' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Test TEST00000001 was deleted.')).toBeInTheDocument();
  });

  describe('Generate scenarios', () => {
    const SCENARIOS = [
      {
        expression: '(= a 1)',
        alternateExpression: 'Scenario one.',
        expectedResult: 'VALID',
        ruleIds: ['A00000000001'],
      },
      {
        expression: '(= b 2)',
        alternateExpression: 'Scenario two.',
        expectedResult: 'SATISFIABLE',
        ruleIds: ['A00000000001'],
      },
    ];
    const SCENARIO_BUILD = buildWorkflow({
      id: 'scenario-build',
      type: 'GENERATE_POLICY_SCENARIOS',
      createdAt: '2026-11-20T10:06:00.000Z',
    });
    const SCENARIO_BUILD_API = `${BUILDS_API}/scenario-build`;
    const scenarioRoutes = {
      [`GET ${SCENARIO_BUILD_API}`]: { body: { buildWorkflow: SCENARIO_BUILD } },
      [`GET ${SCENARIO_BUILD_API}/results`]: {
        body: { results: buildResults({ scenarios: SCENARIOS }) },
      },
    };

    it('should start a build, and save scenarios one after the other', async () => {
      // Arrange
      const user = userEvent.setup();
      const tests: PolicyTestWithResult[] = [];
      const fetchMock = mockTestsApi({
        ...scenarioRoutes,
        [`GET ${TESTS_API}`]: () => testsBody([...tests]),
        [`POST ${BUILDS_API}`]: { status: 201, body: { buildWorkflow: SCENARIO_BUILD } },
        [`POST ${TESTS_API}`]: () => {
          const output = tests.length === 0 ? 'Scenario one.' : 'Scenario two.';
          const test = policyTest({ id: `TEST0000001${tests.length}`, input: null, output });
          tests.push({ ...test, result: null });
          return { status: 201, body: { test } };
        },
      });
      renderApp(PAGE_PATH);
      const generate = await screen.findByRole('button', { name: 'Generate' });
      await waitFor(() => expect(generate).toBeEnabled());

      // Act
      await user.click(generate);
      const dialog = await screen.findByRole('dialog', { name: 'Generate scenarios' });
      await within(dialog).findByText('Scenario one.');
      await user.click(within(dialog).getByRole('button', { name: 'Save and add another' }));
      await within(dialog).findByText('Scenario two.');
      await user.click(within(dialog).getByRole('button', { name: 'Save and close' }));

      // Assert
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(getRequestBodies(fetchMock, 'POST', BUILDS_API)).toEqual([
        { type: 'GENERATE_POLICY_SCENARIOS' },
      ]);
      expect(getRequestBodies(fetchMock, 'POST', TESTS_API)).toEqual([
        { output: 'Scenario one.', expectedResult: 'VALID' },
        { output: 'Scenario two.', expectedResult: 'SATISFIABLE' },
      ]);
    });

    it('should use the scenarios of the policy as it is, and show another or its logic', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTestsApi({
        ...scenarioRoutes,
        [`GET ${BUILDS_API}`]: { body: { buildWorkflows: [SCENARIO_BUILD, buildWorkflow()] } },
      });
      renderApp(PAGE_PATH);
      const generate = await screen.findByRole('button', { name: 'Generate' });
      await waitFor(() => expect(generate).toBeEnabled());
      await user.click(generate);
      const dialog = await screen.findByRole('dialog', { name: 'Generate scenarios' });
      await within(dialog).findByText('Scenario one.');

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Regenerate scenario' }));
      const shownText = dialog.textContent;
      await user.click(within(dialog).getByRole('checkbox', { name: 'Show SMT-LIB' }));

      // Assert
      expect(shownText).toContain('Scenario two.');
      expect(within(dialog).queryByText('Scenario two.')).not.toBeInTheDocument();
      expect(within(dialog).getByText('(= b 2)')).toBeInTheDocument();
      expect(within(dialog).getByText('Satisfiable')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', BUILDS_API)).toHaveLength(0);
    });

    it('should report a build that is refused', async () => {
      // Arrange
      const user = userEvent.setup();
      mockTestsApi({
        [`POST ${BUILDS_API}`]: {
          status: 409,
          body: errorBody('ResourceInUseException', 'Another build is running.'),
        },
      });
      renderApp(PAGE_PATH);
      const generate = await screen.findByRole('button', { name: 'Generate' });
      await waitFor(() => expect(generate).toBeEnabled());

      // Act
      await user.click(generate);

      // Assert
      expect(await screen.findByText('Failed to generate scenarios')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
