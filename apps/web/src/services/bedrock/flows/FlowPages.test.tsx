import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import {
  countNewRoles,
  DELETE_NEW_ROLE_ROUTE,
  nameNewRole,
} from '../components/bedrock-component-test-utils';
import {
  flow,
  FLOW_API,
  FLOW_PATH,
  flowAlias,
  FLOWS_API,
  FLOWS_PATH,
  flowSummary,
  ROLE_ARN,
} from './flow-test-data';

const ROLES_API = '/api/bedrock/service-roles';
const ALIASES_API = `${FLOW_API}/aliases`;
const ALIAS_API = `${ALIASES_API}/ALIAS12345`;
const VERSIONS_API = `${FLOW_API}/versions`;
const version = (number: string) => ({
  version: number,
  status: 'Prepared',
  createdAt: '2026-12-20T10:00:00.000Z',
});

function mockDetails(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`GET ${FLOW_API}`]: { body: { flow: flow() } },
    [`GET ${VERSIONS_API}`]: { body: { versions: [version('1'), version('2')] } },
    [`GET ${ALIASES_API}`]: { body: { aliases: [flowAlias()] } },
    [`GET ${FLOW_API}/tags`]: { body: { tags: { team: 'lc' } } },
    [`GET ${ROLES_API}`]: {
      body: {
        roles: [
          {
            name: 'lc-flow-role',
            arn: ROLE_ARN,
            servicePrincipals: ['bedrock.amazonaws.com'],
            createdAt: null,
          },
        ],
      },
    },
    ...routes,
  });
}

function mockList(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockDetails({ [`GET ${FLOWS_API}`]: { body: { flows: [flowSummary()] } }, ...routes });
}

async function openDialog(user: UserEvent, button: string, dialog: string) {
  await user.click((await screen.findAllByRole('button', { name: button }))[0]!);
  return within(await screen.findByRole('dialog', { name: dialog }));
}

describe('flow list', () => {
  it('should create the service role and then the flow', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockList({
      [`POST ${ROLES_API}`]: { status: 201, body: { role: { arn: ROLE_ARN } } },
      [`POST ${FLOWS_API}`]: { status: 201, body: { flow: flowSummary() } },
    });
    renderApp(FLOWS_PATH);

    // Act
    const dialog = await openDialog(user, 'Create flow', 'Create flow');
    const name = dialog.getByRole('textbox', { name: 'Name' });
    const suggestedName = (name as HTMLInputElement).value;
    await user.clear(name);
    await user.type(name, 'lc-flow');
    await user.click(dialog.getByRole('button', { name: 'Create flow' }));

    // Assert
    expect(suggestedName).toMatch(/^new-flow-\w+$/);
    expect(await screen.findByText('Flow lc-flow created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ROLES_API)).toEqual([
      { roleName: expect.stringMatching(/^AmazonBedrockExecutionRoleForFlows_\w+$/) },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', FLOWS_API)).toEqual([
      { name: 'lc-flow', roleArn: ROLE_ARN },
    ]);
  });

  it('should show in the dialog why a create failed, and delete the new role again', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockList({
      [`POST ${ROLES_API}`]: { status: 201, body: { role: { arn: ROLE_ARN } } },
      [`POST ${FLOWS_API}`]: { status: 409, body: errorBody('ConflictException', 'Name in use.') },
      ...DELETE_NEW_ROLE_ROUTE,
    });
    renderApp(FLOWS_PATH);
    const dialog = await openDialog(user, 'Create flow', 'Create flow');
    await nameNewRole(user);

    // Act
    await user.click(dialog.getByRole('button', { name: 'Create flow' }));
    await expectErrorInDialog('Create flow', {
      header: 'Failed to create flow',
      message: 'Name in use.',
    });
    await user.click(dialog.getByRole('button', { name: 'Create flow' }));

    // Assert
    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', FLOWS_API)).toHaveLength(2));
    await waitFor(() => expect(countNewRoles(fetchMock)).toEqual({ made: 2, deleted: 2 }));
  });

  it('should duplicate the selected flow under a new name', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockList({
      [`POST ${FLOW_API}/duplicate`]: { status: 201, body: { flow: flowSummary() } },
    });
    renderApp(FLOWS_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select lc-flow' }));

    // Act
    const dialog = await openDialog(user, 'Duplicate', 'Duplicate flow');
    await user.click(dialog.getByRole('button', { name: 'Duplicate' }));

    // Assert
    expect(await screen.findByText('Flow lc-flow duplicated as lc-flow-copy.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${FLOW_API}/duplicate`)).toEqual([
      { name: 'lc-flow-copy' },
    ]);
  });

  it('should delete the selected flow after a confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockList({ [`DELETE ${FLOW_API}`]: { status: 204 } });
    renderApp(FLOWS_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select lc-flow' }));

    // Act
    const dialog = await openDialog(user, 'Delete', 'Delete flow?');
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Flow lc-flow deleted.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(FLOW_API, expect.objectContaining({ method: 'DELETE' }));
  });
});

describe('flow details', () => {
  it('should show the nodes, the connections and what is wrong with them', async () => {
    // Arrange
    mockDetails({
      [`GET ${FLOW_API}`]: {
        body: {
          flow: flow({
            status: 'Failed',
            validations: [
              {
                severity: 'Error',
                message: 'Unknown target.',
                cause: null,
                node: null,
                connection: 'InputToOutput',
              },
            ],
          }),
        },
      },
    });

    // Act
    renderApp(FLOW_PATH);

    // Assert
    expect(await screen.findByRole('heading', { name: 'lc-flow', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Connection InputToOutput: Unknown target.')).toBeInTheDocument();
    const nodes = within(screen.getByRole('table', { name: 'Nodes' }));
    expect(nodes.getByRole('rowheader', { name: 'FlowInput' })).toBeInTheDocument();
    const connections = within(screen.getByRole('table', { name: 'Connections' }));
    expect(connections.getByText('FlowInput.document')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish version' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should say that a flow does not exist', async () => {
    // Arrange
    mockApi({ [`GET ${FLOW_API}`]: { status: 404, body: errorBody('NotFound', 'No flow.') } });

    // Act
    renderApp(FLOW_PATH);

    // Assert
    expect(await screen.findByText('Flow not found')).toBeInTheDocument();
  });

  it('should send only the description when nothing else was edited', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetails({ [`PATCH ${FLOW_API}`]: { body: { flow: flowSummary() } } });
    renderApp(FLOW_PATH);

    // Act
    const dialog = await openDialog(user, 'Edit flow details', 'Edit flow');
    await user.clear(dialog.getByRole('textbox', { name: /Description/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Flow lc-flow updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', FLOW_API)).toEqual([{ description: '' }]);
  });

  it('should keep the new role of a flow that was saved but not prepared', async () => {
    // Arrange
    const user = userEvent.setup();
    let roleArn = ROLE_ARN;
    const fetchMock = mockDetails({
      [`GET ${FLOW_API}`]: () => ({ body: { flow: flow({ roleArn }) } }),
      [`POST ${ROLES_API}`]: { status: 201, body: { role: { arn: `${ROLE_ARN}-new` } } },
      [`PATCH ${FLOW_API}`]: ({ body }) => {
        roleArn = (body as { roleArn: string }).roleArn;
        const message = 'The flow was saved, but it could not be prepared. Try again.';
        return { status: 400, body: errorBody('ValidationException', message) };
      },
      ...DELETE_NEW_ROLE_ROUTE,
    });
    renderApp(FLOW_PATH);

    // Act
    const dialog = await openDialog(user, 'Edit flow details', 'Edit flow');
    await user.click(dialog.getByRole('radio', { name: /Create and use a new service role/ }));
    await nameNewRole(user);
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await dialog.findByText(/The flow was saved/)).toBeInTheDocument();
    expect(countNewRoles(fetchMock)).toEqual({ made: 1, deleted: 0 });
  });

  it('should publish a version', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetails({ [`POST ${VERSIONS_API}`]: { status: 201, body: { version: version('3') } } });
    renderApp(FLOW_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Publish version' }));

    // Assert
    expect(await screen.findByText('Version 3 of lc-flow published.')).toBeInTheDocument();
  });

  it('should create an alias with a version of its own', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetails({
      [`POST ${ALIASES_API}`]: { status: 201, body: { alias: flowAlias({ version: '3' }) } },
    });
    renderApp(FLOW_PATH);

    // Act
    const dialog = await openDialog(user, 'Create alias', 'Create alias');
    await user.type(dialog.getByRole('textbox', { name: 'Name' }), 'prod');
    await user.click(dialog.getByRole('button', { name: 'Create alias' }));

    // Assert
    expect(await screen.findByText('Alias prod created for version 3.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ALIASES_API)).toEqual([{ name: 'prod' }]);
  });

  it('should name the version that a second save of an alias replaces', async () => {
    // Arrange
    const user = userEvent.setup();
    let storedVersion = '1';
    const fetchMock = mockDetails({
      [`GET ${ALIASES_API}`]: () => ({
        body: { aliases: [flowAlias({ version: storedVersion })] },
      }),
      [`PATCH ${ALIAS_API}`]: ({ body }) => {
        if ((body as { loaded: { version: string } }).loaded.version === '3') {
          return { body: { alias: flowAlias({ version: '2' }) } };
        }
        storedVersion = '3';
        return { status: 409, body: errorBody('ChangedSinceOpened', 'Changed.') };
      },
    });
    renderApp(FLOW_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select prod' }));
    const dialog = await openDialog(user, 'Edit alias', 'Edit alias');

    // Act
    await user.click(dialog.getByRole('button', { name: /Version 1/ }));
    await user.click(await dialog.findByRole('option', { name: 'Version 2' }));
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(await dialog.findByText(/The alias points to version 3 now/)).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Alias prod updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', ALIAS_API)).toEqual([
      { version: '2', loaded: { version: '1' } },
      { version: '2', loaded: { version: '3' } },
    ]);
  });

  it('should show a version and go back to the flow after its delete', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetails({
      [`GET ${VERSIONS_API}/2`]: { body: { flow: { ...flow(), version: '2' } } },
      [`DELETE ${VERSIONS_API}/2`]: { status: 204 },
    });
    renderApp(`${FLOW_PATH}/versions/2`);

    // Act
    const nodes = await screen.findByRole('table', { name: 'Nodes' });
    const dialog = await openDialog(user, 'Delete', 'Delete version?');
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(nodes).toBeInTheDocument();
    expect(await screen.findByText('Version 2 of lc-flow deleted.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Flow details' })).toBeInTheDocument();
  });
});
