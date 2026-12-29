import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { DEFINITION, ROLE_ARN, stateMachineDetail, VALID } from '../stepfunctions-test-data';
import type { DefinitionValidation } from '../stepfunctions-types';

const ROOT = '/api/stepfunctions';
const MACHINES = `${ROOT}/state-machines`;
const CREATE_PATH = '/stepfunctions/create-state-machine';
const EDIT_PATH = '/stepfunctions/state-machines/orders/edit';
const NEW_ROLE_ARN = 'arn:aws:iam::000000000000:role/new-role';

const BROKEN: DefinitionValidation = {
  isValid: false,
  isTruncated: false,
  diagnostics: [
    {
      severity: 'ERROR',
      code: 'MISSING_TRANSITION_TARGET',
      message: 'Missing Next target: Nowhere',
      location: '/States/Check/Next',
      line: null,
      column: null,
    },
  ],
};

type Routes = Parameters<typeof mockApi>[0];

function mockEditor(routes: Routes = {}) {
  return mockApi({
    [`${ROOT}/definition-checks`]: { body: { validation: VALID } },
    [`${ROOT}/log-groups`]: { body: { logGroups: ['/aws/orders'] } },
    [`GET ${ROOT}/service-roles`]: {
      body: {
        roles: [
          {
            name: 'orders-role',
            arn: ROLE_ARN,
            servicePrincipals: ['states.amazonaws.com'],
            createdAt: null,
          },
          {
            name: 'function-role',
            arn: 'arn:aws:iam::000000000000:role/function-role',
            servicePrincipals: ['lambda.amazonaws.com'],
            createdAt: null,
          },
        ],
      },
    },
    [`POST ${ROOT}/service-roles`]: {
      status: 201,
      body: { role: { name: 'new-role', arn: NEW_ROLE_ARN, servicePrincipals: [] }, created: true },
    },
    [`POST ${MACHINES}`]: {
      status: 201,
      body: { stateMachine: { name: 'MyStateMachine', arn: 'arn' } },
    },
    [`GET ${MACHINES}/orders`]: { body: { stateMachine: stateMachineDetail('orders') } },
    [`PATCH ${MACHINES}/orders`]: { status: 204 },
    ...routes,
  });
}

function typeDefinition(text: string): void {
  fireEvent.change(screen.getByLabelText('Definition'), { target: { value: text } });
}

async function openConfig(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Config' }));
}

describe('CreateStateMachinePage', () => {
  it('should create a state machine with a new role for the calls of the definition', async () => {
    const user = userEvent.setup();
    const fetchMock = mockEditor();
    renderApp(CREATE_PATH);
    await screen.findByLabelText('Definition');
    typeDefinition(DEFINITION);
    expect(await screen.findByText('Step Functions finds no problem')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', MACHINES)).toEqual([
        {
          name: 'MyStateMachine',
          type: 'STANDARD',
          definition: DEFINITION,
          roleArn: NEW_ROLE_ARN,
          logging: { level: 'OFF', includesExecutionData: false, logGroupName: null },
          isTracingEnabled: false,
          kmsKeyId: null,
          tags: {},
          publishesVersion: false,
        },
      ]),
    );
    expect(getRequestBodies(fetchMock, 'POST', `${ROOT}/service-roles`)).toEqual([
      {
        roleName: expect.stringMatching(/^StepFunctions-MyStateMachine-role-\w+$/) as string,
        definition: DEFINITION,
        stateMachineName: 'MyStateMachine',
        features: [],
        kmsKeyId: '',
      },
    ]);
  });

  it('should show where the definition has an error and not save it', async () => {
    const user = userEvent.setup();
    const fetchMock = mockEditor({
      [`${ROOT}/definition-checks`]: ({ body }) => ({
        body: {
          validation: (body as { definition: string }).definition === DEFINITION ? BROKEN : VALID,
        },
      }),
    });
    renderApp(CREATE_PATH);
    await screen.findByLabelText('Definition');
    typeDefinition(DEFINITION);

    expect(
      await screen.findByText('Line 4, /States/Check/Next - MISSING_TRANSITION_TARGET'),
    ).toBeInTheDocument();
    await openConfig(user);
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(screen.getByText('Missing Next target: Nowhere')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', MACHINES)).toEqual([]);
  });

  it('should show the field that keeps the state machine from being created', async () => {
    const user = userEvent.setup();
    const fetchMock = mockEditor();
    renderApp(CREATE_PATH);
    await openConfig(user);
    await user.clear(screen.getByRole('textbox', { name: 'State machine name' }));
    await user.click(screen.getByRole('button', { name: 'Code' }));

    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(await screen.findByRole('textbox', { name: 'State machine name' })).toBeInvalid();
    expect(getRequestBodies(fetchMock, 'POST', MACHINES)).toEqual([]);
  });

  it('should turn on logging for an Express state machine, as the console does', async () => {
    const user = userEvent.setup();
    const fetchMock = mockEditor();
    renderApp(CREATE_PATH);
    await openConfig(user);

    await user.click(screen.getByRole('radio', { name: /^Express/ }));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', MACHINES)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'POST', MACHINES)[0]).toMatchObject({
      type: 'EXPRESS',
      logging: {
        level: 'ALL',
        includesExecutionData: true,
        logGroupName: '/aws/vendedlogs/states/MyStateMachine-Logs',
      },
    });
  });

  it('should offer only the roles that Step Functions can assume', async () => {
    const user = userEvent.setup();
    mockEditor();
    renderApp(CREATE_PATH);
    await openConfig(user);

    await user.click(screen.getByRole('button', { name: /^Execution role/ }));

    expect(await screen.findByRole('option', { name: /orders-role/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /function-role/ })).not.toBeInTheDocument();
  });

  it('should copy the definition and the settings of another state machine', async () => {
    const user = userEvent.setup();
    const fetchMock = mockEditor({
      [`GET ${MACHINES}/orders`]: {
        body: {
          stateMachine: stateMachineDetail('orders', {
            isTracingEnabled: true,
            tags: { team: 'shop' },
          }),
        },
      },
    });
    renderApp(`${CREATE_PATH}?copyFrom=orders`);
    expect(await screen.findByRole('heading', { name: 'orders-copy' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', MACHINES)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'POST', MACHINES)[0]).toMatchObject({
      name: 'orders-copy',
      definition: DEFINITION,
      roleArn: ROLE_ARN,
      isTracingEnabled: true,
      tags: {},
    });
  });
});

describe('EditStateMachinePage', () => {
  it('should have nothing to save and allow an execution before a change', async () => {
    mockEditor();

    renderApp(EDIT_PATH);

    expect(await screen.findByLabelText('Definition')).toHaveValue(DEFINITION);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Execute' })).toBeEnabled();
  });

  it('should send only the changed settings with what they replace', async () => {
    const user = userEvent.setup();
    const fetchMock = mockEditor();
    renderApp(EDIT_PATH);
    await openConfig(user);
    await user.click(screen.getByRole('button', { name: 'Additional configuration' }));
    await user.click(screen.getByRole('checkbox', { name: /^Enable X-Ray tracing/ }));

    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', `${MACHINES}/orders`)).toEqual([
        { isTracingEnabled: true, loaded: { isTracingEnabled: false } },
      ]),
    );
    expect(await screen.findByText('State machine orders was saved.')).toBeInTheDocument();
  });

  it('should keep what the user typed when the definition was changed elsewhere', async () => {
    const user = userEvent.setup();
    let stored = DEFINITION;
    const typed = DEFINITION.replace('"Send"', '"Deliver"');
    const fetchMock = mockEditor({
      [`GET ${MACHINES}/orders`]: () => ({
        body: { stateMachine: stateMachineDetail('orders', { definition: stored }) },
      }),
      [`PATCH ${MACHINES}/orders`]: ({ body }) =>
        (body as { loaded: { definition: string } }).loaded.definition === stored
          ? { status: 204 }
          : { status: 409, body: errorBody('ChangedSinceOpened', 'Changed since you opened it.') },
    });
    renderApp(EDIT_PATH);
    await screen.findByLabelText('Definition');
    typeDefinition(typed);
    stored = DEFINITION.replace('"Check"', '"Verify"');

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText(/The state machine/)).toBeInTheDocument();
    expect(screen.getByLabelText('Definition')).toHaveValue(typed);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', `${MACHINES}/orders`)).toHaveLength(2),
    );
    expect(getRequestBodies(fetchMock, 'PATCH', `${MACHINES}/orders`)[1]).toEqual({
      definition: typed,
      loaded: { definition: stored },
    });
  });

  it('should keep what the user types while a save runs, as a new change', async () => {
    const user = userEvent.setup();
    const [saved, later] = ['"Deliver"', '"Dispatch"'].map((name) =>
      DEFINITION.replace('"Send"', name),
    ) as [string, string];
    let stored = DEFINITION;
    let finishSave = () => {};
    const fetchMock = mockEditor({
      [`GET ${MACHINES}/orders`]: () => ({
        body: { stateMachine: stateMachineDetail('orders', { definition: stored }) },
      }),
      [`PATCH ${MACHINES}/orders`]: async ({ body }) => {
        await new Promise<void>((resolve) => {
          finishSave = resolve;
        });
        stored = (body as { definition: string }).definition;
        return { status: 204 };
      },
    });
    renderApp(EDIT_PATH);
    const editor = await screen.findByLabelText('Definition');
    typeDefinition(saved);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', `${MACHINES}/orders`)).toHaveLength(1),
    );

    typeDefinition(later);
    finishSave();

    expect(await screen.findByText('State machine orders was saved.')).toBeInTheDocument();
    // The same editor, so the cursor and the steps to undo stay too
    expect(screen.getByLabelText('Definition')).toBe(editor);
    expect(editor).toHaveValue(later);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', `${MACHINES}/orders`)[1]).toEqual({
        definition: later,
        loaded: { definition: saved },
      }),
    );
  });

  it('should delete the new role again when the save is refused', async () => {
    const user = userEvent.setup();
    const fetchMock = mockEditor({
      [`PATCH ${MACHINES}/orders`]: {
        status: 400,
        body: errorBody('InvalidDefinition', 'Not a state machine'),
      },
      [`DELETE ${ROOT}/service-roles/new-role`]: { status: 204 },
    });
    renderApp(EDIT_PATH);
    await openConfig(user);
    await user.click(screen.getByRole('button', { name: /^Execution role/ }));
    await user.click(await screen.findByRole('option', { name: 'Create new role' }));

    await user.click(screen.getByRole('button', { name: 'Save' }));

    const flash = await screen.findByText('Not a state machine');
    expect(flash).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${ROOT}/service-roles/new-role`)).toHaveLength(1);
  });

  it('should say that a state machine does not exist', async () => {
    mockEditor({
      [`GET ${MACHINES}/orders`]: {
        status: 404,
        body: errorBody('StateMachineDoesNotExist', 'No such state machine'),
      },
    });

    renderApp(EDIT_PATH);

    const alert = await screen.findByText('State machine not found');
    expect(within(document.body).getByText(/orders does not exist/)).toBeInTheDocument();
    expect(alert).toBeInTheDocument();
  });
});
