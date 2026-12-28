import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { doubleClickAroundAnswer } from '../../components/bedrock-component-test-utils';
import {
  buildWorkflow,
  POLICIES_API,
  POLICY_API,
  POLICY_ID,
  policySummary,
} from '../safeguards-test-data';

const LIST_PATH = '/bedrock/automated-reasoning';
const DELETE_API = `${POLICY_API}?force=true`;

describe('PoliciesListPage', () => {
  it('should list each policy with its description and the console overview', async () => {
    // Arrange
    mockApi({
      [POLICIES_API]: {
        body: {
          policies: [
            policySummary(),
            policySummary({ id: 'zzz123zzz456', name: 'other', description: null }),
          ],
        },
      },
    });

    // Act
    renderApp(LIST_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: 'lc-policy' })).toHaveAttribute(
      'href',
      `/bedrock/automated-reasoning/${POLICY_ID}`,
    );
    expect(screen.getByText('HR leave rules')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Policies/ })).toHaveTextContent('(2)');
    expect(screen.getByText('Generate a policy from a source document')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View' })).toBeDisabled();
  });

  it('should show the empty state with the create action', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [POLICIES_API]: { body: { policies: [] } } });
    renderApp(LIST_PATH);
    expect(await screen.findByText('There are currently no policy resources.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create sample policy' })).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Create from source content' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create policy' }),
    ).toBeInTheDocument();
  });

  it('should create a sample policy with a free name, build it and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const buildsApi = `${POLICY_API}/build-workflows`;
    const taken = policySummary({ name: 'Sample remote work policy' });
    const fetchMock = mockApi({
      [`GET ${POLICIES_API}`]: { body: { policies: [taken] } },
      [`POST ${POLICIES_API}`]: {
        status: 201,
        body: { policy: policySummary({ name: 'Sample remote work policy 2' }) },
      },
      [`GET ${buildsApi}`]: { body: { buildWorkflows: [] } },
      [`POST ${buildsApi}`]: { status: 201, body: { buildWorkflow: buildWorkflow() } },
      [POLICY_API]: { body: { policy: policySummary({ name: 'Sample remote work policy 2' }) } },
    });
    renderApp(LIST_PATH);
    await screen.findByRole('link', { name: 'Sample remote work policy' });

    // Act
    await user.click(screen.getByRole('button', { name: 'More ways to create a policy' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Create sample policy' }));

    // Assert
    expect(
      await screen.findByText(
        'Policy Sample remote work policy 2 created. The build of remote-work-policy.txt has started.',
      ),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sample remote work policy 2' }),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', POLICIES_API)).toEqual([
      expect.objectContaining({
        name: 'Sample remote work policy 2',
        policyDefinition: expect.objectContaining({
          rules: expect.arrayContaining([expect.objectContaining({ id: 'REMOTEWORK01' })]),
        }),
      }),
    ]);
    expect(getRequestBodies(fetchMock, 'POST', buildsApi)).toEqual([
      expect.objectContaining({ type: 'INGEST_CONTENT' }),
    ]);
  });

  it('should ask once for a sample policy when the button is double-clicked', async () => {
    // Arrange
    const message = 'The account has as many policies as Bedrock allows.';
    const fetchMock = mockApi({
      [`GET ${POLICIES_API}`]: { body: { policies: [] } },
      [`POST ${POLICIES_API}`]: {
        status: 400,
        body: errorBody('ServiceQuotaExceededException', message),
      },
    });
    renderApp(LIST_PATH);
    await screen.findByText('There are currently no policy resources.');

    // Act
    await doubleClickAroundAnswer('Create sample policy', message);

    // Assert
    expect(getRequestBodies(fetchMock, 'POST', POLICIES_API)).toHaveLength(1);
  });

  it('should delete the selected policy with force', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [POLICIES_API]: { body: { policies: [policySummary()] } },
      [`DELETE ${DELETE_API}`]: { status: 204 },
    });
    renderApp(LIST_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select lc-policy' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete the entire policy' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Policy lc-policy deleted.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', DELETE_API)).toHaveLength(1);
  });

  it('should show why a policy that a guardrail uses cannot be deleted', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [POLICIES_API]: { body: { policies: [policySummary()] } },
      [`DELETE ${DELETE_API}`]: {
        status: 409,
        body: errorBody('PolicyInUse', 'Nothing was deleted, because guardrails use the policy.'),
      },
    });
    renderApp(LIST_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select lc-policy' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete the entire policy' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Failed to delete policy')).toBeInTheDocument();
    expect(
      screen.getByText('Nothing was deleted, because guardrails use the policy.'),
    ).toBeInTheDocument();
  });
});
