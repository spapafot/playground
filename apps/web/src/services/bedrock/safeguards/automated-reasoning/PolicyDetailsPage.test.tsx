import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../../test/test-utils';
import {
  DEFINITION_HASH,
  POLICIES_API,
  POLICY_API,
  POLICY_ID,
  WORKFLOW_ID,
  buildResults,
  buildWorkflow,
  definition,
  policySummary,
  policyVersion,
} from '../safeguards-test-data';

const DETAILS_PATH = `/bedrock/automated-reasoning/${POLICY_ID}`;
const DETAILS_TAB_PATH = `${DETAILS_PATH}?tab=details`;
const BUILDS_API = `${POLICY_API}/build-workflows`;
const ANNOTATIONS_API = `${BUILDS_API}/${WORKFLOW_ID}/annotations`;
const VERSIONS_API = `${POLICY_API}/versions`;

function mockDetailsApi(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`GET ${POLICY_API}`]: { body: { policy: policySummary() } },
    [`GET ${BUILDS_API}`]: { body: { buildWorkflows: [buildWorkflow()] } },
    [`GET ${BUILDS_API}/${WORKFLOW_ID}/results`]: { body: { results: buildResults() } },
    [`GET ${POLICY_API}/definition`]: { body: { definition: definition() } },
    [`GET ${ANNOTATIONS_API}`]: { body: { annotationSet: { hash: 'hash', annotations: [] } } },
    [`GET ${VERSIONS_API}`]: { body: { versions: [policyVersion('1')] } },
    [`${POLICY_API}/tags`]: { body: { tags: {} } },
    [POLICIES_API]: { body: { policies: [policySummary()] } },
    ...routes,
  });
}

async function openMenuItem(user: UserEvent, menu: string, item: string): Promise<void> {
  // The handles that resize the "Actions" columns have the same name
  const [button] = await screen.findAllByRole('button', { name: menu });
  await user.click(button as HTMLElement);
  // A menu item with a second line has it in its name
  await user.click(await screen.findByRole('menuitem', { name: new RegExp(`^${item}`) }));
}

// jsdom has neither
afterEach(() => {
  Reflect.deleteProperty(URL, 'createObjectURL');
  Reflect.deleteProperty(URL, 'revokeObjectURL');
});

describe('PolicyDetailsPage', () => {
  it('should show the overview, the rules, the variables and the custom types', async () => {
    // Arrange
    const annotations = [
      {
        type: 'updateFromRulesFeedback',
        details: { feedback: 'Wrong', ruleIds: ['A00000000001'] },
      },
    ];
    mockDetailsApi({
      [`GET ${ANNOTATIONS_API}`]: { body: { annotationSet: { hash: 'hash', annotations } } },
    });

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-policy' })).toBeInTheDocument();
    expect(await screen.findByText('Active Build')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Policy Overview' })).toBeInTheDocument();
    expect(screen.getByText('Ingest content')).toBeInTheDocument();
    const rule = (await screen.findByRole('rowheader', { name: 'A00000000001' })).closest('tr');
    expect(within(rule as HTMLElement).getByRole('cell', { name: '1' })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'monthlyAccrual' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Integer' })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'EmploymentType' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'FULL_TIME, PART_TIME' })).toBeInTheDocument();
    expect(await screen.findByText('Unused: FULL_TIME')).toBeInTheDocument();
  });

  it('should show the builds in the details and the versions in their tab', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetailsApi();
    renderApp(DETAILS_PATH);

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Details' }));
    const build = await screen.findByRole('link', { name: WORKFLOW_ID });
    const document = screen.getByRole('cell', { name: 'leave-policy.txt' });
    await user.click(screen.getByRole('tab', { name: 'Saved Versions' }));

    // Assert
    expect(build).toHaveAttribute('href', `${DETAILS_PATH}/builds/${WORKFLOW_ID}`);
    expect(document).not.toBeInTheDocument();
    expect(await screen.findByRole('rowheader', { name: '1' })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'DRAFT' })).toBeInTheDocument();
  });

  it('should show the start of the definition hash and copy all of it', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetailsApi();
    renderApp(DETAILS_PATH);

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Details' }));
    await user.click(await screen.findByRole('button', { name: 'Copy Definition hash' }));

    // Assert
    expect(screen.getByText(`${DEFINITION_HASH.slice(0, 16)}...`)).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(DEFINITION_HASH);
  });

  it('should offer the document of the build as the source content', async () => {
    // Arrange
    const user = userEvent.setup();
    const sourceDocuments = [{ assetId: 'asset-1', name: 'leave-policy.txt' }];
    mockDetailsApi({
      [`GET ${BUILDS_API}/${WORKFLOW_ID}/results`]: {
        body: { results: buildResults({ sourceDocuments }) },
      },
    });
    renderApp(DETAILS_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Source content' }));

    // Assert
    expect(
      await screen.findByRole('button', { name: 'Download leave-policy.txt' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('grid', { name: 'Rules' })).not.toBeInTheDocument();
  });

  it('should lead from the old address of the tests to their tab', async () => {
    // Arrange
    mockDetailsApi({
      [`GET ${POLICY_API}/tests?buildWorkflowId=${WORKFLOW_ID}`]: {
        body: { buildWorkflowId: WORKFLOW_ID, tests: [] },
      },
    });

    // Act
    renderApp(`${DETAILS_PATH}/tests`);

    // Assert
    expect(await screen.findByText('No tests')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tests' })).toHaveAttribute('aria-selected', 'true');
  });

  it('should add an annotation to the latest build from the "Refine policy" menu', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi({ [`POST ${ANNOTATIONS_API}`]: { status: 204 } });
    renderApp(DETAILS_PATH);
    await screen.findByText('Active Build');

    // Act
    await openMenuItem(user, 'Refine policy', 'Add annotation');
    const dialog = await screen.findByRole('dialog', { name: 'Add annotation' });
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Describe rule' }),
      'Interns get 1 day.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Save annotation' }));

    // Assert
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(getRequestBodies(fetchMock, 'POST', ANNOTATIONS_API)).toEqual([
      { type: 'addRuleFromNaturalLanguage', naturalLanguage: 'Interns get 1 day.' },
    ]);
  });

  it('should not ask for a build when the last one has the stored definition', async () => {
    // Arrange
    const stored = definition();
    const built = definition({
      rules: stored.rules.map((rule) => ({ ...rule, alternateExpression: rule.expression })),
    });
    const fetchMock = mockDetailsApi({
      [`GET ${BUILDS_API}/${WORKFLOW_ID}/results`]: {
        body: { results: buildResults({ definition: built }) },
      },
    });

    // Act
    renderApp(DETAILS_PATH);
    await screen.findByRole('rowheader', { name: 'EmploymentType' });
    await waitFor(() =>
      expect(
        getRequestBodies(fetchMock, 'GET', `${BUILDS_API}/${WORKFLOW_ID}/results`),
      ).toHaveLength(1),
    );

    // Assert
    expect(screen.queryByRole('button', { name: 'Build definition' })).not.toBeInTheDocument();
  });

  it('should create a version from the definition hash it shows', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi({
      [`POST ${VERSIONS_API}`]: { status: 201, body: { version: policyVersion('2') } },
    });
    renderApp(DETAILS_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save as new version' }));

    // Assert
    expect(await screen.findByText('Version created successfully.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', VERSIONS_API)).toEqual([
      { definitionHash: DEFINITION_HASH },
    ]);
  });

  it('should save the definition as a JSON file', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetailsApi();
    const createObjectURL = vi.fn<(file: Blob) => string>(() => 'blob:definition');
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = () => undefined;
    renderApp(DETAILS_PATH);
    await screen.findByRole('rowheader', { name: 'monthlyAccrual' });

    // Act
    await openMenuItem(user, 'Actions', 'Export');

    // Assert
    const file = createObjectURL.mock.calls[0]?.[0] as Blob;
    const exported = JSON.parse(await file.text()) as { variables: Array<{ name: string }> };
    expect(exported.variables[0]?.name).toBe('monthlyAccrual');
  });

  it('should delete the policy from its details and open the list', async () => {
    // Arrange
    const deletePath = `${POLICY_API}?force=true`;
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi({ [`DELETE ${deletePath}`]: { status: 204 } });
    renderApp(DETAILS_TAB_PATH);
    await user.click(await screen.findByRole('button', { name: 'Delete policy' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete the entire policy' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Policy lc-policy deleted.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', deletePath)).toHaveLength(1);
  });

  it('should start another build from typed text', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi({
      [`POST ${BUILDS_API}`]: { status: 201, body: { buildWorkflow: buildWorkflow() } },
    });
    renderApp(DETAILS_TAB_PATH);
    await user.click(await screen.findByRole('button', { name: 'Start build' }));
    const dialog = await screen.findByRole('dialog', { name: 'Start build' });
    await user.click(within(dialog).getByRole('radio', { name: /^Text/ }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Source content' }), 'Rules.');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Start build' }));

    // Assert
    expect(
      await screen.findByText('The build of source-content.txt has started.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', BUILDS_API)).toEqual([
      {
        type: 'INGEST_CONTENT',
        document: { name: 'source-content.txt', contentType: 'txt', contentBase64: btoa('Rules.') },
      },
    ]);
  });

  describe('Edit definition', () => {
    const DEFINITION_API = `${POLICY_API}/definition`;
    const EDITED = {
      version: '1',
      types: [],
      variables: [{ name: 'days', type: 'INT', description: '' }],
      rules: [{ id: 'A00000000009', expression: '(> days 0)' }],
    };

    async function openEditor(user: UserEvent): Promise<HTMLElement> {
      await openMenuItem(user, 'Actions', 'Edit definition');
      const dialog = await screen.findByRole('dialog', { name: 'Edit definition' });
      return within(dialog).findByRole('textbox', { name: 'Policy definition' });
    }

    it('should save the definition with the opened one, then build it', async () => {
      // Arrange
      const user = userEvent.setup();
      const opened = definition();
      const fetchMock = mockDetailsApi({
        [`PUT ${DEFINITION_API}`]: { status: 204 },
        [`POST ${BUILDS_API}`]: { status: 201, body: { buildWorkflow: buildWorkflow() } },
      });
      renderApp(DETAILS_PATH);
      const editor = await openEditor(user);
      const shownText = (editor as HTMLTextAreaElement).value;
      fireEvent.change(editor, { target: { value: JSON.stringify(EDITED) } });

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await screen.findByText('The definition of lc-policy was saved. Its build has started.'),
      ).toBeInTheDocument();
      expect(shownText).not.toContain('null');
      expect(getRequestBodies(fetchMock, 'PUT', DEFINITION_API)).toEqual([
        { definition: EDITED, loaded: opened },
      ]);
      expect(getRequestBodies(fetchMock, 'POST', BUILDS_API)).toEqual([{ type: 'IMPORT_POLICY' }]);
    });

    it('should say how to build the saved definition when another build runs', async () => {
      // Arrange
      const user = userEvent.setup();
      let stored = definition();
      mockDetailsApi({
        [`GET ${DEFINITION_API}`]: () => ({ body: { definition: stored } }),
        [`PUT ${DEFINITION_API}`]: () => {
          stored = definition({ rules: [] });
          return { status: 204 };
        },
        [`POST ${BUILDS_API}`]: {
          status: 409,
          body: errorBody('ResourceInUseException', 'Existing build workflow in progress.'),
        },
      });
      renderApp(DETAILS_PATH);
      const editor = await openEditor(user);
      fireEvent.change(editor, { target: { value: JSON.stringify(EDITED) } });

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await screen.findByText(/^The definition of lc-policy was saved. Another build is running/),
      ).toBeInTheDocument();
      expect(
        await screen.findByText('The definition is newer than the last completed build'),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Build definition' })).toBeEnabled();
    });

    it('should say that the definition is saved when its build cannot start', async () => {
      // Arrange
      const user = userEvent.setup();
      mockDetailsApi({
        [`PUT ${DEFINITION_API}`]: { status: 204 },
        [`POST ${BUILDS_API}`]: {
          status: 400,
          body: errorBody('ValidationException', 'Policy is not valid.'),
        },
      });
      renderApp(DETAILS_PATH);
      const editor = await openEditor(user);
      fireEvent.change(editor, { target: { value: JSON.stringify(EDITED) } });

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText('The definition of lc-policy was saved.')).toBeInTheDocument();
      expect(screen.getByText('Failed to start the policy build')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('should refuse a text without a definition, and send nothing without a change', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockDetailsApi();
      renderApp(DETAILS_PATH);
      const editor = await openEditor(user);
      const stored = (editor as HTMLTextAreaElement).value;
      fireEvent.change(editor, { target: { value: '{"name":"x"}' } });

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const refusal = await screen.findByText(
        'The text holds no policy definition with types, variables or rules.',
      );
      fireEvent.change(editor, { target: { value: stored } });
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(refusal).not.toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', DEFINITION_API)).toHaveLength(0);
      expect(getRequestBodies(fetchMock, 'POST', BUILDS_API)).toHaveLength(0);
    });

    it('should show the stored definition after a change made elsewhere, then replace it', async () => {
      // Arrange
      const user = userEvent.setup();
      const changed = definition({ rules: [], version: '2' });
      const fetchMock = mockDetailsApi({
        ...changedElsewhere({
          read: `GET ${DEFINITION_API}`,
          save: `PUT ${DEFINITION_API}`,
          before: { definition: definition() },
          after: { definition: changed },
        }),
        [`POST ${BUILDS_API}`]: { status: 201, body: { buildWorkflow: buildWorkflow() } },
      });
      renderApp(DETAILS_PATH);
      const editor = await openEditor(user);
      fireEvent.change(editor, { target: { value: JSON.stringify(EDITED) } });

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      await screen.findByText(/^The definition changed since you opened this page/);
      const typedText = (editor as HTMLTextAreaElement).value;
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      await screen.findByText('The definition of lc-policy was saved. Its build has started.');
      expect(typedText).toBe(JSON.stringify(EDITED));
      expect(getRequestBodies(fetchMock, 'PUT', DEFINITION_API)[1]).toEqual({
        definition: EDITED,
        loaded: changed,
      });
    });
  });

  it('should show a refused build in its dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The policy has as many builds as Bedrock allows.';
    mockDetailsApi({
      [`POST ${BUILDS_API}`]: { status: 409, body: errorBody('TooManyBuilds', message) },
    });
    renderApp(DETAILS_TAB_PATH);
    await user.click(await screen.findByRole('button', { name: 'Start build' }));
    const dialog = await screen.findByRole('dialog', { name: 'Start build' });
    await user.click(within(dialog).getByRole('radio', { name: /^Text/ }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Source content' }), 'Leave rules');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Start build' }));

    // Assert
    await expectErrorInDialog('Start build', {
      header: 'Failed to start the policy build',
      message,
    });
  });

  it('should start no build while another one runs', async () => {
    mockDetailsApi({
      [`GET ${BUILDS_API}`]: { body: { buildWorkflows: [buildWorkflow({ status: 'BUILDING' })] } },
    });
    renderApp(DETAILS_TAB_PATH);

    await screen.findByRole('radio', { name: `Select build ${WORKFLOW_ID}` });

    expect(screen.getByRole('button', { name: 'Start build' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should cancel a running build', async () => {
    // Arrange
    const user = userEvent.setup();
    const cancelApi = `${BUILDS_API}/${WORKFLOW_ID}/cancel`;
    const fetchMock = mockDetailsApi({
      [`GET ${BUILDS_API}`]: { body: { buildWorkflows: [buildWorkflow({ status: 'BUILDING' })] } },
      [`POST ${cancelApi}`]: { status: 204 },
    });
    renderApp(DETAILS_TAB_PATH);
    await user.click(await screen.findByRole('radio', { name: `Select build ${WORKFLOW_ID}` }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    // Assert
    expect(await screen.findByText(`Cancelling build ${WORKFLOW_ID}.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', cancelApi)).toHaveLength(1);
  });

  it('should delete a build that has ended, in the state that the table shows', async () => {
    // Arrange
    const user = userEvent.setup();
    let builds = [buildWorkflow({ id: 'running', status: 'BUILDING' }), buildWorkflow()];
    const deletePath = `${BUILDS_API}/${WORKFLOW_ID}?updatedAt=${encodeURIComponent('2026-11-20T10:01:12.000Z')}`;
    const fetchMock = mockDetailsApi({
      [`GET ${BUILDS_API}`]: () => ({ body: { buildWorkflows: builds } }),
      [`DELETE ${deletePath}`]: () => {
        builds = builds.slice(0, 1);
        return { status: 204 };
      },
    });
    renderApp(DETAILS_TAB_PATH);
    const deleteButton = await screen.findByRole('button', { name: 'Delete build' });
    await user.click(await screen.findByRole('radio', { name: 'Select build running' }));
    expect(deleteButton).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('radio', { name: `Select build ${WORKFLOW_ID}` }));

    // Act
    await user.click(deleteButton);
    const dialog = await screen.findByRole('dialog', { name: 'Delete build' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Build ${WORKFLOW_ID} was deleted.`)).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole('radio', { name: `Select build ${WORKFLOW_ID}` }),
      ).not.toBeInTheDocument(),
    );
    expect(getRequestBodies(fetchMock, 'DELETE', deletePath)).toHaveLength(1);
  });

  it('should read the policy again when one of two builds has ended', async () => {
    // Arrange
    const newer = buildWorkflow({ id: 'newer', status: 'BUILDING' });
    let builds = [newer, buildWorkflow({ status: 'TESTING' })];
    const fetchMock = mockDetailsApi({
      [`GET ${BUILDS_API}`]: () => ({ body: { buildWorkflows: builds } }),
    });
    renderApp(DETAILS_TAB_PATH);
    const table = await screen.findByRole('table', { name: 'Build workflows' });
    await within(table).findByText('Testing');
    const readsBefore = getRequestBodies(fetchMock, 'GET', POLICY_API).length;

    // Act
    builds = [newer, buildWorkflow()];

    // Assert
    await within(table).findByText('Completed', {}, { timeout: 4000 });
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'GET', POLICY_API)).toHaveLength(readsBefore + 1),
    );
  });

  it('should show the not found state for an unknown policy id', async () => {
    // Arrange
    mockApi({
      [POLICY_API]: { status: 404, body: errorBody('ResourceNotFoundException', 'Missing') },
      [BUILDS_API]: { status: 404, body: errorBody('ResourceNotFoundException', 'Missing') },
    });

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    expect(await screen.findByText('Policy not found')).toBeInTheDocument();
  });
});

describe('EditPolicyPage', () => {
  it('should rename the policy and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi({
      [`PATCH ${POLICY_API}`]: { body: { policy: policySummary({ name: 'renamed' }) } },
    });
    renderApp(`${DETAILS_PATH}/edit`);
    const nameInput = await screen.findByPlaceholderText('My policy');
    expect(nameInput).toHaveValue('lc-policy');

    // Act
    await user.clear(nameInput);
    await user.type(nameInput, 'renamed');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Policy renamed updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', POLICY_API)).toEqual([{ name: 'renamed' }]);
  });

  it('should say that a description cannot be removed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi();
    renderApp(`${DETAILS_PATH}/edit`);
    await user.clear(await screen.findByRole('textbox', { name: /Description/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      screen.getByText('Enter a description. A policy keeps one once it has one.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', POLICY_API)).toEqual([]);
  });

  it('should send nothing when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi();
    renderApp(`${DETAILS_PATH}/edit`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-policy' })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', POLICY_API)).toEqual([]);
  });
});
