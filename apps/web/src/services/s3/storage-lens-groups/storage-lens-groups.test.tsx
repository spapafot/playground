import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { StorageLensGroup } from './storage-lens-groups-types';

const API = '/api/s3/storage-lens-groups';
const PAGE = '/s3/lens-groups';
const GROUP: StorageLensGroup = {
  name: 'logs',
  arn: 'arn:aws:s3:us-east-1:000000000000:storage-lens-group/logs',
  filter: {
    operator: 'or',
    prefixes: ['logs/', 'audit/'],
    suffixes: [],
    tags: [],
    objectAge: { min: 30, max: 90 },
    objectSize: null,
  },
  tags: { team: 'ops' },
};

describe('Storage Lens groups', () => {
  it('should open a group by its name', async () => {
    const user = userEvent.setup();
    mockApi({ [`${API}/logs`]: { body: { group: GROUP } } });
    renderApp(PAGE);

    expect(
      await screen.findByText(
        "Playground can't list Storage Lens groups. Enter a group's name to open it.",
      ),
    ).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Storage Lens group name' }), 'logs');
    await user.click(screen.getByRole('button', { name: 'View group' }));

    expect(await screen.findByText('logs/, audit/')).toBeInTheDocument();
    expect(screen.getByText('More than 30 and less than 90 days')).toBeInTheDocument();
    expect(screen.getByText('OR - objects match any filter')).toBeInTheDocument();
    expect(screen.getByText('team')).toBeInTheDocument();
  });

  it('should create a group with two filters joined by OR', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${API}`]: { status: 201, body: { group: { name: 'logs' } } },
      [`${API}/logs`]: { body: { group: GROUP } },
    });
    renderApp(`${PAGE}/create`);

    await user.click(await screen.findByRole('button', { name: 'Create Storage Lens group' }));
    expect(await screen.findByText('Choose at least one filter.')).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Storage Lens group name' }), 'logs');
    await user.click(screen.getByRole('checkbox', { name: /^Prefixes/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Age/ }));
    await user.click(screen.getByRole('radio', { name: /^OR/ }));
    await user.type(screen.getByRole('textbox', { name: 'Prefix 1' }), 'logs/');
    await user.type(screen.getByRole('spinbutton', { name: /Minimum object age/ }), '30');
    await user.click(screen.getByRole('button', { name: 'Create Storage Lens group' }));

    expect(
      await screen.findByText('Successfully created Storage Lens group "logs"'),
    ).toBeInTheDocument();
    // The new group opens right away, because the list page can't show it
    expect(await screen.findByText('logs/, audit/')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API)).toEqual([
      {
        name: 'logs',
        filter: {
          operator: 'or',
          prefixes: ['logs/'],
          suffixes: [],
          tags: [],
          objectAge: { min: 30 },
          objectSize: null,
        },
      },
    ]);
  });

  it('should mark only the empty prefix row', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp(`${PAGE}/create`);
    await user.type(
      await screen.findByRole('textbox', { name: 'Storage Lens group name' }),
      'logs',
    );
    await user.click(screen.getByRole('checkbox', { name: /^Prefixes/ }));
    await user.type(screen.getByRole('textbox', { name: 'Prefix 1' }), 'logs/');
    await user.click(screen.getByRole('button', { name: 'Add prefix' }));

    await user.click(screen.getByRole('button', { name: 'Create Storage Lens group' }));

    expect(await screen.findAllByText('Enter a prefix.')).toHaveLength(1);
    expect(screen.getByRole('textbox', { name: 'Prefix 1' })).not.toBeInvalid();
    expect(getRequestBodies(fetchMock, 'POST', API)).toEqual([]);
  });

  it('should save an edited filter', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`${API}/logs`]: { body: { group: GROUP } },
      [`PUT ${API}/logs`]: { status: 204 },
    });
    renderApp(`${PAGE}/group/logs/edit`);

    await user.click(await screen.findByRole('checkbox', { name: /^Age/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(getRequestBodies(fetchMock, 'PUT', `${API}/logs`)).toEqual([
        { filter: { ...GROUP.filter, objectAge: null }, loaded: GROUP.filter },
      ]);
    });
  });

  it('should delete a group after the confirmation', async () => {
    const user = userEvent.setup();
    mockApi({
      [`${API}/logs`]: { body: { group: GROUP } },
      [`DELETE ${API}/logs`]: { status: 204 },
    });
    renderApp(`${PAGE}/group/logs`);

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'logs');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(
      await screen.findByText('Successfully deleted Storage Lens group "logs"'),
    ).toBeInTheDocument();
  });
});
