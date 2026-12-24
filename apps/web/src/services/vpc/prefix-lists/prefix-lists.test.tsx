import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, lateRoute, mockApi, renderApp } from '../../../test/test-utils';
import { validateEntries, validateMaxEntries, validateName } from './prefix-list-form';
import { LIST_ID, prefixList } from './prefix-list-test-data';

const LISTS_API = '/api/vpc/managed-prefix-lists';
const LIST_API = `${LISTS_API}/${LIST_ID}`;
const LIST_PATH = '/vpc/managed-prefix-lists';

const ENTRIES = {
  body: { version: 2, entries: [{ cidr: '10.0.0.0/16', description: 'Athens' }] },
};

const AWS_LIST = prefixList({
  prefixListId: 'pl-0aws',
  name: 'com.amazonaws.us-east-1.s3',
  maxEntries: null,
  version: null,
  ownerId: 'AWS',
  isAwsManaged: true,
});

async function openAction(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole('radio', { name: `Select ${LIST_ID}` }));
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.click(screen.getByRole('menuitem', { name }));
}

describe('Managed prefix lists list', () => {
  it('should disable every change of a list that AWS manages', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [LISTS_API]: { body: { prefixLists: [AWS_LIST] } } });
    renderApp(LIST_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select pl-0aws' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    const items = screen.getAllByRole('menuitem');
    expect(items).toHaveLength(5);
    for (const item of items) expect(item).toHaveAttribute('aria-disabled', 'true');
  });

  it('should refuse a size below the number of entries, then resize the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [LISTS_API]: { body: { prefixLists: [prefixList()] } },
      [`${LIST_API}/entries`]: {
        body: {
          version: 2,
          entries: [
            { cidr: '10.0.0.0/16', description: null },
            { cidr: '10.1.0.0/16', description: null },
          ],
        },
      },
      [`PUT ${LIST_API}/max-entries`]: { status: 204 },
    });
    renderApp(LIST_PATH);
    await openAction(user, 'Resize prefix list');
    const dialog = await screen.findByRole('dialog');
    const maxEntries = within(dialog).getByRole('textbox', { name: 'Max entries' });

    // Act
    await user.clear(maxEntries);
    await user.type(maxEntries, '1');
    await user.click(within(dialog).getByRole('button', { name: 'Resize' }));
    const error = await within(dialog).findByText('The list has 2 entries.');
    await user.type(maxEntries, '5');
    await user.click(within(dialog).getByRole('button', { name: 'Resize' }));

    // Assert
    expect(error).not.toBeInTheDocument();
    expect(
      await screen.findByText(`Prefix list ${LIST_ID} takes up to 15 entries now.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${LIST_API}/max-entries`)).toEqual([
      { maxEntries: 15 },
    ]);
  });

  it('should delete a list and keep the message after its row is gone', async () => {
    // Arrange
    const user = userEvent.setup();
    let prefixLists = [prefixList()];
    mockApi({
      '/api/services': lateRoute({ body: { services: [] } }),
      [LISTS_API]: () => ({ body: { prefixLists } }),
      [`DELETE ${LIST_API}`]: () => {
        prefixLists = [];
        return { status: 204 };
      },
    });
    renderApp(LIST_PATH);

    // Act
    await openAction(user, 'Delete prefix list');
    await user.type(await screen.findByRole('textbox', { name: /delete/i }), 'delete');
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Prefix list ${LIST_ID} was deleted.`)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('offices')).not.toBeInTheDocument());
  });
});

describe('Prefix list details', () => {
  it('should show the entries of an earlier version', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [LIST_API]: { body: { prefixList: prefixList() } },
      [`${LIST_API}/entries`]: ENTRIES,
      [`${LIST_API}/entries?version=1`]: {
        body: { version: 1, entries: [{ cidr: '10.9.0.0/16', description: null }] },
      },
    });
    renderApp(`${LIST_PATH}/${LIST_ID}`);
    await screen.findByText('10.0.0.0/16');

    // Act
    await user.click(screen.getByRole('button', { name: /^Version/ }));
    await user.click(await screen.findByRole('option', { name: 'Version 1' }));

    // Assert
    expect(await screen.findByText('10.9.0.0/16')).toBeInTheDocument();
    expect(screen.queryByText('10.0.0.0/16')).not.toBeInTheDocument();
  });

  it('should link the route tables and security groups that use the list', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [LIST_API]: { body: { prefixList: prefixList() } },
      [`${LIST_API}/entries`]: ENTRIES,
      [`${LIST_API}/associations`]: {
        body: {
          associations: [
            { resourceId: 'rtb-0app', ownerId: '000000000000' },
            { resourceId: 'sg-0web', ownerId: '000000000000' },
          ],
        },
      },
    });
    renderApp(`${LIST_PATH}/${LIST_ID}`);

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Associations' }));

    // Assert
    expect(await screen.findByRole('link', { name: 'rtb-0app' })).toHaveAttribute(
      'href',
      '/vpc/route-tables/rtb-0app',
    );
    expect(screen.getByRole('link', { name: 'sg-0web' })).toHaveAttribute(
      'href',
      '/ec2/security-groups/sg-0web',
    );
  });
});

describe('Create prefix list', () => {
  it('should send the entries as network addresses', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${LISTS_API}`]: { status: 201, body: { prefixList: prefixList() } },
      [LIST_API]: { body: { prefixList: prefixList() } },
      [`${LIST_API}/entries`]: ENTRIES,
    });
    renderApp(`${LIST_PATH}/create`);

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Prefix list name' }), 'offices');
    await user.click(screen.getByRole('button', { name: 'Add new entry' }));
    await user.type(screen.getByRole('textbox', { name: 'CIDR block of entry 1' }), '10.0.5.0/16');
    await user.type(screen.getByRole('textbox', { name: 'Description of entry 1' }), 'Athens');
    await user.click(screen.getByRole('button', { name: 'Create prefix list' }));

    // Assert
    expect(await screen.findByText(`Prefix list ${LIST_ID} was created.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LISTS_API)).toEqual([
      {
        name: 'offices',
        addressFamily: 'IPv4',
        maxEntries: 10,
        entries: [{ cidr: '10.0.0.0/16', description: 'Athens' }],
        tags: [],
      },
    ]);
  });
});

describe('Modify prefix list', () => {
  it('should save the entries with the version they were read from', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [LIST_API]: { body: { prefixList: prefixList() } },
      [`${LIST_API}/entries`]: ENTRIES,
      [`PATCH ${LIST_API}`]: { status: 204 },
    });
    renderApp(`${LIST_PATH}/${LIST_ID}/modify`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Remove entry 10.0.0.0/16' }));
    await user.click(screen.getByRole('button', { name: 'Add new entry' }));
    await user.type(screen.getByRole('textbox', { name: 'CIDR block of entry 1' }), '10.2.0.0/16');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(`Prefix list ${LIST_ID} was updated.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', LIST_API)).toEqual([
      { contents: { version: 2, entries: [{ cidr: '10.2.0.0/16', description: null }] } },
    ]);
  });
});

describe('Modify prefix list after a change elsewhere', () => {
  it('should send the version of the entries on the page, not the newer one of the details', async () => {
    // Arrange: the Tags tab loads the details again, but not the entries
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [LIST_API]: { body: { prefixList: prefixList({ version: 3 }) } },
      [`${LIST_API}/entries`]: ENTRIES,
      [`PATCH ${LIST_API}`]: { status: 204 },
    });
    renderApp(`${LIST_PATH}/${LIST_ID}/modify`);

    // Act
    await user.type(
      await screen.findByRole('textbox', { name: 'Description of entry 1' }),
      ' office',
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(`Prefix list ${LIST_ID} was updated.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', LIST_API)).toEqual([
      {
        contents: { version: 2, entries: [{ cidr: '10.0.0.0/16', description: 'Athens office' }] },
      },
    ]);
  });
});

describe('Restore prefix list', () => {
  it('should show the entries of the chosen version before it restores them', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [LIST_API]: { body: { prefixList: prefixList() } },
      [`${LIST_API}/entries`]: ENTRIES,
      [`${LIST_API}/entries?version=1`]: {
        body: { version: 1, entries: [{ cidr: '10.9.0.0/16', description: null }] },
      },
      [`POST ${LIST_API}/restore`]: { status: 204 },
    });
    renderApp(`${LIST_PATH}/${LIST_ID}/restore`);

    // Act
    await user.click(await screen.findByRole('button', { name: /^Prefix list version/ }));
    await user.click(await screen.findByRole('option', { name: 'Version 1' }));
    await screen.findByText('10.9.0.0/16');
    await user.click(screen.getByRole('button', { name: 'Restore prefix list' }));

    // Assert
    expect(
      await screen.findByText(`Prefix list ${LIST_ID} has the entries of version 1 again.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${LIST_API}/restore`)).toEqual([
      { version: 1, currentVersion: 2 },
    ]);
  });
});

describe('prefix list validation', () => {
  it('should refuse reserved names, sizes out of range and wrong or repeated blocks', () => {
    // Act
    const entryErrors = validateEntries(
      [
        { cidr: '10.0.0.0/16', description: '' },
        { cidr: '10.0.1.0/16', description: '' },
        { cidr: '2001:db8::/32', description: '' },
      ],
      'IPv4',
    );

    // Assert
    expect(validateName('com.amazonaws.mine')).toBe('The name cannot start with com.amazonaws.');
    expect(validateMaxEntries('1001', 0)).toBe('Enter a number from 1 to 1000.');
    expect(entryErrors.map((errors) => errors.cidr)).toEqual([
      undefined,
      'The list already has this CIDR block.',
      'Enter an IPv4 CIDR block such as 10.0.0.0/16.',
    ]);
  });
});
