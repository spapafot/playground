import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, renderApp } from '../../../test/test-utils';
import {
  DISTRIBUTION_API,
  DISTRIBUTION_PATH,
  mockChangedElsewhere,
  mockCloudFront,
  sampleDistribution,
} from '../cloudfront-test-data';

const SETTINGS = `${DISTRIBUTION_API}/settings`;
const { settings } = sampleDistribution;
const certificateArn = 'arn:aws:acm:us-east-1:000000000000:certificate/0001';

async function openForm() {
  renderApp(`${DISTRIBUTION_PATH}/edit`);
  await screen.findByRole('textbox', { name: /^Description/ });
  return userEvent.setup();
}

describe('EditSettingsPage', () => {
  it('should send every other setting as it is stored', async () => {
    const stored = { ...settings, description: 'two  blanks', defaultRootObject: '/home.html' };
    const fetchMock = mockCloudFront(
      { [`PUT ${SETTINGS}`]: { status: 204 } },
      { ...sampleDistribution, settings: stored },
    );
    const user = await openForm();

    await user.click(screen.getByRole('checkbox', { name: /HTTP\/3/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(/^Distribution E0000000000001 was updated/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS)).toEqual([
      { ...stored, httpVersion: 'http2and3', loaded: stored },
    ]);
  });

  it('should send nothing without a change', async () => {
    const fetchMock = mockCloudFront();
    const user = await openForm();

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('tab', { name: 'General' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS)).toEqual([]);
  });

  it('should need a certificate for an alternate domain name', async () => {
    const fetchMock = mockCloudFront({
      [`PUT ${SETTINGS}`]: { status: 204 },
      '/api/apigateway/domain-names/certificates': {
        body: {
          certificates: [{ arn: certificateArn, domainName: 'www.example.com', status: 'ISSUED' }],
        },
      },
    });
    const user = await openForm();

    await user.click(screen.getByRole('button', { name: 'Add item' }));
    await user.type(screen.getByRole('textbox', { name: 'Alternate domain name 1' }), 'https://x');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText(/Enter a domain name such as/)).toBeInTheDocument();
    expect(screen.getByText(/Choose a certificate that covers/)).toBeInTheDocument();
    await user.clear(screen.getByRole('textbox', { name: 'Alternate domain name 1' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Alternate domain name 1' }),
      'www.example.com',
    );
    await user.click(screen.getByRole('button', { name: /^Custom SSL certificate/ }));
    await user.click(await screen.findByRole('option', { name: /www.example.com/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', SETTINGS)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS)[0]).toMatchObject({
      aliases: ['www.example.com'],
      certificateArn,
      minimumProtocolVersion: 'TLSv1.2_2021',
    });
  });

  it('should say that IPv6 has no effect in the emulator', async () => {
    mockCloudFront();
    renderApp(`${DISTRIBUTION_PATH}/edit`);

    await userEvent.click(await screen.findByRole('button', { name: 'Info: IPv6' }));

    expect(await screen.findByText(/keeps the setting, but it has no effect/)).toBeInTheDocument();
  });

  it('should refuse an alternate domain name that is in the list, also in capital letters', async () => {
    const aliases = ['www.example.com', 'WWW.example.com', 'shop.example.com'];
    const fetchMock = mockCloudFront(
      { [`PUT ${SETTINGS}`]: { status: 204 } },
      { ...sampleDistribution, settings: { ...settings, aliases, certificateArn } },
    );
    const user = await openForm();
    const message = 'This domain name is in the list already.';

    await user.click(screen.getByRole('button', { name: 'Add item' }));
    const added = screen.getByRole('textbox', { name: 'Alternate domain name 4' });
    for (const copy of ['shop.example.com', 'Shop.Example.com']) {
      await user.clear(added);
      await user.type(added, copy);
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      // Not at the stored copy, which the user left alone
      expect(screen.getAllByText(message)).toHaveLength(1);
    }
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS)).toEqual([]);
    await user.clear(added);
    await user.type(added, 'new.example.com');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', SETTINGS)).toHaveLength(1));
  });

  it('should keep what was changed elsewhere while the form was open', async () => {
    const changed = { ...settings, defaultRootObject: 'start.html', priceClass: 'PriceClass_All' };
    const fetchMock = mockChangedElsewhere('/settings', {
      ...sampleDistribution,
      settings: changed,
    });
    const user = await openForm();

    await user.type(screen.getByRole('textbox', { name: /^Description/ }), ' in 2027');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/^The distribution changed since/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /^Default root object/ })).toHaveValue('start.html');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', SETTINGS)).toHaveLength(2));
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS)[1]).toEqual({
      ...changed,
      description: 'Site of the shop in 2027',
      loaded: changed,
    });
  });

  it('should name the security policy that goes with the certificate', async () => {
    const opened = { ...settings, certificateArn, minimumProtocolVersion: 'TLSv1.2_2021' };
    const changed = { ...opened, minimumProtocolVersion: 'TLSv1.3_2025' };
    mockChangedElsewhere(
      '/settings',
      { ...sampleDistribution, settings: changed },
      { ...sampleDistribution, settings: opened },
    );
    const user = await openForm();

    await user.click(screen.getByRole('button', { name: 'Remove certificate' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Security policy: TLSv1.3_2025')).toBeInTheDocument();
  });
});
