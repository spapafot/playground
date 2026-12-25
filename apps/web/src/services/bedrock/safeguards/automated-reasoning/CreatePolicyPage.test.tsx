import { screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  POLICIES_API,
  POLICY_API,
  buildWorkflow,
  definition,
  policySummary,
} from '../safeguards-test-data';

const CREATE_PATH = '/bedrock/automated-reasoning/create';
const BUILDS_API = `${POLICY_API}/build-workflows`;
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/00000000-0000-0000-0000-000000000000';
const EXPORTED = {
  policyDefinition: { version: '1', rules: [{ id: 'A00000000001', expression: '(= x 1)' }] },
};

function mockCreateApi(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`POST ${POLICIES_API}`]: { status: 201, body: { policy: policySummary() } },
    [`POST ${BUILDS_API}`]: {
      status: 201,
      body: { buildWorkflow: buildWorkflow({ status: 'SCHEDULED' }) },
    },
    [POLICY_API]: { body: { policy: policySummary() } },
    [`GET ${BUILDS_API}`]: { body: { buildWorkflows: [buildWorkflow()] } },
    [`${POLICY_API}/definition`]: { body: { definition: definition() } },
    [`${POLICY_API}/versions`]: { body: { versions: [] } },
    [`${POLICY_API}/tags`]: { body: { tags: {} } },
    ...routes,
  });
}

async function typeName(user: UserEvent, name: string): Promise<void> {
  await user.type(await screen.findByPlaceholderText('My policy'), name);
}

async function importDefinition(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('radio', { name: /Import from existing policy/ }));
  await user.upload(
    screen.getByLabelText('Existing policy definitions'),
    new File([JSON.stringify(EXPORTED)], 'policy.json', { type: 'application/json' }),
  );
}

function base64(text: string): string {
  return btoa(text);
}

describe('CreatePolicyPage', () => {
  it('should show the console fields with a document source chosen', async () => {
    // Arrange
    mockCreateApi();

    // Act
    renderApp(CREATE_PATH);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create policy' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /New policy from a text document/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /^Document/ })).toBeChecked();
    expect(screen.getAllByText('Choose PDF or TXT file').length).toBeGreaterThan(0);
    expect(screen.getByText('Description can have up to 4000 characters.')).toBeInTheDocument();
  });

  it('should refuse a missing name and document without calling the API', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(CREATE_PATH);
    await screen.findByPlaceholderText('My policy');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create policy' }));

    // Assert
    expect(await screen.findByText('Enter a name.')).toBeInTheDocument();
    expect(screen.getByText('Choose a PDF or TXT file.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', POLICIES_API)).toHaveLength(0);
  });

  it('should create the policy, then build it from the typed text, and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(CREATE_PATH);
    await typeName(user, 'lc-policy');
    await user.type(screen.getByRole('textbox', { name: /Description/ }), 'HR leave rules');
    await user.click(screen.getByRole('radio', { name: /^Text/ }));
    await user.type(
      screen.getByRole('textbox', { name: 'Source content' }),
      'Part-timers accrue 0 days.',
    );
    await user.type(
      screen.getByRole('textbox', { name: /Describe the source content/ }),
      'An FAQ.',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create policy' }));

    // Assert
    expect(
      await screen.findByText(
        'Policy lc-policy created. The build of source-content.txt has started.',
      ),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Policy overview' }),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', POLICIES_API)).toEqual([
      { name: 'lc-policy', description: 'HR leave rules' },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', BUILDS_API)).toEqual([
      {
        type: 'INGEST_CONTENT',
        document: {
          name: 'source-content.txt',
          contentType: 'txt',
          contentBase64: base64('Part-timers accrue 0 days.'),
          description: 'An FAQ.',
        },
      },
    ]);
  });

  it('should build from an uploaded text file', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(CREATE_PATH);
    await typeName(user, 'lc-policy');
    await user.upload(
      screen.getByLabelText('Source content'),
      new File(['Full-timers accrue 2 days.'], 'leave.txt', { type: 'text/plain' }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create policy' }));

    // Assert
    await screen.findByText('Policy lc-policy created. The build of leave.txt has started.');
    expect(getRequestBodies(fetchMock, 'POST', BUILDS_API)).toEqual([
      {
        type: 'INGEST_CONTENT',
        document: {
          name: 'leave.txt',
          contentType: 'txt',
          contentBase64: base64('Full-timers accrue 2 days.'),
        },
      },
    ]);
  });

  it('should import a definition file and build the policy from it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(CREATE_PATH);
    await typeName(user, 'lc-policy');
    await importDefinition(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create policy' }));

    // Assert
    expect(
      await screen.findByText('Policy lc-policy created. Its build has started.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', POLICIES_API)).toEqual([
      { name: 'lc-policy', policyDefinition: EXPORTED.policyDefinition },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', BUILDS_API)).toEqual([{ type: 'IMPORT_POLICY' }]);
  });

  it('should extend an imported definition with an additional document', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(CREATE_PATH);
    await typeName(user, 'lc-policy');
    await importDefinition(user);
    await user.click(screen.getByRole('checkbox', { name: /Add a document to extend/ }));
    await user.click(screen.getByRole('radio', { name: /^Text/ }));
    await user.click(screen.getByRole('button', { name: 'Create policy' }));
    const missingText = await screen.findByText('Enter the source content.');
    await user.type(screen.getByRole('textbox', { name: 'Source content' }), 'More rules.');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create policy' }));

    // Assert
    await screen.findByText(
      'Policy lc-policy created. The build of source-content.txt has started.',
    );
    expect(missingText).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', POLICIES_API)).toEqual([
      { name: 'lc-policy', policyDefinition: EXPORTED.policyDefinition },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', BUILDS_API)).toEqual([
      {
        type: 'INGEST_CONTENT',
        document: {
          name: 'source-content.txt',
          contentType: 'txt',
          contentBase64: base64('More rules.'),
        },
      },
    ]);
  });

  it('should name the file that holds no definition and create nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp(CREATE_PATH);
    await typeName(user, 'lc-policy');
    await user.click(screen.getByRole('radio', { name: /Import from existing policy/ }));
    await user.upload(
      screen.getByLabelText('Existing policy definitions'),
      new File(['{"name":"x"}'], 'policy.json', { type: 'application/json' }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create policy' }));

    // Assert
    expect(
      await screen.findByText(
        'The file holds no policy definition with types, variables or rules.',
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', POLICIES_API)).toHaveLength(0);
  });

  it('should send the tags and the KMS key of the advanced settings', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi({ 'GET /api/kms/keys': { body: { keys: [] } } });
    renderApp(CREATE_PATH);
    await typeName(user, 'lc-policy');
    await importDefinition(user);
    await user.click(screen.getByRole('button', { name: 'Advanced settings' }));
    await user.click(screen.getByRole('radio', { name: /Choose a different AWS KMS key/ }));
    await user.click(screen.getByRole('button', { name: 'Advanced settings' }));
    await user.click(screen.getByRole('button', { name: 'Create policy' }));
    const missingKey = await screen.findByText('Choose a key or enter its ARN.');
    const isOpenAgain = screen
      .getByRole('button', { name: 'Advanced settings' })
      .getAttribute('aria-expanded');
    await user.type(screen.getByRole('combobox', { name: 'AWS KMS key' }), KEY_ARN);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create policy' }));

    // Assert
    await screen.findByText('Policy lc-policy created. Its build has started.');
    expect(missingKey).not.toBeInTheDocument();
    expect(isOpenAgain).toBe('true');
    expect(getRequestBodies(fetchMock, 'POST', POLICIES_API)).toEqual([
      { name: 'lc-policy', policyDefinition: EXPORTED.policyDefinition, kmsKeyArn: KEY_ARN },
    ]);
  });

  it('should show a refused policy above the buttons and start no build', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'an automated reasoning policy named lc-policy already exists';
    const fetchMock = mockCreateApi({
      [`POST ${POLICIES_API}`]: { status: 409, body: errorBody('ConflictException', message) },
    });
    renderApp(CREATE_PATH);
    await typeName(user, 'lc-policy');
    await importDefinition(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create policy' }));

    // Assert
    expect(await screen.findAllByText(message)).toHaveLength(1);
    expect(screen.getByPlaceholderText('My policy')).toHaveValue('lc-policy');
    expect(getRequestBodies(fetchMock, 'POST', BUILDS_API)).toHaveLength(0);
  });

  it('should open the policy and report the error when its build cannot start', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateApi({
      [`POST ${BUILDS_API}`]: {
        status: 409,
        body: errorBody('ResourceInUseException', 'Another build workflow is running.'),
      },
    });
    renderApp(CREATE_PATH);
    await typeName(user, 'lc-policy');
    await user.click(screen.getByRole('radio', { name: /^Text/ }));
    await user.type(screen.getByRole('textbox', { name: 'Source content' }), 'Rules.');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create policy' }));

    // Assert
    expect(await screen.findByText('Failed to start the policy build')).toBeInTheDocument();
    expect(screen.getByText('Policy lc-policy created.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-policy' })).toBeInTheDocument();
  });
});
