import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { catalogRoutes } from '../lightsail-test-data';
import { DISTRIBUTIONS_API, testDistribution } from '../networking/networking-test-data';
import { testWebAddress, WEB_ADDRESSES_API, webAddressApi } from './web-addresses-test-data';
import type { WebAddressSummary } from './web-addresses-types';

const PAGE = '/lightsail/web-addresses';
const CDN = { arn: 'arn:cdn', name: 'cdn' };
const OTHER_CDN = { arn: 'arn:other', name: 'other-cdn' };
const attached = testWebAddress({ state: 'ATTACHED', attachedResource: CDN });

type Routes = Parameters<typeof mockApi>[0];

function mockPage(webAddresses: WebAddressSummary[], extra: Routes = {}) {
  return mockApi({
    ...catalogRoutes,
    [WEB_ADDRESSES_API]: { body: { webAddresses } },
    [DISTRIBUTIONS_API]: {
      body: {
        distributions: [
          testDistribution({
            name: 'cdn',
            webAddress: { name: 'mysite', state: 'Attached', errorDetails: null },
          }),
          testDistribution({ name: 'other-cdn' }),
        ],
      },
    },
    ...extra,
  });
}

async function openAction(
  user: ReturnType<typeof userEvent.setup>,
  webAddress: string,
  action: string,
) {
  await user.click(await screen.findByRole('button', { name: `Actions for ${webAddress}` }));
  await user.click(await screen.findByRole('menuitem', { name: action }));
  return screen.findByRole('dialog');
}

describe('WebAddressesPage', () => {
  it('should show the captured header and the empty table', async () => {
    // Arrange
    mockPage([]);

    // Act
    renderApp(PAGE);

    // Assert
    const heading = await screen.findByRole('heading', { level: 1, name: /web addresses/ });
    expect(await within(heading).findByText('(0)')).toBeInTheDocument();
    expect(
      screen.getByText(/that are automatically configured for HTTPS traffic\. Web addresses/),
    ).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Find web addresses' })).toBeInTheDocument();
    expect(await screen.findByText('No web addresses')).toBeInTheDocument();
    expect(screen.getByText('Create a web address to get started.')).toBeInTheDocument();
    const table = screen.getByRole('treegrid', { name: 'Web addresses' });
    for (const column of [
      'Lightsail web address',
      'Status',
      'Attached resource',
      'Creation date',
      'Actions',
    ]) {
      expect(within(table).getByRole('columnheader', { name: new RegExp(column) })).toBeVisible();
    }
  });

  it('should show a child under its parent and find it by name', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPage([
      attached,
      testWebAddress({ name: 'blog.mysite' }),
      testWebAddress({ name: 'shop', state: 'IMPLICIT' }),
    ]);
    renderApp(PAGE);
    const table = await screen.findByRole('treegrid', { name: 'Web addresses' });
    await within(table).findByText('blog.mysite.amazonlightsail.com');

    // Act
    await user.type(screen.getByRole('searchbox', { name: 'Find web addresses' }), 'blog');

    // Assert
    expect(within(table).getByRole('link', { name: 'cdn' })).toBeInTheDocument();
    expect(within(table).getByText('mysite.amazonlightsail.com')).toBeInTheDocument();
    expect(within(table).queryByText('shop.amazonlightsail.com')).not.toBeInTheDocument();
    expect(screen.getAllByText('1 match')[0]).toBeInTheDocument();
  });

  it('should check a name and then create the web address once', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPage([], {
      [webAddressApi('mysite', '/availability')]: {
        body: { availability: { name: 'mysite', isAvailable: true } },
      },
      [`POST ${WEB_ADDRESSES_API}`]: {
        status: 201,
        body: { webAddress: testWebAddress({ state: 'CREATING' }) },
      },
    });
    renderApp(PAGE);
    await screen.findByText('No web addresses');
    await user.click(screen.getAllByRole('button', { name: 'Create web address' })[0]!);
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByRole('textbox', { name: 'Web address name' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Check availability' }));
    const missingName = within(dialog).getByText('Enter a web address name.');
    await user.type(input, 'mysite');
    await user.click(within(dialog).getByRole('button', { name: 'Check availability' }));
    await within(dialog).findByText('mysite.amazonlightsail.com is available.');
    await user.dblClick(within(dialog).getByRole('button', { name: 'Create web address' }));

    // Assert
    expect(missingName).not.toBeInTheDocument();
    expect(
      await screen.findByText('Created the web address mysite.amazonlightsail.com.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', WEB_ADDRESSES_API)).toEqual([
      { name: 'mysite', needsParent: false },
    ]);
  });

  it('should create a child under the web address of the row', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPage([testWebAddress()], {
      [webAddressApi('blog.mysite', '/availability')]: {
        body: { availability: { name: 'blog.mysite', isAvailable: false } },
      },
      [`POST ${WEB_ADDRESSES_API}`]: {
        status: 404,
        body: errorBody('NotFoundException', 'The Subdomain does not exist: mysite'),
      },
    });
    renderApp(PAGE);
    const dialog = await openAction(user, 'mysite.amazonlightsail.com', 'Create child web address');

    // Act
    await user.type(within(dialog).getByRole('textbox', { name: 'Web address name' }), 'blog');
    await user.click(within(dialog).getByRole('button', { name: 'Check availability' }));
    const taken = await within(dialog).findByText(
      "blog.mysite.amazonlightsail.com isn't available. Choose another name.",
    );
    await user.click(within(dialog).getByRole('button', { name: 'Create child web address' }));

    // Assert
    expect(taken).toBeInTheDocument();
    expect(await within(dialog).findByText(/The Subdomain does not exist/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', WEB_ADDRESSES_API)).toEqual([
      { name: 'blog.mysite', needsParent: true },
    ]);
  });

  it('should claim the held parent of a child', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPage(
      [testWebAddress({ state: 'IMPLICIT' }), testWebAddress({ name: 'blog.mysite' })],
      { [`POST ${WEB_ADDRESSES_API}`]: { status: 201, body: { webAddress: testWebAddress() } } },
    );
    renderApp(PAGE);
    const dialog = await openAction(user, 'mysite.amazonlightsail.com', 'Claim this web address');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Claim web address' }));

    // Assert
    expect(await screen.findByText(/^Claimed the web address/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', WEB_ADDRESSES_API)).toEqual([
      { name: 'mysite', needsParent: false },
    ]);
  });

  it('should attach a web address to a distribution that can take it', async () => {
    // Arrange
    const user = userEvent.setup();
    const attachApi = webAddressApi('mysite', '/attach');
    const fetchMock = mockPage([testWebAddress()], { [`POST ${attachApi}`]: { status: 204 } });
    renderApp(PAGE);
    const dialog = await openAction(user, 'mysite.amazonlightsail.com', 'Attach to a resource');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Attach web address' }));
    const missing = within(dialog).getByText('Choose a distribution.');
    await user.click(within(dialog).getByRole('button', { name: /^Select distribution/ }));
    const blocked = await screen.findByRole('option', { name: /^cdn/ });
    const isBlocked = blocked.getAttribute('aria-disabled');
    await user.click(screen.getByRole('option', { name: /^other-cdn/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Attach web address' }));

    // Assert
    expect(isBlocked).toBe('true');
    expect(missing).not.toBeInTheDocument();
    expect(
      await screen.findByText('Attaching mysite.amazonlightsail.com to other-cdn.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', attachApi)).toEqual([
      { distributionName: 'other-cdn' },
    ]);
  });

  it('should name the new distribution when the web address was moved before a transfer', async () => {
    // Arrange
    const user = userEvent.setup();
    const transferApi = webAddressApi('mysite', '/transfer');
    const fetchMock = mockPage([attached], {
      ...changedElsewhere({
        read: WEB_ADDRESSES_API,
        save: `POST ${transferApi}`,
        before: { webAddresses: [attached] },
        after: { webAddresses: [{ ...attached, attachedResource: OTHER_CDN }] },
      }),
      [DISTRIBUTIONS_API]: { body: { distributions: [testDistribution({ name: 'third-cdn' })] } },
    });
    renderApp(PAGE);
    const dialog = await openAction(
      user,
      'mysite.amazonlightsail.com',
      'Transfer to another resource',
    );
    await user.click(await within(dialog).findByRole('button', { name: /^Select distribution/ }));
    await user.click(await screen.findByRole('option', { name: /^third-cdn/ }));

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Transfer web address' }));
    await within(dialog).findByText(/Transferring again takes it away from other-cdn\./);
    await user.click(within(dialog).getByRole('button', { name: 'Transfer web address' }));

    // Assert
    expect(await screen.findByText(/^Transferring mysite/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', transferApi)).toEqual([
      { distributionName: 'third-cdn', loaded: { resourceArn: 'arn:cdn' } },
      { distributionName: 'third-cdn', loaded: { resourceArn: 'arn:other' } },
    ]);
  });

  it('should offer nothing to detach once the web address was detached elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const detachApi = webAddressApi('mysite', '/detach');
    const fetchMock = mockPage([attached], {
      ...changedElsewhere({
        read: WEB_ADDRESSES_API,
        save: `POST ${detachApi}`,
        before: { webAddresses: [attached] },
        after: { webAddresses: [testWebAddress()] },
      }),
    });
    renderApp(PAGE);
    const dialog = await openAction(user, 'mysite.amazonlightsail.com', 'Detach');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Detach' }));

    // Assert
    expect(
      await within(dialog).findByText(/It is not attached to a distribution now\./),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Detach' })).toBeDisabled();
    expect(getRequestBodies(fetchMock, 'POST', detachApi)).toEqual([
      { loaded: { resourceArn: 'arn:cdn' } },
    ]);
  });

  it('should delete an unattached web address after "confirm" is typed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPage([testWebAddress(), testWebAddress({ name: 'blog.mysite' })], {
      [`DELETE ${webAddressApi('mysite')}`]: { status: 204 },
    });
    renderApp(PAGE);
    const dialog = await openAction(user, 'mysite.amazonlightsail.com', 'Delete');

    const deleteButton = within(dialog).getByRole('button', { name: 'Delete web address' });
    const wasDisabled = deleteButton.hasAttribute('disabled');
    const warning = within(dialog).getByText(/Its child web addresses stay\./);

    // Act
    await user.type(within(dialog).getByRole('textbox'), 'confirm');
    await user.click(deleteButton);

    // Assert
    expect(wasDisabled).toBe(true);
    expect(warning).toHaveTextContent('mysite.amazonlightsail.com is deleted for good.');
    expect(
      await screen.findByText('Deleted the web address mysite.amazonlightsail.com.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
