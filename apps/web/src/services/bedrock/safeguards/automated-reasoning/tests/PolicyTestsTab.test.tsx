import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../../test/changed-elsewhere';
import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../../../test/test-utils';
import {
  POLICY_API,
  POLICY_ID,
  WORKFLOW_ID,
  buildResults,
  buildWorkflow,
  definition,
  policySummary,
} from '../../safeguards-test-data';
import type { PolicyTest, PolicyTestWithResult } from './policy-tests-types';

const PAGE_PATH = `/bedrock/automated-reasoning/${POLICY_ID}?tab=tests`;
const TESTS_API = `${POLICY_API}/tests`;
const TEST_API = `${TESTS_API}/TEST00000001`;
const RUNS_API = `${POLICY_API}/test-runs`;
const BUILDS_API = `${POLICY_API}/build-workflows`;
const DEFINITION_API = `${POLICY_API}/definition`;
/** The tests with their results on a build. */
const resultsApi = (workflowId: string) => `${TESTS_API}?buildWorkflowId=${workflowId}`;
const RESULTS_API = resultsApi(WORKFLOW_ID);
const NEWER_BUILD_ID = 'newer-build';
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
    [`GET ${DEFINITION_API}`]: { body: { definition: definition() } },
    [`GET ${BUILDS_API}/${WORKFLOW_ID}/results`]: { body: { results: buildResults() } },
    [`GET ${BUILDS_API}/${WORKFLOW_ID}/annotations`]: {
      body: { annotationSet: { hash: 'hash', annotations: [] } },
    },
    [`GET ${RESULTS_API}`]: testsBody(),
    [`GET ${TEST_API}`]: { body: { test: policyTest() } },
    ...routes,
  });
}

/** Opens "Actions" of the table; the header of the policy has a menu with the same name. */
async function openActions(user: UserEvent): Promise<void> {
  await screen.findByRole('rowheader', { name: 'TEST00000001' });
  const tab = screen.getByRole('tabpanel', { name: 'Tests' });
  await user.click(within(tab).getByRole('button', { name: 'Actions' }));
}

async function chooseAction(user: UserEvent, action: string): Promise<void> {
  const checkbox = await screen.findByRole('checkbox', { name: 'Select TEST00000001' });
  if (!(checkbox as HTMLInputElement).checked) await user.click(checkbox);
  await openActions(user);
  await user.click(await screen.findByRole('menuitem', { name: action }));
}

async function validateAll(user: UserEvent): Promise<void> {
  await openActions(user);
  await user.click(await screen.findByRole('menuitem', { name: 'Validate all' }));
}

async function openEdit(user: UserEvent): Promise<HTMLElement> {
  await chooseAction(user, 'Edit');
  const dialog = await screen.findByRole('dialog', { name: 'Edit test TEST00000001' });
  await within(dialog).findByRole('textbox', { name: 'Output' });
  return dialog;
}

describe('PolicyTestsTab', () => {
  it('should show the tests with the results of their last run', async () => {
    // Arrange
    const user = userEvent.setup();
    mockTestsApi();

    // Act
    renderApp(PAGE_PATH);
    const row = (await screen.findByRole('rowheader', { name: 'TEST00000001' })).closest('tr');
    const cells = within(row as HTMLElement);
    await user.click(cells.getByRole('button', { name: /Failed/ }));

    // Assert
    expect(cells.getByRole('cell', { name: 'Valid' })).toBeInTheDocument();
    expect(cells.getByText('Can I work remotely?')).toBeInTheDocument();
    expect(cells.getByText('Yes, you can.')).toBeInTheDocument();
    expect(await screen.findByText('The actual result is "No translation".')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: WORKFLOW_ID })).toBeInTheDocument();
    expect(screen.getByText(/The emulator can't translate text into logic/)).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'lc-policy' })).toBeInTheDocument();
  });

  it('should sum up the results, and filter the tests by them', async () => {
    // Arrange
    const user = userEvent.setup();
    const passed = policyTest({ id: 'TEST00000002', expectedResult: 'SATISFIABLE' });
    mockTestsApi({
      [`GET ${RESULTS_API}`]: testsBody([
        { ...policyTest(), result: FAILED_RESULT },
        { ...passed, result: { ...FAILED_RESULT, runResult: 'PASSED' } },
      ]),
    });
    renderApp(PAGE_PATH);
    await screen.findByRole('rowheader', { name: 'TEST00000001' });

    // Act
    await user.click(screen.getByRole('button', { name: /^Result.*All$/ }));
    await user.click(await screen.findByRole('option', { name: 'Passed' }));

    // Assert
    expect(screen.getByRole('rowheader', { name: 'TEST00000002' })).toBeInTheDocument();
    expect(screen.queryByRole('rowheader', { name: 'TEST00000001' })).not.toBeInTheDocument();
    expect(screen.getByText('Total pass rate').parentElement).toHaveTextContent('50%');
    expect(screen.getByText('Total tests').parentElement).toHaveTextContent('2');
  });

  it('should offer no run without a completed build', async () => {
    // Arrange
    const user = userEvent.setup();
    mockTestsApi({
      [`GET ${BUILDS_API}`]: { body: { buildWorkflows: [] } },
      [`GET ${TESTS_API}`]: testsBody([{ ...policyTest(), result: null }], null),
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    await openActions(user);
    expect(await screen.findByRole('menuitem', { name: 'Validate all' })).toHaveAttribute(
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
    await validateAll(user);
    await screen.findByText('The tests are running.');
    await chooseAction(user, 'Validate');

    // Assert
    expect(await screen.findByText('Test TEST00000001 is running.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', RUNS_API)).toEqual([
      { buildWorkflowId: WORKFLOW_ID },
      { buildWorkflowId: WORKFLOW_ID, testIds: ['TEST00000001'] },
    ]);
  });

  describe('when builds run or end', () => {
    const NEWER_BUILD = buildWorkflow({ id: NEWER_BUILD_ID, type: 'IMPORT_POLICY' });
    const RUNNING_BUILD = { ...NEWER_BUILD, status: 'BUILDING' };

    it('should say that a build is running, and offer the run once it has ended', async () => {
      // Arrange
      const user = userEvent.setup();
      let isRunning = true;
      mockTestsApi({
        [`GET ${BUILDS_API}`]: () => ({
          body: { buildWorkflows: [isRunning ? RUNNING_BUILD : NEWER_BUILD] },
        }),
        [`GET ${BUILDS_API}/${NEWER_BUILD_ID}/results`]: { body: { results: buildResults() } },
        [`GET ${TESTS_API}`]: testsBody([{ ...policyTest(), result: null }], null),
        [`GET ${resultsApi(NEWER_BUILD_ID)}`]: testsBody(
          [{ ...policyTest(), result: null }],
          NEWER_BUILD_ID,
        ),
      });
      renderApp(PAGE_PATH);
      await screen.findByRole('rowheader', { name: 'TEST00000001' });
      const shownWhileRunning = document.body.textContent;

      // Act
      isRunning = false;
      const link = await screen.findByRole('link', { name: NEWER_BUILD_ID }, { timeout: 4000 });

      // Assert
      expect(link).toBeInTheDocument();
      expect(shownWhileRunning).toContain('A build is running. Run the tests when it has ended.');
      expect(shownWhileRunning).not.toContain('The definition has no completed build');
      await openActions(user);
      expect(await screen.findByRole('menuitem', { name: 'Validate all' })).not.toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('should run on a build that was made elsewhere since the page was opened', async () => {
      // Arrange
      const user = userEvent.setup();
      let builds = [buildWorkflow()];
      const fetchMock = mockTestsApi({
        [`GET ${BUILDS_API}`]: () => ({ body: { buildWorkflows: builds } }),
        [`GET ${BUILDS_API}/${NEWER_BUILD_ID}/results`]: { body: { results: buildResults() } },
        [`GET ${resultsApi(NEWER_BUILD_ID)}`]: testsBody(undefined, NEWER_BUILD_ID),
        [`POST ${RUNS_API}`]: { status: 204 },
      });
      renderApp(PAGE_PATH);
      await screen.findByRole('rowheader', { name: 'TEST00000001' });
      builds = [NEWER_BUILD, buildWorkflow()];

      // Act
      await validateAll(user);

      // Assert
      expect(await screen.findByText('The tests are running.')).toBeInTheDocument();
      expect(await screen.findByRole('link', { name: NEWER_BUILD_ID })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', RUNS_API)).toEqual([
        { buildWorkflowId: NEWER_BUILD_ID },
      ]);
    });

    it('should run nothing while a build that was started elsewhere runs', async () => {
      // Arrange
      const user = userEvent.setup();
      let builds = [buildWorkflow()];
      const fetchMock = mockTestsApi({
        [`GET ${BUILDS_API}`]: () => ({ body: { buildWorkflows: builds } }),
      });
      renderApp(PAGE_PATH);
      await screen.findByRole('rowheader', { name: 'TEST00000001' });
      builds = [RUNNING_BUILD, buildWorkflow()];

      // Act
      await validateAll(user);

      // Assert
      expect(await screen.findByText('Failed to run the tests')).toBeInTheDocument();
      await openActions(user);
      expect(await screen.findByRole('menuitem', { name: 'Validate all' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      expect(getRequestBodies(fetchMock, 'POST', RUNS_API)).toHaveLength(0);
    });

    it('should say that the definition is newer than the build, and build it', async () => {
      // Arrange
      const user = userEvent.setup();
      let builds = [buildWorkflow()];
      const fetchMock = mockTestsApi({
        [`GET ${BUILDS_API}`]: () => ({ body: { buildWorkflows: builds } }),
        [`GET ${BUILDS_API}/${WORKFLOW_ID}/results`]: lateRoute({
          body: { results: buildResults() },
        }),
        [`GET ${DEFINITION_API}`]: { body: { definition: definition({ rules: [] }) } },
        [`POST ${BUILDS_API}`]: () => {
          builds = [RUNNING_BUILD, buildWorkflow()];
          return { status: 201, body: { buildWorkflow: RUNNING_BUILD } };
        },
      });
      renderApp(PAGE_PATH);
      const hint = await screen.findByText('The definition is newer than the last completed build');

      // Act
      await user.click(screen.getByRole('button', { name: 'Build definition' }));

      // Assert
      expect(
        await screen.findByText('The build of the definition has started.'),
      ).toBeInTheDocument();
      await waitFor(() => expect(hint).not.toBeInTheDocument());
      expect(getRequestBodies(fetchMock, 'POST', BUILDS_API)).toEqual([{ type: 'IMPORT_POLICY' }]);
    });
  });

  it('should read the results again until a running test has ended', async () => {
    // Arrange
    let reads = 0;
    const running = { status: 'SCHEDULED', runResult: null, actualResult: null, updatedAt: null };
    mockTestsApi({
      [`GET ${RESULTS_API}`]: () => {
        reads += 1;
        return testsBody([{ ...policyTest(), result: reads === 1 ? running : FAILED_RESULT }]);
      },
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    const table = await screen.findByRole('table', { name: 'Tests' });
    expect(await within(table).findByText('In progress')).toBeInTheDocument();
    expect(await within(table).findByText('Failed', {}, { timeout: 3000 })).toBeInTheDocument();
  });

  describe('Add test', () => {
    it('should check the fields, then create the test', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTestsApi({
        [`POST ${TESTS_API}`]: { status: 201, body: { test: policyTest({ id: 'TEST00000002' }) } },
      });
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Add' }));
      const dialog = await screen.findByRole('dialog', { name: 'Add test' });
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      const missing = await within(dialog).findByText('Enter an output.');
      await user.type(within(dialog).getByRole('textbox', { name: 'Output' }), 'No.');
      await user.click(within(dialog).getByRole('button', { name: /^Expected result/ }));
      await user.click(await screen.findByRole('option', { name: 'No translation' }));

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(await screen.findByText('Test TEST00000002 created.')).toBeInTheDocument();
      expect(missing).not.toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', TESTS_API)).toEqual([
        { output: 'No.', expectedResult: 'NO_TRANSLATION', confidenceThreshold: 0 },
      ]);
    });

    it('should keep the closed section open while the threshold is corrected', async () => {
      const user = userEvent.setup();
      mockTestsApi({});
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Add' }));
      const dialog = await screen.findByRole('dialog', { name: 'Add test' });
      const section = within(dialog).getByRole('button', { name: 'Additional settings' });
      await user.click(section);
      const threshold = within(dialog).getByRole('spinbutton', { name: 'Confidence threshold' });
      await user.clear(threshold);
      await user.type(threshold, '2');
      await user.click(section);
      expect(section).toHaveAttribute('aria-expanded', 'false');

      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      expect(section).toHaveAttribute('aria-expanded', 'true');

      await user.clear(threshold);
      await user.type(threshold, '0.5');
      expect(section).toHaveAttribute('aria-expanded', 'true');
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
      const dialog = await screen.findByRole('dialog', { name: 'Add test' });
      await user.type(within(dialog).getByRole('textbox', { name: 'Output' }), 'No.');
      await user.click(within(dialog).getByRole('button', { name: /^Expected result/ }));
      await user.click(await screen.findByRole('option', { name: 'Invalid' }));

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      await expectErrorInDialog('Add test', { header: 'Failed to create the test', message });
    });
  });

  describe('Edit test', () => {
    it('should send the edit with the settings that it opened with', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTestsApi({ [`PUT ${TEST_API}`]: { status: 204 } });
      renderApp(PAGE_PATH);
      const dialog = await openEdit(user);
      await user.clear(within(dialog).getByRole('spinbutton', { name: 'Confidence threshold' }));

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
      const threshold = within(dialog).getByRole('spinbutton', { name: 'Confidence threshold' });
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
      const threshold = within(dialog).getByRole('spinbutton', { name: 'Confidence threshold' });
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

  it('should cut a long text in the table, but keep the whole of it', async () => {
    // Arrange
    const output = 'Yes, you can. '.repeat(150);
    mockTestsApi({
      [`GET ${RESULTS_API}`]: testsBody([{ ...policyTest({ output }), result: null }]),
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    const text = await screen.findByText(output.trim());
    expect(text).toHaveClass('bedrock-clamped-text');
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

  describe('Generate', () => {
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

    it.each([
      ['has only rules about numbers', buildResults().definition, /not from rules about numbers/],
      [
        'has no rules',
        { version: '1.0', types: [], variables: [], rules: [] },
        /has no rules to generate/,
      ],
    ])(
      'should say why there are no scenarios when the policy %s',
      async (_, definition, reason) => {
        // Arrange
        const user = userEvent.setup();
        mockTestsApi({
          ...scenarioRoutes,
          [`GET ${SCENARIO_BUILD_API}/results`]: {
            body: { results: buildResults({ scenarios: null, definition }) },
          },
          [`POST ${BUILDS_API}`]: { status: 201, body: { buildWorkflow: SCENARIO_BUILD } },
        });
        renderApp(PAGE_PATH);

        // Act
        await user.click(await screen.findByRole('button', { name: 'Generate' }));

        // Assert
        const dialog = await screen.findByRole('dialog', {
          name: 'Generate test from policy rules',
        });
        expect(await within(dialog).findByText(reason)).toBeInTheDocument();
      },
    );

    async function clickOnceEnabled(user: UserEvent, dialog: HTMLElement, name: string) {
      const button = within(dialog).getByRole('button', { name });
      await waitFor(() => expect(button).toBeEnabled());
      await user.click(button);
    }

    it('should start a build, and save scenarios one after the other', async () => {
      // Arrange
      const user = userEvent.setup();
      const tests: PolicyTestWithResult[] = [];
      const fetchMock = mockTestsApi({
        ...scenarioRoutes,
        [`GET ${RESULTS_API}`]: () => testsBody([...tests]),
        [`POST ${BUILDS_API}`]: { status: 201, body: { buildWorkflow: SCENARIO_BUILD } },
        [`POST ${TESTS_API}`]: () => {
          const output = tests.length === 0 ? 'Scenario one.' : 'Scenario two.';
          const test = policyTest({ id: `TEST0000001${tests.length}`, input: null, output });
          tests.push({ ...test, result: null });
          return { status: 201, body: { test } };
        },
      });
      renderApp(PAGE_PATH);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Generate' }));
      const dialog = await screen.findByRole('dialog', { name: 'Generate test from policy rules' });
      await within(dialog).findByText('Scenario one.');
      await clickOnceEnabled(user, dialog, 'Save and add another');
      await within(dialog).findByText('Scenario two.');
      await clickOnceEnabled(user, dialog, 'Save and close');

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
      await user.click(await screen.findByRole('button', { name: 'Generate' }));
      const dialog = await screen.findByRole('dialog', { name: 'Generate test from policy rules' });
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

      // Act
      await user.click(await screen.findByRole('button', { name: 'Generate' }));

      // Assert
      expect(await screen.findByText('Failed to generate scenarios')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('should start a new build after the definition changed elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      let stored = definition();
      const fetchMock = mockTestsApi({
        ...scenarioRoutes,
        [`GET ${BUILDS_API}`]: { body: { buildWorkflows: [SCENARIO_BUILD, buildWorkflow()] } },
        [`GET ${DEFINITION_API}`]: () => ({ body: { definition: stored } }),
        [`POST ${BUILDS_API}`]: { status: 201, body: { buildWorkflow: SCENARIO_BUILD } },
      });
      renderApp(PAGE_PATH);
      await screen.findByRole('rowheader', { name: 'TEST00000001' });
      stored = definition({ rules: [] });

      // Act
      await user.click(screen.getByRole('button', { name: 'Generate' }));

      // Assert
      await screen.findByRole('dialog', { name: 'Generate test from policy rules' });
      expect(getRequestBodies(fetchMock, 'POST', BUILDS_API)).toEqual([
        { type: 'GENERATE_POLICY_SCENARIOS' },
      ]);
    });

    it('should open the scenarios that are being generated already', async () => {
      // Arrange
      const user = userEvent.setup();
      const running = { ...SCENARIO_BUILD, status: 'BUILDING' };
      const fetchMock = mockTestsApi({
        [`GET ${BUILDS_API}`]: { body: { buildWorkflows: [running, buildWorkflow()] } },
        [`GET ${SCENARIO_BUILD_API}`]: { body: { buildWorkflow: running } },
      });
      renderApp(PAGE_PATH);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Generate' }));

      // Assert
      const dialog = await screen.findByRole('dialog', { name: 'Generate test from policy rules' });
      expect(within(dialog).getByText('Generating policy scenarios...')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', BUILDS_API)).toHaveLength(0);
    });

    it('should open the running scenarios also when a newer build runs', async () => {
      // Arrange
      const user = userEvent.setup();
      const running = { ...SCENARIO_BUILD, status: 'BUILDING' };
      const newer = buildWorkflow({ id: 'newer', status: 'SCHEDULED' });
      const fetchMock = mockTestsApi({
        [`GET ${BUILDS_API}`]: { body: { buildWorkflows: [newer, running] } },
        [`GET ${SCENARIO_BUILD_API}`]: { body: { buildWorkflow: running } },
        [`GET ${TESTS_API}`]: testsBody([], null),
      });
      renderApp(PAGE_PATH);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Generate' }));

      // Assert
      const dialog = await screen.findByRole('dialog', { name: 'Generate test from policy rules' });
      expect(within(dialog).getByText('Generating policy scenarios...')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', BUILDS_API)).toHaveLength(0);
    });

    it('should wait for another build of the policy', async () => {
      // Arrange
      mockTestsApi({
        [`GET ${BUILDS_API}`]: {
          body: { buildWorkflows: [buildWorkflow({ id: 'other', status: 'BUILDING' })] },
        },
        [`GET ${TESTS_API}`]: testsBody([], null),
      });

      // Act
      renderApp(PAGE_PATH);

      // Assert
      const generate = await screen.findByRole('button', { name: 'Generate' });
      await waitFor(() => expect(generate).toHaveAttribute('aria-disabled', 'true'));
      expect(
        screen.getByText('A build is running. Generate scenarios when it has ended.'),
      ).toBeInTheDocument();
    });

    it('should save one scenario on a double click', async () => {
      // Arrange
      const user = userEvent.setup();
      const tests: PolicyTestWithResult[] = [];
      const fetchMock = mockTestsApi({
        ...scenarioRoutes,
        [`GET ${BUILDS_API}`]: { body: { buildWorkflows: [SCENARIO_BUILD, buildWorkflow()] } },
        [`GET ${RESULTS_API}`]: () => testsBody([...tests]),
        [`POST ${TESTS_API}`]: () => {
          const test = policyTest({ input: null, output: 'Scenario one.' });
          tests.push({ ...test, result: null });
          return { status: 201, body: { test } };
        },
      });
      renderApp(PAGE_PATH);
      await user.click(await screen.findByRole('button', { name: 'Generate' }));
      const dialog = await screen.findByRole('dialog', { name: 'Generate test from policy rules' });
      await within(dialog).findByText('Scenario one.');
      await clickOnceEnabled(user, dialog, 'Save and add another');
      const saveAnother = within(dialog).getByRole('button', { name: 'Save and add another' });
      await within(dialog).findByText('Scenario two.');

      // Act
      fireEvent.click(saveAnother, { detail: 2 });

      // Assert
      expect(within(dialog).getByText('Scenario two.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', TESTS_API)).toHaveLength(1);
    });
  });
});
