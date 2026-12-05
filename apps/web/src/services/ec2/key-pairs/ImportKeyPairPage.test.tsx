import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';

const IMPORT_API = '/api/ec2/key-pairs/import';
const PUBLIC_KEY = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIK0 me@laptop';

describe('ImportKeyPairPage', () => {
  it('should import the pasted public key with its tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${IMPORT_API}`]: {
        status: 201,
        body: { keyPair: { keyPairId: 'key-0a', keyName: 'laptop', tags: [] } },
      },
      '/api/ec2/key-pairs': { body: { keyPairs: [] } },
    });
    renderApp(ec2Paths.importKeyPair);
    await user.type(await screen.findByPlaceholderText('Enter key pair name'), 'laptop');
    fireEvent.change(screen.getByPlaceholderText('ssh-rsa AAAA...'), {
      target: { value: `${PUBLIC_KEY}\n` },
    });
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByPlaceholderText('Enter key'), 'team');
    await user.type(screen.getByPlaceholderText('Enter value'), 'ops');

    // Act
    await user.click(screen.getByRole('button', { name: 'Import key pair' }));

    // Assert
    expect(await screen.findByText('Successfully imported key pair laptop.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', IMPORT_API)).toEqual([
      { keyName: 'laptop', publicKeyMaterial: PUBLIC_KEY, tags: [{ key: 'team', value: 'ops' }] },
    ]);
  });

  it('should ask for the public key before calling the API', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp(ec2Paths.importKeyPair);
    await user.type(await screen.findByPlaceholderText('Enter key pair name'), 'laptop');

    // Act
    await user.click(screen.getByRole('button', { name: 'Import key pair' }));

    // Assert
    expect(
      await screen.findByText('Enter the public key contents, or choose a public key file.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', IMPORT_API)).toEqual([]);
  });
});
