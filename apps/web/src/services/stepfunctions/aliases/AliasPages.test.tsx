import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { alias, stateMachineDetail, version } from '../stepfunctions-test-data';

const MACHINE = '/api/stepfunctions/state-machines/orders';
const PATH = '/stepfunctions/state-machines/orders';

type Routes = Parameters<typeof mockApi>[0];

function mockAliases(routes: Routes = {}) {
  return mockApi({
    [`GET ${MACHINE}`]: { body: { stateMachine: stateMachineDetail('orders') } },
    [`GET ${MACHINE}/versions`]: { body: { versions: [version('1'), version('2')] } },
    [`GET ${MACHINE}/aliases`]: { body: { aliases: [alias('live')] } },
    [`GET ${MACHINE}/aliases/live`]: { body: { alias: alias('live') } },
    [`GET ${MACHINE}/executions?qualifier=live`]: { body: { executions: [], nextToken: null } },
    [`POST ${MACHINE}/aliases`]: { status: 201, body: { alias: { name: 'live', arn: 'arn' } } },
    [`PATCH ${MACHINE}/aliases/live`]: { status: 204 },
    ...routes,
  });
}

async function choose(
  user: ReturnType<typeof userEvent.setup>,
  field: RegExp,
  option: string,
): Promise<void> {
  await user.click(await screen.findByRole('button', { name: field }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('CreateAliasPage', () => {
  it('should create an alias that splits the traffic between two versions', async () => {
    const user = userEvent.setup();
    const fetchMock = mockAliases();
    renderApp(`${PATH}/create-alias`);
    await user.type(await screen.findByRole('textbox', { name: 'Alias name' }), 'live');
    await choose(user, /First version/, '1');
    await user.click(screen.getByRole('checkbox', { name: 'Split traffic between two versions' }));
    await choose(user, /Second version/, '2');
    const weight = screen.getByRole('textbox', { name: 'Traffic percentage of the first version' });
    await user.clear(weight);
    await user.type(weight, '90');

    await user.click(screen.getByRole('button', { name: 'Create alias' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', `${MACHINE}/aliases`)).toEqual([
        {
          name: 'live',
          description: '',
          routes: [
            { version: '1', weight: 90 },
            { version: '2', weight: 10 },
          ],
        },
      ]),
    );
  });

  it('should not send a name of digits only or an alias without a version', async () => {
    const user = userEvent.setup();
    const fetchMock = mockAliases();
    renderApp(`${PATH}/create-alias`);
    await user.type(await screen.findByRole('textbox', { name: 'Alias name' }), '17');

    await user.click(screen.getByRole('button', { name: 'Create alias' }));

    expect(screen.getByRole('textbox', { name: 'Alias name' })).toBeInvalid();
    expect(screen.getByText('Choose a version.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${MACHINE}/aliases`)).toEqual([]);
  });
});

describe('EditAliasPage', () => {
  it('should send only the description when the routes stay', async () => {
    const user = userEvent.setup();
    const fetchMock = mockAliases();
    renderApp(`${PATH}/aliases/live/edit`);
    await user.type(await screen.findByRole('textbox', { name: /^Description/ }), 'Production');

    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', `${MACHINE}/aliases/live`)).toEqual([
        { description: 'Production' },
      ]),
    );
  });

  it('should send the routes with those that the form was opened with', async () => {
    const user = userEvent.setup();
    const fetchMock = mockAliases();
    renderApp(`${PATH}/aliases/live/edit`);
    await choose(user, /First version/, '2');

    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', `${MACHINE}/aliases/live`)).toEqual([
        {
          routes: [{ version: '2', weight: 100 }],
          loadedRoutes: [{ version: '1', weight: 100 }],
        },
      ]),
    );
  });
});

describe('AliasPage', () => {
  it('should show the versions of the alias and start an execution with it', async () => {
    const user = userEvent.setup();
    const fetchMock = mockAliases({
      [`POST ${MACHINE}/executions`]: {
        status: 201,
        body: { execution: { name: 'order-20', arn: 'arn' } },
      },
    });
    renderApp(`${PATH}/aliases/live`);
    expect(await screen.findByRole('link', { name: 'Version 1' })).toBeInTheDocument();

    await user.click((await screen.findAllByRole('button', { name: 'Start execution' }))[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Start execution' });
    await user.click(within(dialog).getByRole('button', { name: 'Start execution' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', `${MACHINE}/executions`)).toEqual([
        expect.objectContaining({ qualifier: 'live', input: '{}' }),
      ]),
    );
  });

  it('should delete the alias and go back to the list', async () => {
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockAliases({
      [`GET ${MACHINE}/aliases/live`]: () =>
        isDeleted
          ? { status: 404, body: errorBody('ResourceNotFound', 'No such alias') }
          : { body: { alias: alias('live') } },
      [`GET ${MACHINE}/aliases`]: () => ({ body: { aliases: isDeleted ? [] : [alias('live')] } }),
      [`DELETE ${MACHINE}/aliases/live`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(`${PATH}/aliases/live`);

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete alias' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Alias live was deleted.')).toBeInTheDocument();
    expect(await screen.findByText('No aliases')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${MACHINE}/aliases/live`)).toHaveLength(1);
  });

  it('should say that the alias does not exist', async () => {
    mockAliases({
      [`GET ${MACHINE}/aliases/live`]: {
        status: 404,
        body: errorBody('ResourceNotFound', 'No such alias'),
      },
    });

    renderApp(`${PATH}/aliases/live`);

    expect(await screen.findByText('Alias not found')).toBeInTheDocument();
  });
});

describe('VersionPage', () => {
  it('should show the settings of the version and its own definition', async () => {
    const user = userEvent.setup();
    const { definition, roleArn, logging, isTracingEnabled, kmsKeyId } =
      stateMachineDetail('orders');
    mockAliases({
      [`GET ${MACHINE}/versions/2`]: {
        body: {
          version: {
            ...version('2', { description: 'Second try' }),
            type: 'STANDARD',
            definition,
            roleArn,
            logging,
            isTracingEnabled,
            kmsKeyId,
          },
        },
      },
      [`GET ${MACHINE}/executions?qualifier=2`]: { body: { executions: [], nextToken: null } },
    });
    renderApp(`${PATH}/versions/2`);
    expect(await screen.findByText('Second try')).toBeInTheDocument();
    expect(await screen.findByText('No executions')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Definition' }));

    expect(screen.getByLabelText('Definition', { selector: 'pre' })).toHaveTextContent(
      'sqs:sendMessage',
    );
  });
});
