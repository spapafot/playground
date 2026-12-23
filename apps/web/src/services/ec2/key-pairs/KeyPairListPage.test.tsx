import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { changeSeenByListFirst } from '../row-loss-test-utils';
import type { KeyPairSummary } from './key-pair-types';

const KEY_PAIRS_API = '/api/ec2/key-pairs';

function keyPair(keyName: string, keyPairId: string): KeyPairSummary {
  return {
    keyPairId,
    keyName,
    keyType: 'rsa',
    keyFingerprint: 'ab:cd:ef',
    createTime: '2026-11-15T10:00:00.000Z',
    tags: [],
  };
}

describe('KeyPairListPage', () => {
  it('should list the key pairs with their type, fingerprint and ID', async () => {
    // Arrange
    mockApi({ [KEY_PAIRS_API]: { body: { keyPairs: [keyPair('deploy', 'key-0a')] } } });

    // Act
    renderApp(ec2Paths.keyPairs);

    // Assert
    const row = (await screen.findByText('deploy')).closest('tr') as HTMLElement;
    expect(within(row).getByText('rsa')).toBeInTheDocument();
    expect(within(row).getByText('ab:cd:ef')).toBeInTheDocument();
    expect(within(row).getByText('key-0a')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Key pairs/ })).toHaveTextContent('(1)');
  });

  it('should delete two key pairs after typing Delete', async () => {
    // Arrange
    const user = userEvent.setup();
    let keyPairs = [keyPair('deploy', 'key-0a'), keyPair('laptop', 'key-0b')];
    const deleteRoute = (keyPairId: string) =>
      changeSeenByListFirst(() => {
        keyPairs = keyPairs.filter((candidate) => candidate.keyPairId !== keyPairId);
      });
    const fetchMock = mockApi({
      [KEY_PAIRS_API]: () => ({ body: { keyPairs } }),
      [`DELETE ${KEY_PAIRS_API}/key-0a`]: deleteRoute('key-0a'),
      [`DELETE ${KEY_PAIRS_API}/key-0b`]: deleteRoute('key-0b'),
    });
    renderApp(ec2Paths.keyPairs);
    await user.click(await screen.findByRole('checkbox', { name: 'Select all key pairs' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete 2 key pairs?' });

    // Act
    await user.type(within(dialog).getByPlaceholderText('Delete'), 'Delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted 2 key pairs.')).toBeInTheDocument();
    expect(await screen.findByText('No key pairs to display')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${KEY_PAIRS_API}/key-0a`)).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'DELETE', `${KEY_PAIRS_API}/key-0b`)).toHaveLength(1);
  });

  it('should save the tags of the selected key pair by its ID', async () => {
    // Arrange
    const user = userEvent.setup();
    let tags = [{ key: 'team', value: 'web' }];
    const fetchMock = mockApi({
      [KEY_PAIRS_API]: () => ({
        body: { keyPairs: [{ ...keyPair('deploy', 'key-0a'), tags }, keyPair('laptop', 'key-0b')] },
      }),
      'PUT /api/ec2/tags/key-0a': () => {
        tags = [{ key: 'team', value: 'ops' }];
        return { status: 204 };
      },
    });
    renderApp(ec2Paths.keyPairs);
    await user.click(await screen.findByRole('checkbox', { name: 'Select deploy' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });

    // Act
    const value = within(dialog).getByDisplayValue('web');
    await user.clear(value);
    await user.type(value, 'ops');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Tags saved successfully.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', '/api/ec2/tags/key-0a')).toEqual([
      { loaded: [{ key: 'team', value: 'web' }], tags: [{ key: 'team', value: 'ops' }] },
    ]);
  });

  it('should show the captured empty state and disable the actions on a key pair', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [KEY_PAIRS_API]: { body: { keyPairs: [] } } });
    renderApp(ec2Paths.keyPairs);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Actions' }));

    // Assert
    expect(screen.getByText('No key pairs to display')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Import key pair' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Manage tags' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});
