import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { stackIdOf, stackSummary } from '../cloudformation-test-data';
import type { StackSummary } from '../cloudformation-types';

const LIST_PATH = '/cloudformation/stacks';
const LIST_API = 'GET /api/cloudformation/stacks';

const SHOP = stackSummary('shop', {
  description: 'Orders of the shop',
  createdTime: '2026-12-01T10:00:00.000Z',
});
const MAIL = stackSummary('mail', {
  status: 'ROLLBACK_COMPLETE',
  createdTime: '2026-12-02T10:00:00.000Z',
});
const NESTED = stackSummary('shop-queues', {
  parentId: stackIdOf('shop'),
  rootId: stackIdOf('shop'),
  createdTime: '2026-12-03T10:00:00.000Z',
});
const DELETED = stackSummary('old-shop', { status: 'DELETE_COMPLETE' });

function listOf(...stacks: StackSummary[]) {
  return { [LIST_API]: { body: { stacks } } };
}

async function shownStacks(): Promise<(string | null)[]> {
  const table = within(await screen.findByRole('grid', { name: 'Stacks' }));
  return table.getAllByRole('link').map(({ textContent }) => textContent);
}

describe('StacksPage', () => {
  it('should offer to create a stack when there is none', async () => {
    mockApi(listOf());
    renderApp(LIST_PATH);

    expect(await screen.findByText('No stacks to display')).toBeInTheDocument();
    const table = within(screen.getByRole('grid', { name: 'Stacks' }));
    expect(table.getByRole('link', { name: 'Create stack' })).toHaveAttribute(
      'href',
      '/cloudformation/stacks/create',
    );
  });

  it('should list the active stacks, newest first, with their nested ones', async () => {
    mockApi(listOf(SHOP, MAIL, NESTED, DELETED));
    renderApp(LIST_PATH);

    await screen.findByRole('link', { name: 'shop' });
    expect(await shownStacks()).toEqual(['shop-queues', 'mail', 'shop']);
    expect(screen.getByText('NESTED')).toBeInTheDocument();
    expect(screen.getByText('ROLLBACK_COMPLETE')).toBeInTheDocument();
    expect(screen.getByText('Orders of the shop')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'shop' })).toHaveAttribute(
      'href',
      `${LIST_PATH}/${encodeURIComponent(stackIdOf('shop'))}`,
    );
  });

  it('should show deleted stacks and keep the filter in the links', async () => {
    const user = userEvent.setup();
    mockApi(listOf(SHOP, DELETED));
    renderApp(LIST_PATH);
    await screen.findByRole('link', { name: 'shop' });

    await user.click(screen.getByRole('button', { name: /Filter status/ }));
    await user.click(await screen.findByRole('option', { name: 'Deleted' }));

    expect(await shownStacks()).toEqual(['old-shop']);
    expect(screen.getByRole('link', { name: 'old-shop' })).toHaveAttribute(
      'href',
      `${LIST_PATH}/${encodeURIComponent(stackIdOf('old-shop'))}?status=deleted`,
    );
  });

  it('should hide nested stacks', async () => {
    const user = userEvent.setup();
    mockApi(listOf(SHOP, NESTED));
    renderApp(LIST_PATH);
    await screen.findByRole('link', { name: 'shop' });

    await user.click(screen.getByRole('checkbox', { name: 'View nested' }));

    expect(await shownStacks()).toEqual(['shop']);
  });

  it('should search by name', async () => {
    const user = userEvent.setup();
    mockApi(listOf(SHOP, MAIL));
    renderApp(LIST_PATH);
    await screen.findByRole('link', { name: 'shop' });

    await user.type(screen.getByRole('searchbox', { name: 'Search by stack name' }), 'MAI');

    await waitFor(async () => expect(await shownStacks()).toEqual(['mail']));
    expect(screen.getAllByText('1 match')).not.toHaveLength(0);
  });

  it('should allow only the deletion of a stack whose creation was rolled back', async () => {
    const user = userEvent.setup();
    mockApi(listOf(MAIL));
    renderApp(LIST_PATH);
    expect(await screen.findByRole('button', { name: 'Delete stack' })).toBeDisabled();

    await user.click(await screen.findByRole('radio', { name: 'Select mail' }));

    expect(screen.getByRole('button', { name: 'Delete stack' })).toBeEnabled();
    const update = screen.getByRole('button', { name: 'Update stack' });
    expect(update).toHaveAttribute('aria-disabled', 'true');
    await user.hover(update);
    expect(await screen.findAllByText(/It can only be deleted/)).not.toHaveLength(0);
  });

  it('should say why the list could not be loaded and load it again', async () => {
    const user = userEvent.setup();
    let isDown = true;
    mockApi({
      [LIST_API]: () =>
        isDown
          ? { status: 500, body: errorBody('InternalFailure', 'The emulator broke.') }
          : { body: { stacks: [SHOP] } },
    });
    renderApp(LIST_PATH);
    expect(await screen.findByText('The emulator broke.')).toBeInTheDocument();
    expect(screen.queryByText('No stacks to display')).toBeNull();
    isDown = false;

    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('link', { name: 'shop' })).toBeInTheDocument();
    expect(screen.queryByText('The emulator broke.')).toBeNull();
  });
});
