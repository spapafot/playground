import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { catalogRoutes, testInstance } from '../../lightsail-test-data';
import { testBucket } from '../../storage/storage-test-data';
import {
  BUCKETS_API,
  DISTRIBUTION_NAME,
  distributionApi,
  INSTANCES_API,
  testDistribution,
} from '../networking-test-data';
import type { DistributionErrorResponse, DistributionSummary } from '../networking-types';

const PAGE = `/lightsail/networking/distributions/${DISTRIBUTION_NAME}?tab=origin`;
const ACCESS_API = distributionApi(DISTRIBUTION_NAME, '/private-origin-access');
const responseApi = (code: number) =>
  distributionApi(DISTRIBUTION_NAME, `/error-responses/${code}`);

const notFoundPage: DistributionErrorResponse = {
  errorCode: 404,
  minimumTtl: 10,
  responsePagePath: '/404.html',
  responseCode: '404',
};

function bucketDistribution(overrides: Partial<DistributionSummary> = {}): DistributionSummary {
  return testDistribution({
    origin: {
      name: 'lc-ls-assets',
      resourceType: 'Bucket',
      regionName: 'us-east-1',
      protocolPolicy: null,
      responseTimeout: 30,
      ipAddressType: null,
      isPrivateAccessEnabled: false,
    },
    ...overrides,
  });
}

function mockPage(distribution: DistributionSummary, extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...catalogRoutes,
    [distributionApi()]: { body: { distribution } },
    ...extra,
  });
}

async function choose(user: ReturnType<typeof userEvent.setup>, field: RegExp, option: string) {
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: field }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('HostingSettings', () => {
  it('should turn on private origin access for the bucket that the page names', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPage(bucketDistribution(), { [`PUT ${ACCESS_API}`]: { status: 204 } });
    renderApp(PAGE);

    // Act
    await user.click(
      await screen.findByRole('checkbox', { name: /^Enable private origin access/ }),
    );

    // Assert
    expect(await screen.findByText(/^Turned on private origin access/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ACCESS_API)).toEqual([
      { isEnabled: true, loaded: { originName: 'lc-ls-assets' } },
    ]);
  });

  it('should say what a new origin does to private origin access, after its switch too', async () => {
    // Arrange
    const user = userEvent.setup();
    let isPrivate = false;
    const withAccess = () => {
      const distribution = bucketDistribution();
      return {
        ...distribution,
        origin: { ...distribution.origin!, isPrivateAccessEnabled: isPrivate },
      };
    };
    const buckets = ['lc-ls-assets', 'lc-ls-photos'].map((name) => testBucket({ name }));
    const fetchMock = mockPage(bucketDistribution(), {
      [BUCKETS_API]: { body: { buckets } },
      [INSTANCES_API]: { body: { instances: [testInstance()] } },
      [distributionApi()]: () => ({ body: { distribution: withAccess() } }),
      [`PUT ${ACCESS_API}`]: () => {
        isPrivate = true;
        return { status: 204 };
      },
      [`PATCH ${distributionApi()}`]: { status: 204 },
    });
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('button', { name: /^Origin / }));
    await user.click(await screen.findByRole('option', { name: 'lc-ls-photos' }));
    await user.click(screen.getByRole('checkbox', { name: /^Enable private origin access/ }));

    // Assert
    expect(await screen.findByText('Private origin access stays on')).toBeInTheDocument();
    expect(screen.getByText(/private objects of lc-ls-photos too/)).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('radio', { name: 'Instance' }));
    await user.click(screen.getByRole('button', { name: /^Origin Origin Choose/ }));
    await user.click(await screen.findByRole('option', { name: /^lc-ls-web-1/ }));
    expect(
      screen.getByText('Private origin access is turned off with this change'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText(/now uses lc-ls-web-1 as its origin/);
    expect(getRequestBodies(fetchMock, 'PATCH', distributionApi())).toEqual([
      {
        origin: { name: 'lc-ls-web-1', regionName: 'us-east-1', protocolPolicy: 'http-only' },
        isPrivateAccessEnabled: false,
        loaded: { origin: withAccess().origin },
      },
    ]);
  });

  it('should not show the settings for an instance origin', async () => {
    // Arrange
    mockPage(testDistribution());

    // Act
    renderApp(PAGE);

    // Assert
    await screen.findByRole('heading', { name: 'Current origin' });
    expect(screen.queryByRole('heading', { name: 'Hosting settings' })).not.toBeInTheDocument();
  });

  it('should add a page for an error code once every field is right', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPage(bucketDistribution({ errorResponses: [notFoundPage] }), {
      [`PUT ${responseApi(403)}`]: { status: 204 },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Add custom error response' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: /^Custom error response/ }));

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    const messages = [
      'Choose an HTTP error code.',
      'Start the path with / and leave out spaces, #, % and ^.',
      'Choose an HTTP response code.',
    ].map((message) => within(dialog).getByText(message));
    await user.click(within(dialog).getByRole('button', { name: /^HTTP error code/ }));
    const takenCode = await screen.findByRole('option', { name: /^404/ });
    const isTaken = takenCode.getAttribute('aria-disabled');
    await user.click(screen.getByRole('option', { name: '403' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Response path' }), '/index.html');
    await choose(user, /^HTTP response code/, '200');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));

    // Assert
    expect(isTaken).toBe('true');
    for (const message of messages) expect(message).not.toBeInTheDocument();
    expect(await screen.findByText('Saved the error response for 403.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', responseApi(403))).toEqual([
      {
        errorResponse: {
          errorCode: 403,
          minimumTtl: 10,
          responsePagePath: '/index.html',
          responseCode: '200',
        },
        loaded: null,
      },
    ]);
  });

  it.each([
    [
      'changed',
      [{ ...notFoundPage, responsePagePath: '/other.html' }],
      /Saving again replaces the stored one: the page \/other\.html with the code 404/,
      { ...notFoundPage, responsePagePath: '/other.html' },
    ],
    ['deleted', [], /It was deleted, and saving again adds it\./, null],
  ])(
    'should save an entry that was %s elsewhere on the second try',
    async (_label, after, text, loadedAgain) => {
      // Arrange
      const user = userEvent.setup();
      const before = bucketDistribution({ errorResponses: [notFoundPage] });
      const fetchMock = mockPage(
        before,
        changedElsewhere({
          read: distributionApi(),
          save: `PUT ${responseApi(404)}`,
          before: { distribution: before },
          after: { distribution: bucketDistribution({ errorResponses: after }) },
        }),
      );
      renderApp(PAGE);
      await user.click(
        await screen.findByRole('button', { name: 'Edit the error response for 404' }),
      );
      const dialog = await screen.findByRole('dialog');
      const ttl = within(dialog).getByRole('spinbutton', { name: 'Minimum TTL (seconds)' });
      await user.clear(ttl);
      await user.type(ttl, '60');

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await within(dialog).findByText(text);
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(await screen.findByText('Saved the error response for 404.')).toBeInTheDocument();
      const errorResponse = { ...notFoundPage, minimumTtl: 60 };
      expect(getRequestBodies(fetchMock, 'PUT', responseApi(404))).toEqual([
        { errorResponse, loaded: notFoundPage },
        { errorResponse, loaded: loadedAgain },
      ]);
    },
  );

  it('should send nothing when an entry is saved without a change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPage(bucketDistribution({ errorResponses: [notFoundPage] }));
    renderApp(PAGE);
    await user.click(
      await screen.findByRole('button', { name: 'Edit the error response for 404' }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', responseApi(404))).toHaveLength(0);
  });

  it('should delete an entry that is left over from a bucket origin', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPage(testDistribution({ errorResponses: [notFoundPage] }), {
      [`DELETE ${responseApi(404)}`]: { status: 204 },
    });
    renderApp(PAGE);
    const addButton = await screen.findByRole('button', { name: /^Add custom error response/ });
    await user.click(screen.getByRole('button', { name: 'Delete the error response for 404' }));

    // Act
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }),
    );

    // Assert
    expect(addButton).toHaveAttribute('aria-disabled', 'true');
    expect(await screen.findByText('Deleted the error response for 404.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', responseApi(404))).toHaveLength(1);
  });
});
