import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { stateMachineSummary } from '../stepfunctions-test-data';

const PATH = '/stepfunctions/state-machines';
const LIST = '/api/stepfunctions/state-machines';

function mockList() {
  return mockApi({
    [LIST]: {
      body: {
        stateMachines: [
          stateMachineSummary('orders'),
          stateMachineSummary('clicks', { type: 'EXPRESS' }),
          stateMachineSummary('old', { status: 'DELETING' }),
        ],
      },
    },
    '/api/stepfunctions/execution-counts': {
      body: { counts: { orders: { SUCCEEDED: 7, FAILED: 2 } } },
    },
    [`DELETE ${LIST}/orders`]: { status: 204 },
  });
}

describe('StateMachinesPage', () => {
  it('should list the state machines with their type and status', async () => {
    mockList();

    renderApp(PATH);

    const row = (await screen.findByRole('link', { name: 'orders' })).closest('tr')!;
    expect(within(row).getByText('Standard')).toBeInTheDocument();
    expect(within(row).getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('(3)')).toBeInTheDocument();
  });

  it('should show only the state machines of the chosen type', async () => {
    const user = userEvent.setup();
    mockList();
    renderApp(PATH);
    await screen.findByRole('link', { name: 'orders' });

    await user.click(screen.getByRole('button', { name: 'Type Any type' }));
    await user.click(await screen.findByRole('option', { name: 'Express' }));

    expect(screen.getByRole('link', { name: 'clicks' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'orders' })).not.toBeInTheDocument();
  });

  it('should read the execution counts only when the user asks for them', async () => {
    const user = userEvent.setup();
    const fetchMock = mockList();
    renderApp(PATH);
    const link = await screen.findByRole('link', { name: 'orders' });
    expect(getRequestBodies(fetchMock, 'GET', '/api/stepfunctions/execution-counts')).toEqual([]);

    await user.click(screen.getByRole('checkbox', { name: 'View execution counts' }));

    const row = link.closest('tr')!;
    expect(await within(row).findByText('7')).toBeInTheDocument();
    expect(within(row).getByText('2')).toBeInTheDocument();
  });

  it('should delete the selected state machine once its name is typed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockList();
    renderApp(PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select orders' }));

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete state machine' });
    await user.type(within(dialog).getByRole('textbox'), 'orders');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'DELETE', `${LIST}/orders`)).toHaveLength(1),
    );
    expect(await screen.findByText(/State machine orders is being deleted/)).toBeInTheDocument();
  });

  it('should not edit or delete a state machine that is being deleted', async () => {
    const user = userEvent.setup();
    mockList();
    renderApp(PATH);

    await user.click(await screen.findByRole('radio', { name: 'Select old' }));

    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
    expect(screen.getByRole('link', { name: 'View details' })).toBeInTheDocument();
  });

  it('should offer to load the list again after an error', async () => {
    const user = userEvent.setup();
    let isBroken = true;
    mockApi({
      [LIST]: () =>
        isBroken
          ? { status: 500, body: errorBody('InternalError', 'Out of order') }
          : { body: { stateMachines: [stateMachineSummary('orders')] } },
    });
    renderApp(PATH);
    expect(await screen.findByText('Out of order')).toBeInTheDocument();

    isBroken = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('link', { name: 'orders' })).toBeInTheDocument();
  });

  it('should say that there are no state machines', async () => {
    mockApi({ [LIST]: { body: { stateMachines: [] } } });

    renderApp(PATH);

    expect(await screen.findByText('No state machines')).toBeInTheDocument();
  });
});
