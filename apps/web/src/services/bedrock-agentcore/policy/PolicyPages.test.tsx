import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { API, gateway, GATEWAY_ID } from '../tools/tools-test-data';
import {
  createAssociatedGateway,
  createEngine,
  createStoredPolicy,
  ENGINE_ARN,
  ENGINE_ID,
  OTHER_ENGINE_ARN,
  POLICY_API,
  POLICY_ID,
  STATEMENT,
  UPDATED_AT,
} from './policy-test-data';

const PAGE = '/bedrock-agentcore/policy';
const ENGINE_PAGE = `${PAGE}/${ENGINE_ID}`;
const POLICY_PAGE = `${ENGINE_PAGE}/policies/${POLICY_ID}`;
const TAGS = '/api/bedrock-agentcore/tags';
const SAVE_GATEWAY = `PATCH ${API.gateway(GATEWAY_ID)}`;
const NOT_ENFORCED = /enforces none of them: a gateway lets every call through/;

type MockRoutes = Parameters<typeof mockApi>[0];

const associated = createAssociatedGateway({ id: GATEWAY_ID });

function engineRoutes(overrides: MockRoutes = {}): MockRoutes {
  return {
    [POLICY_API.engines]: { body: { policyEngines: [createEngine()] } },
    [POLICY_API.engine]: { body: { policyEngine: createEngine() } },
    [POLICY_API.policies]: { body: { policies: [createStoredPolicy()] } },
    [POLICY_API.gateways]: { body: { gateways: [associated] } },
    [API.gateways]: { body: { gateways: [gateway()] } },
    [API.gateway(GATEWAY_ID)]: { body: { gateway: gateway() } },
    [TAGS]: { body: { tags: {} } },
    ...overrides,
  };
}

const row = async (name: RegExp) => within(await screen.findByRole('row', { name }));
const button = (name: string) => screen.getByRole('button', { name });

describe('PolicyPage', () => {
  it('should say that nothing is enforced and list the policy engines', async () => {
    mockApi(engineRoutes());
    renderApp(PAGE);
    const cells = await row(/lc_shop/);
    expect(cells.getByRole('link', { name: 'lc_shop' })).toHaveAttribute('href', ENGINE_PAGE);
    expect(cells.getByText(ENGINE_ID)).toBeVisible();
    expect(cells.getByText('Active')).toBeVisible();
    expect(screen.getByText(NOT_ENFORCED)).toBeVisible();
    expect(document.title).toBe('Policy | Amazon Bedrock AgentCore | us-east-1');
  });

  it('should tell what stands in the way of a deletion and what it leaves behind', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(engineRoutes());
    renderApp(PAGE);

    // Act
    await user.click((await row(/lc_shop/)).getByRole('radio'));
    await user.click(button('Delete'));

    // Assert
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Delete policy engine lc_shop' }),
    );
    expect(dialog.getByText(new RegExp(`Its ID is ${ENGINE_ID}`))).toBeVisible();
    expect(await dialog.findByText(/It has 1 policy\. Delete them first/)).toBeVisible();
    expect(await dialog.findByText(/1 gateway names it and will go on naming it/)).toBeVisible();
    expect(dialog.getByRole('button', { name: 'Confirm' })).toBeDisabled();
  });
});

describe('CreatePolicyEngineModal', () => {
  it('should suggest a name, check another one and create the policy engine', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      engineRoutes({
        [`POST ${POLICY_API.engines}`]: { status: 201, body: { policyEngine: createEngine() } },
      }),
    );
    renderApp(PAGE);
    await row(/lc_shop/);
    const [open] = screen.getAllByRole('button', { name: 'Create policy engine' });
    await user.click(open as HTMLElement);
    const dialog = within(await screen.findByRole('dialog', { name: 'Create policy engine' }));
    const name = dialog.getByRole('textbox', { name: 'Name' });
    const create = () => user.click(dialog.getByRole('button', { name: 'Create policy engine' }));
    expect(name).toHaveDisplayValue(/^PolicyEngine_\w{5}$/);

    // Act
    await user.clear(name);
    await user.type(name, 'lc-shop');
    await create();
    expect(getRequestBodies(fetchMock, 'POST', POLICY_API.engines)).toEqual([]);
    await user.clear(name);
    await user.type(name, 'lc_shop');
    await create();

    // Assert
    expect(await screen.findByText('Policy engine lc_shop is being created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', POLICY_API.engines)).toEqual([{ name: 'lc_shop' }]);
  });
});

describe('PolicyEngineDetailsPage', () => {
  it('should show the policies and the gateways of the policy engine', async () => {
    mockApi(engineRoutes());
    renderApp(ENGINE_PAGE);
    expect((await row(/lc_refunds/)).getByRole('link')).toHaveAttribute('href', POLICY_PAGE);
    expect((await row(/lc-agentcore-tools-gw/)).getByText('Enforce')).toBeVisible();
    expect(screen.getByText(NOT_ENFORCED)).toBeVisible();
  });

  it('should say that nothing was saved when the policy engine was deleted elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const gone = { status: 404, body: errorBody('ResourceNotFoundException', 'Not found') };
    mockApi(
      engineRoutes({
        [POLICY_API.engine]: () => (isDeleted ? gone : { body: { policyEngine: createEngine() } }),
        [`PATCH ${POLICY_API.engine}`]: gone,
      }),
    );
    renderApp(ENGINE_PAGE);
    await screen.findByText('The shop');
    await user.click(screen.getAllByRole('button', { name: 'Edit' })[0] as HTMLElement);
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit policy engine' }));
    isDeleted = true;

    // Act
    await user.type(dialog.getByRole('textbox'), ' of others');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Policy engine not found')).toBeVisible();
    expect(
      screen.getByText('Nothing was saved. It was deleted since you opened this page.'),
    ).toBeVisible();
  });

  it('should show the reasons of a failed status only', async () => {
    const statusReasons = ['Update initiated by user'];
    mockApi(
      engineRoutes({
        [POLICY_API.engine]: { body: { policyEngine: createEngine({ statusReasons }) } },
        [POLICY_API.policy]: {
          body: { policy: createStoredPolicy({ status: 'UPDATE_FAILED', statusReasons }) },
        },
      }),
    );
    const enginePage = renderApp(ENGINE_PAGE);
    expect(await screen.findByText('The shop')).toBeVisible();
    expect(screen.queryByText('Update initiated by user')).toBeNull();
    enginePage.unmount();
    renderApp(POLICY_PAGE);
    expect(await screen.findByText('Update initiated by user')).toBeVisible();
  });

  it('should save a description over one that was changed elsewhere, and name that one', async () => {
    // Arrange
    const user = userEvent.setup();
    const after = createEngine({ description: 'Theirs' });
    const fetchMock = mockApi(
      engineRoutes(
        changedElsewhere({
          read: POLICY_API.engine,
          save: `PATCH ${POLICY_API.engine}`,
          before: { policyEngine: createEngine() },
          after: { policyEngine: after },
          saved: { status: 200, body: { policyEngine: after } },
        }),
      ),
    );
    renderApp(ENGINE_PAGE);
    await screen.findByText('The shop');
    const [editEngine] = screen.getAllByRole('button', { name: 'Edit' });
    await user.click(editEngine as HTMLElement);
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit policy engine' }));
    const description = dialog.getByRole('textbox');
    const save = () => user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Act
    await user.clear(description);
    await save();
    expect(dialog.getByText('A description can be changed but not removed.')).toBeVisible();
    await user.type(description, 'Mine');
    await save();
    expect(await dialog.findByText('Description: Theirs')).toBeVisible();
    expect(description).toHaveValue('Mine');
    await save();

    // Assert
    expect(await screen.findByText('Policy engine lc_shop updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', POLICY_API.engine)).toEqual([
      { description: 'Mine', loaded: { description: 'The shop' } },
      { description: 'Mine', loaded: { description: 'Theirs' } },
    ]);
  });
});

describe('AssociateGatewayModal', () => {
  it('should name the policy engine that it replaces, also one that was set meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    const theirs = { arn: OTHER_ENGINE_ARN, mode: 'ENFORCE' } as const;
    const fetchMock = mockApi(
      engineRoutes(
        changedElsewhere({
          read: API.gateway(GATEWAY_ID),
          save: SAVE_GATEWAY,
          before: { gateway: gateway() },
          after: { gateway: gateway({ policyEngine: theirs }) },
          saved: { status: 200, body: { gateway: gateway() } },
        }),
      ),
    );
    renderApp(PAGE);
    await user.click((await row(/lc_shop/)).getByRole('radio'));
    const [, associate] = screen.getAllByRole('button', { name: 'Associate Gateway' });
    await user.click(associate as HTMLElement);
    const dialog = within(await screen.findByRole('dialog', { name: 'Associate Gateway' }));
    await user.click(dialog.getByRole('button', { name: /^Gateway/ }));
    await user.click(await screen.findByRole('option', { name: /lc-agentcore-tools-gw/ }));
    await user.click(dialog.getByRole('radio', { name: /Enforce/ }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Associate' }));
    expect(
      await dialog.findByText(/has the policy engine lc_other-abcdefghij .* Save again to use/),
    ).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'Associate' }));

    // Assert
    const saved = await screen.findByText(
      'Policy engine of gateway lc-agentcore-tools-gw updated.',
    );
    expect(saved).toBeVisible();
    const policyEngine = { arn: ENGINE_ARN, mode: 'ENFORCE' };
    expect(getRequestBodies(fetchMock, 'PATCH', API.gateway(GATEWAY_ID))).toEqual([
      { policyEngine, loaded: { policyEngine: null } },
      { policyEngine, loaded: { policyEngine: theirs } },
    ]);
  });

  it('should start from the stored mode and send nothing when it is left alone', async () => {
    // Arrange: the row still says Enforce
    const user = userEvent.setup();
    const policyEngine = { arn: ENGINE_ARN, mode: 'LOG_ONLY' } as const;
    const fetchMock = mockApi(
      engineRoutes({
        [API.gateway(GATEWAY_ID)]: { body: { gateway: gateway({ policyEngine }) } },
      }),
    );
    renderApp(ENGINE_PAGE);
    await user.click((await row(/lc-agentcore-tools-gw/)).getByRole('radio'));
    await user.click(button('Edit enforcement mode'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit enforcement mode' }));
    await waitFor(() => expect(dialog.getByRole('radio', { name: /Log only/ })).toBeChecked());

    // Act
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(screen.queryByRole('dialog', { name: 'Edit enforcement mode' })).toBeNull();
    expect(getRequestBodies(fetchMock, 'PATCH', API.gateway(GATEWAY_ID))).toEqual([]);
  });

  it('should change only the mode of an associated gateway', async () => {
    // Arrange
    const user = userEvent.setup();
    const current = { arn: ENGINE_ARN, mode: 'ENFORCE' } as const;
    const fetchMock = mockApi(
      engineRoutes({
        [API.gateway(GATEWAY_ID)]: { body: { gateway: gateway({ policyEngine: current }) } },
        [SAVE_GATEWAY]: { body: { gateway: gateway() } },
      }),
    );
    renderApp(ENGINE_PAGE);
    await user.click((await row(/lc-agentcore-tools-gw/)).getByRole('radio'));
    await user.click(button('Edit enforcement mode'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit enforcement mode' }));
    expect(dialog.getByRole('radio', { name: /Enforce/ })).toBeChecked();

    // Act
    await user.click(dialog.getByRole('radio', { name: /Log only/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('Policy engine of gateway lc-agentcore-tools-gw updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', API.gateway(GATEWAY_ID))).toEqual([
      { policyEngine: { arn: ENGINE_ARN, mode: 'LOG_ONLY' }, loaded: { policyEngine: current } },
    ]);
  });
});

describe('DisassociateGatewayModal', () => {
  it('should take the policy engine away, also after its mode was changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const before = { arn: ENGINE_ARN, mode: 'ENFORCE' } as const;
    const after = { arn: ENGINE_ARN, mode: 'LOG_ONLY' } as const;
    const fetchMock = mockApi(
      engineRoutes(
        changedElsewhere({
          read: API.gateway(GATEWAY_ID),
          save: SAVE_GATEWAY,
          before: { gateway: gateway({ policyEngine: before }) },
          after: { gateway: gateway({ policyEngine: after }) },
          saved: { status: 200, body: { gateway: gateway() } },
        }),
      ),
    );
    renderApp(ENGINE_PAGE);
    await user.click((await row(/lc-agentcore-tools-gw/)).getByRole('radio'));
    await user.click(button('Disassociate'));
    const dialog = within(await screen.findByRole('dialog', { name: 'Disassociate gateway' }));
    const confirm = () => user.click(dialog.getByRole('button', { name: 'Disassociate' }));

    // Act
    await confirm();
    expect(await dialog.findByText(/enforcement mode is now Log only/)).toBeVisible();
    await confirm();

    // Assert
    await screen.findByText(/no longer uses policy engine lc_shop/);
    expect(getRequestBodies(fetchMock, 'PATCH', API.gateway(GATEWAY_ID))).toEqual([
      { policyEngine: null, loaded: { policyEngine: before } },
      { policyEngine: null, loaded: { policyEngine: after } },
    ]);
  });

  it('should leave a gateway alone that has another policy engine by now', async () => {
    // Arrange
    const user = userEvent.setup();
    const policyEngine = { arn: OTHER_ENGINE_ARN, mode: 'ENFORCE' } as const;
    mockApi(
      engineRoutes({
        [API.gateway(GATEWAY_ID)]: { body: { gateway: gateway({ policyEngine }) } },
      }),
    );
    renderApp(ENGINE_PAGE);

    // Act
    await user.click((await row(/lc-agentcore-tools-gw/)).getByRole('radio'));
    await user.click(button('Disassociate'));

    // Assert
    const dialog = within(await screen.findByRole('dialog', { name: 'Disassociate gateway' }));
    expect(await dialog.findByText(/any more/)).toBeVisible();
    expect(dialog.getByRole('button', { name: 'Disassociate' })).toBeDisabled();
  });
});

describe('Policies', () => {
  it('should check the statement and create the policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const policy = createStoredPolicy();
    const fetchMock = mockApi(
      engineRoutes({
        [`POST ${POLICY_API.policies}`]: { status: 201, body: { policy } },
        [POLICY_API.policy]: { body: { policy } },
      }),
    );
    renderApp(`${ENGINE_PAGE}/policies/create`);
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'lc_refunds');
    const statement = screen.getByRole('textbox', { name: 'Cedar statement' });
    await user.type(statement, 'permit(a);');

    // Act
    await user.click(button('Create policy'));
    expect(getRequestBodies(fetchMock, 'POST', POLICY_API.policies)).toEqual([]);
    await user.clear(statement);
    await user.type(statement, STATEMENT);
    await user.click(screen.getByRole('radio', { name: /Log only/ }));
    await user.click(button('Create policy'));

    // Assert
    expect(await screen.findByText('Policy lc_refunds is being created.')).toBeVisible();
    expect(await screen.findByLabelText('Policy statement')).toHaveTextContent(STATEMENT);
    expect(getRequestBodies(fetchMock, 'POST', POLICY_API.policies)).toEqual([
      { name: 'lc_refunds', enforcementMode: 'LOG_ONLY', statement: STATEMENT },
    ]);
  });

  it('should send only the change, and name what a second save replaces', async () => {
    // Arrange
    const user = userEvent.setup();
    const later = '2026-12-22T10:00:00.000Z';
    const mine = 'forbid(principal, action, resource is AgentCore::Gateway);';
    const after = createStoredPolicy({
      updatedAt: later,
      enforcementMode: 'LOG_ONLY',
      statement: 'permit(principal, action, resource == AgentCore::Gateway::"other");',
    });
    const fetchMock = mockApi(
      engineRoutes(
        changedElsewhere({
          read: POLICY_API.policy,
          save: `PATCH ${POLICY_API.policy}`,
          before: { policy: createStoredPolicy() },
          after: { policy: after },
          saved: { status: 200, body: { policy: after } },
        }),
      ),
    );
    renderApp(`${POLICY_PAGE}/edit`);
    const statement = await screen.findByRole('textbox', { name: 'Cedar statement' });
    await user.clear(statement);
    await user.type(statement, mine);

    // Act
    await user.click(button('Save changes'));
    expect(await screen.findByText(`Cedar statement: ${after.statement}`)).toBeVisible();
    expect(statement).toHaveValue(mine);
    expect(screen.getByRole('radio', { name: /Log only/ })).toBeChecked();
    await user.click(button('Save changes'));

    // Assert
    expect(await screen.findByText('Policy lc_refunds updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', POLICY_API.policy)).toEqual([
      { statement: mine, loaded: { updatedAt: UPDATED_AT } },
      { statement: mine, loaded: { updatedAt: later } },
    ]);
  });
});
