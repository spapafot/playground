import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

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
  buildWorkflow,
  definition,
  policySummary,
  policyVersion,
} from '../safeguards-test-data';

const DETAILS_PATH = `/bedrock/automated-reasoning/${POLICY_ID}`;
const BUILDS_API = `${POLICY_API}/build-workflows`;
const VERSIONS_API = `${POLICY_API}/versions`;

function mockDetailsApi(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`GET ${POLICY_API}`]: { body: { policy: policySummary() } },
    [`GET ${BUILDS_API}`]: { body: { buildWorkflows: [buildWorkflow()] } },
    [`${POLICY_API}/definition`]: { body: { definition: definition() } },
    [`GET ${VERSIONS_API}`]: { body: { versions: [policyVersion('1')] } },
    [`${POLICY_API}/tags`]: { body: { tags: {} } },
    [POLICIES_API]: { body: { policies: [policySummary()] } },
    ...routes,
  });
}

describe('PolicyDetailsPage', () => {
  it('should show the overview, the builds, the definition and the versions', async () => {
    // Arrange
    mockDetailsApi();

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-policy' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Policy overview' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: WORKFLOW_ID })).toHaveAttribute(
      'href',
      `${DETAILS_PATH}/builds/${WORKFLOW_ID}`,
    );
    expect(screen.getByRole('cell', { name: 'leave-policy.txt' })).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(await screen.findByRole('rowheader', { name: 'EmploymentType' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'FULL_TIME, PART_TIME' })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'A00000000001' })).toBeInTheDocument();
    expect(await screen.findByRole('rowheader', { name: 'Version 1' })).toBeInTheDocument();
  });

  it('should create a version from the definition hash it shows', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi({
      [`POST ${VERSIONS_API}`]: { status: 201, body: { version: policyVersion('2') } },
    });
    renderApp(DETAILS_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create version' }));

    // Assert
    expect(await screen.findByText('Version 2 of lc-policy created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', VERSIONS_API)).toEqual([
      { definitionHash: DEFINITION_HASH },
    ]);
  });

  it('should start another build from typed text', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailsApi({
      [`POST ${BUILDS_API}`]: { status: 201, body: { buildWorkflow: buildWorkflow() } },
    });
    renderApp(DETAILS_PATH);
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

  it('should show a refused build in its dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'Two builds of this policy run already.';
    mockDetailsApi({
      [`POST ${BUILDS_API}`]: {
        status: 400,
        body: errorBody('ServiceQuotaExceededException', message),
      },
    });
    renderApp(DETAILS_PATH);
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

  it('should cancel a running build', async () => {
    // Arrange
    const user = userEvent.setup();
    const cancelApi = `${BUILDS_API}/${WORKFLOW_ID}/cancel`;
    const fetchMock = mockDetailsApi({
      [`GET ${BUILDS_API}`]: { body: { buildWorkflows: [buildWorkflow({ status: 'BUILDING' })] } },
      [`POST ${cancelApi}`]: { status: 204 },
    });
    renderApp(DETAILS_PATH);
    await user.click(await screen.findByRole('radio', { name: `Select build ${WORKFLOW_ID}` }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    // Assert
    expect(await screen.findByText(`Cancelling build ${WORKFLOW_ID}.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', cancelApi)).toHaveLength(1);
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
