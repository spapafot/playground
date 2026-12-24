import { screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { createElasticIp } from './elastic-ips-test-data';

const ELASTIC_IPS_API = '/api/ec2/elastic-ips';
const FIRST_ID = 'eipalloc-0000000000000000a';
const SECOND_ID = 'eipalloc-0000000000000000b';
const ACCOUNT_ID = '111122223333';
const PENDING_TRANSFER = {
  accountId: ACCOUNT_ID,
  status: 'pending',
  expiresAt: '2030-01-08T00:00:00.000Z',
};

const first = createElasticIp({ allocationId: FIRST_ID, publicIp: '54.0.0.10' });
const second = createElasticIp({ allocationId: SECOND_ID, publicIp: '54.0.0.11' });

function renderList(
  addresses: ReturnType<typeof createElasticIp>[],
  routes: Parameters<typeof mockApi>[0] = {},
) {
  const fetchMock = mockApi({ [ELASTIC_IPS_API]: { body: { addresses } }, ...routes });
  renderApp(ec2Paths.elasticIps);
  return fetchMock;
}

async function openAction(user: UserEvent, publicIps: string[], action: string) {
  for (const publicIp of publicIps) {
    await user.click(await screen.findByRole('checkbox', { name: `Select ${publicIp}` }));
  }
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.click(screen.getByRole('menuitem', { name: action }));
  return within(await screen.findByRole('dialog', { name: action }));
}

describe('Elastic IP reverse DNS and transfers', () => {
  it('should show the record, a change in progress and the transfer in the list', async () => {
    // Act
    renderList([
      createElasticIp({ ...first, reverseDnsRecord: 'mail.example.com.' }),
      createElasticIp({ ...second, reverseDnsUpdateStatus: 'PENDING', transfer: PENDING_TRANSFER }),
    ]);

    // Assert
    expect(await screen.findByRole('row', { name: /54\.0\.0\.10/ })).toHaveTextContent(
      'mail.example.com.',
    );
    const changing = within(screen.getByRole('row', { name: /54\.0\.0\.11/ }));
    expect(changing.getByText('Removal pending')).toBeInTheDocument();
    expect(changing.getByText('Pending')).toBeInTheDocument();
  });

  describe('Update reverse DNS', () => {
    it('should set the domain name after a wrong one was refused', async () => {
      // Arrange
      const user = userEvent.setup();
      const path = `${ELASTIC_IPS_API}/${FIRST_ID}/reverse-dns`;
      const fetchMock = renderList([first], { [`PUT ${path}`]: { status: 204 } });
      const dialog = await openAction(user, ['54.0.0.10'], 'Update reverse DNS');
      const domainName = dialog.getByRole('textbox', { name: 'Reverse DNS domain name' });
      await user.type(domainName, 'localhost');
      await user.type(dialog.getByRole('textbox', { name: 'Enter update to confirm.' }), 'update');
      await user.click(dialog.getByRole('button', { name: 'Update' }));
      expect(dialog.getByText('Enter a domain name such as mail.example.com.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([]);

      // Act
      await user.clear(domainName);
      await user.type(domainName, 'mail.example.com.');
      await user.click(dialog.getByRole('button', { name: 'Update' }));

      // Assert
      expect(
        await screen.findByText('Successfully updated the reverse DNS record of 54.0.0.10'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([
        { domainName: 'mail.example.com' },
      ]);
    });

    it('should remove the record when the domain name is cleared', async () => {
      // Arrange
      const user = userEvent.setup();
      const path = `${ELASTIC_IPS_API}/${FIRST_ID}/reverse-dns`;
      const fetchMock = renderList(
        [createElasticIp({ ...first, reverseDnsRecord: 'mail.example.com.' })],
        { [`PUT ${path}`]: { status: 204 } },
      );
      const dialog = await openAction(user, ['54.0.0.10'], 'Update reverse DNS');
      const domainName = dialog.getByRole('textbox', { name: 'Reverse DNS domain name' });
      expect(domainName).toHaveValue('mail.example.com');

      // Act
      await user.clear(domainName);
      await user.type(dialog.getByRole('textbox', { name: 'Enter update to confirm.' }), 'update');
      await user.click(dialog.getByRole('button', { name: 'Update' }));

      // Assert
      expect(
        await screen.findByText('Successfully removed the reverse DNS record of 54.0.0.10'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', path)).toEqual([{ domainName: null }]);
    });
  });

  describe('Enable transfers', () => {
    it('should offer each address to its own account and keep what failed', async () => {
      // Arrange
      const user = userEvent.setup();
      const firstPath = `${ELASTIC_IPS_API}/${FIRST_ID}/transfer`;
      const secondPath = `${ELASTIC_IPS_API}/${SECOND_ID}/transfer`;
      const fetchMock = renderList([first, second], {
        [`PUT ${firstPath}`]: { status: 204 },
        [`PUT ${secondPath}`]: {
          status: 400,
          body: errorBody('InvalidParameterValue', 'The address is in the account already.'),
        },
      });
      const dialog = await openAction(user, ['54.0.0.10', '54.0.0.11'], 'Enable transfers');
      await user.click(dialog.getByRole('radio', { name: 'Multiple accounts' }));
      await user.type(
        dialog.getByRole('textbox', { name: 'Transfer account ID for 54.0.0.10' }),
        ACCOUNT_ID,
      );
      await user.type(dialog.getByRole('textbox', { name: 'Enter enable to confirm.' }), 'enable');
      await user.click(dialog.getByRole('button', { name: 'Submit' }));
      expect(dialog.getByText('Enter an account ID of 12 digits.')).toBeInTheDocument();

      // Act
      await user.type(
        dialog.getByRole('textbox', { name: 'Transfer account ID for 54.0.0.11' }),
        '000000000000',
      );
      await user.click(dialog.getByRole('button', { name: 'Submit' }));

      // Assert
      expect(
        await screen.findByText(
          'Successfully enabled the transfer of Elastic IP address 54.0.0.10',
        ),
      ).toBeInTheDocument();
      expect(
        dialog.getByText('54.0.0.11: The address is in the account already.'),
      ).toBeInTheDocument();
      expect(
        dialog.queryByRole('textbox', { name: 'Transfer account ID for 54.0.0.10' }),
      ).not.toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', firstPath)).toEqual([{ accountId: ACCOUNT_ID }]);
    });
  });

  describe('Disable transfers', () => {
    it('should take the pending transfer back from the detail page', async () => {
      // Arrange
      const user = userEvent.setup();
      let isPending = true;
      mockApi({
        [`${ELASTIC_IPS_API}/${FIRST_ID}`]: () => ({
          body: {
            address: createElasticIp({ ...first, transfer: isPending ? PENDING_TRANSFER : null }),
          },
        }),
        [`DELETE ${ELASTIC_IPS_API}/${FIRST_ID}/transfer`]: () => {
          isPending = false;
          return { status: 204 };
        },
      });
      renderApp(ec2Paths.elasticIp(FIRST_ID));
      expect(await screen.findByText(ACCOUNT_ID)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      expect(screen.getByRole('menuitem', { name: 'Enable transfers' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      await user.click(screen.getByRole('menuitem', { name: 'Disable transfers' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Disable transfers' }));

      // Act
      await user.type(
        dialog.getByRole('textbox', { name: 'Enter disable to confirm.' }),
        'disable',
      );
      await user.click(dialog.getByRole('button', { name: 'Submit' }));

      // Assert
      expect(
        await screen.findByText(
          'Successfully disabled the transfer of Elastic IP address 54.0.0.10',
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText(ACCOUNT_ID)).not.toBeInTheDocument();
    });
  });
});
