import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { CidrCollection } from '../route53-types';

const LIST_URL = '/api/route53/cidr-collections';
const LIST_PATH = '/route53/cidr-collections';
const OFFICE = { name: 'office', cidrBlocks: ['192.0.2.0/24'] };
const DESK = { name: 'desk', cidrBlocks: ['198.51.100.0/24', '2001:db8::/32'] };

function collection(change: Partial<CidrCollection> = {}): CidrCollection {
  return {
    id: 'collection-1',
    arn: 'arn:aws:route53:::cidrcollection/collection-1',
    name: 'places',
    version: 2,
    locations: [OFFICE, DESK],
    ...change,
  };
}

function mockCollections(state: { collections: CidrCollection[] }, routes: object = {}) {
  return mockApi({
    [LIST_URL]: () => ({ body: { cidrCollections: state.collections } }),
    ...routes,
  });
}

describe('CidrCollectionsPage', () => {
  it('should list the collections with the number of their locations and blocks', async () => {
    mockCollections({ collections: [collection()] });

    renderApp(LIST_PATH);

    const row = await screen.findByRole('row', { name: /collection-1/ });
    expect(within(row).getByRole('link', { name: 'places' })).toHaveAttribute(
      'href',
      `${LIST_PATH}/collection-1`,
    );
    expect(
      within(row)
        .getAllByRole('cell')
        .map(({ textContent }) => textContent),
    ).toEqual(expect.arrayContaining(['2', '3']));
  });
});

describe('CreateCidrCollectionPage', () => {
  it('should create a collection with its locations', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCollections(
      { collections: [] },
      {
        [LIST_URL]: ({ method }: { method: string }) =>
          method === 'POST'
            ? { status: 201, body: { collectionId: 'collection-1' } }
            : { body: { cidrCollections: [collection()] } },
      },
    );
    renderApp(`${LIST_PATH}/create`);

    // Act
    await user.type(await screen.findByRole('textbox', { name: /^Collection name/ }), 'places');
    await user.type(screen.getByRole('textbox', { name: /^CIDR location name/ }), 'desk');
    fireEvent.change(screen.getByRole('textbox', { name: /^CIDR blocks/ }), {
      target: { value: '198.51.100.0/24\n2001:db8::/32' },
    });
    await user.click(screen.getByRole('button', { name: 'Create CIDR collection' }));

    // Assert
    expect(await screen.findByText('CIDR collection places was created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_URL)).toEqual([
      { name: 'places', locations: [DESK] },
    ]);
  });

  it('should show no errors on a location that is added after a submit', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCollections({ collections: [] });
    renderApp(`${LIST_PATH}/create`);
    await user.click(await screen.findByRole('button', { name: 'Create CIDR collection' }));
    const nameFields = () => screen.getAllByRole('textbox', { name: /^CIDR location name/ });
    expect(nameFields()[0]).toBeInvalid();

    // Act
    await user.click(screen.getByRole('button', { name: 'Add CIDR location' }));

    // Assert
    expect(nameFields()).toHaveLength(2);
    expect(nameFields()[1]).not.toBeInvalid();
  });
});

describe('CidrCollectionPage', () => {
  it('should send the edited location next to the ones that the dialog opened with', async () => {
    // Arrange
    const user = userEvent.setup();
    const saveUrl = `${LIST_URL}/collection-1/locations`;
    const fetchMock = mockCollections(
      { collections: [collection()] },
      { [saveUrl]: { status: 204 } },
    );
    renderApp(`${LIST_PATH}/collection-1`);

    // Act
    await user.click(await screen.findByRole('radio', { name: /desk/ }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit CIDR location desk' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /^CIDR blocks/ }), {
      target: { value: '2001:db8::/32' },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('CIDR location desk was updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', saveUrl)).toEqual([
      {
        locations: [OFFICE, { name: 'desk', cidrBlocks: ['2001:db8::/32'] }],
        loaded: [OFFICE, DESK],
      },
    ]);
  });

  it('should keep the dialog and its text open when the emulator refuses a block', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCollections(
      { collections: [collection({ locations: [] })] },
      {
        [`${LIST_URL}/collection-1/locations`]: {
          status: 400,
          body: errorBody('InvalidInput', 'Invalid CIDR Prefix: 192.0.2.7/24'),
        },
      },
    );
    renderApp(`${LIST_PATH}/collection-1`);

    // Act
    const [openButton] = await screen.findAllByRole('button', { name: 'Create CIDR location' });
    await user.click(openButton as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'Create CIDR location' });
    await user.type(within(dialog).getByRole('textbox', { name: /^CIDR location name/ }), 'desk');
    const blocks = within(dialog).getByRole('textbox', { name: /^CIDR blocks/ });
    fireEvent.change(blocks, { target: { value: '192.0.2.7/24' } });
    await user.click(within(dialog).getByRole('button', { name: 'Create CIDR location' }));

    // Assert
    expect(
      await within(dialog).findByText(/Invalid CIDR Prefix: 192\.0\.2\.7\/24/),
    ).toBeInTheDocument();
    expect(blocks).toHaveValue('192.0.2.7/24');
  });

  it('should delete the collection and go back to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const state = { collections: [collection()] };
    mockCollections(state, {
      [`${LIST_URL}/collection-1`]: () => {
        state.collections = [];
        return { status: 204 };
      },
    });
    renderApp(`${LIST_PATH}/collection-1`);

    // Act
    const [deleteButton] = await screen.findAllByRole('button', { name: 'Delete' });
    await user.click(deleteButton as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: /^Delete CIDR collection/ });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('No CIDR collections')).toBeInTheDocument();
  });

  it('should say that a collection does not exist', async () => {
    mockCollections({ collections: [] });

    renderApp(`${LIST_PATH}/collection-1`);

    expect(await screen.findByText('CIDR collection not found')).toBeInTheDocument();
  });
});
