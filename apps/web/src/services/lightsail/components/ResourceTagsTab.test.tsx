import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { catalogRoutes, testDisk } from '../lightsail-test-data';
import type { LightsailTag } from '../lightsail-types';
import {
  DISK_SNAPSHOTS_API,
  DISKS_API,
  diskApi,
  INSTANCES_API,
} from '../storage/storage-test-data';

const NAME = 'lc-ls-disk-1';
const PAGE = `/lightsail/storage/disks/${NAME}?tab=tags`;
const TAGS_API = `/api/lightsail/tags/${NAME}`;
const SAVED_TEXT = `Saved the tags of ${NAME}.`;

function mockTags(readTags: () => LightsailTag[], extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...catalogRoutes,
    [diskApi(NAME)]: () => ({ body: { disk: testDisk({ tags: readTags() }) } }),
    [DISKS_API]: { body: { disks: [] } },
    [INSTANCES_API]: { body: { instances: [] } },
    [DISK_SNAPSHOTS_API]: { body: { snapshots: [] } },
    [`PUT ${TAGS_API}`]: { status: 204 },
    ...extra,
  });
}

describe('ResourceTagsTab', () => {
  it('should send the edited tags with those that the edit started from', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTags(() => [
      { key: 'solo', value: null },
      { key: 'env', value: 'dev' },
    ]);
    renderApp(PAGE);
    const [, valueOfEnv] = await screen.findAllByRole('textbox', { name: /Value/ });
    if (!valueOfEnv) throw new Error('No value field');
    await user.type(valueOfEnv, '-2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(SAVED_TEXT)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', TAGS_API)).toEqual([
      {
        tags: [{ key: 'solo' }, { key: 'env', value: 'dev-2' }],
        loaded: [{ key: 'solo' }, { key: 'env', value: 'dev' }],
      },
    ]);
  });

  it('should keep the typed tags after a refused save and leave a tag added elsewhere alone', async () => {
    // Arrange
    const user = userEvent.setup();
    let tags: LightsailTag[] = [{ key: 'env', value: 'dev' }];
    let isRefused = false;
    const fetchMock = mockTags(() => tags, {
      [`PUT ${TAGS_API}`]: () => {
        if (isRefused) {
          tags = [
            { key: 'env', value: 'dev-2' },
            { key: 'team', value: 'web' },
          ];
          return { status: 204 };
        }
        isRefused = true;
        tags = [...tags, { key: 'team', value: 'web' }];
        return { status: 400, body: errorBody('InvalidInputException', 'Not now') };
      },
    });
    renderApp(PAGE);
    await user.type(await screen.findByRole('textbox', { name: /Value/ }), '-2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Not now')).toBeVisible();
    expect(screen.getByRole('textbox', { name: /Value/ })).toHaveValue('dev-2');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(SAVED_TEXT)).toBeVisible();
    const save = { tags: [{ key: 'env', value: 'dev-2' }], loaded: [{ key: 'env', value: 'dev' }] };
    expect(getRequestBodies(fetchMock, 'PUT', TAGS_API)).toEqual([save, save]);
    await waitFor(() => expect(screen.getByDisplayValue('team')).toBeVisible());
  });

  it('should show the tags of AWS services apart and never send them', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTags(() => [
      { key: 'aws:cloudformation:stack-name', value: 'web' },
      { key: 'env', value: 'dev' },
    ]);
    renderApp(PAGE);

    // Act
    await user.clear(await screen.findByRole('textbox', { name: /Value/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(SAVED_TEXT)).toBeVisible();
    expect(screen.getByText('aws:cloudformation:stack-name')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', TAGS_API)).toEqual([
      { tags: [{ key: 'env' }], loaded: [{ key: 'env', value: 'dev' }] },
    ]);
  });
});
