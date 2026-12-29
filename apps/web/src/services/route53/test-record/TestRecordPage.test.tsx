import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { dnsRecord, ZONE_PATH, ZONE_URL, zoneDetail, zoneRoutes } from '../route53-test-data';

const PAGE = `${ZONE_PATH}/test-record`;
const TEST_URL = `${ZONE_URL}/test-record`;
const STATE = { zone: zoneDetail(), records: [dnsRecord()] };
const ANSWER = {
  recordName: 'www.shop.test',
  recordType: 'A',
  responseCode: 'NOERROR',
  protocol: 'UDP',
  nameserver: 'ns-1.example.com',
  values: ['203.0.113.1', '203.0.113.2'],
};

function fill(name: RegExp, value: string): void {
  fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
}

describe('TestRecordPage', () => {
  it('should ask for the full name with the client address and show the answer', async () => {
    // Arrange
    const user = userEvent.setup();
    // Only this exact question has an answer
    const query = 'recordName=www.shop.test&recordType=A&clientSubnetIp=192.0.2.44';
    mockApi({
      ...zoneRoutes(STATE),
      [`${TEST_URL}?${query}`]: { body: { answer: ANSWER } },
    });
    renderApp(PAGE);
    fireEvent.change(await screen.findByRole('combobox', { name: /^Record name/ }), {
      target: { value: 'www' },
    });

    // Act
    fill(/^EDNS0 client subnet IP/, ' 192.0.2.44 ');
    await user.click(screen.getByRole('button', { name: 'Get response' }));

    // Assert
    expect(await screen.findByText('No Error')).toBeInTheDocument();
    expect(screen.getByText(/203\.0\.113\.1\s203\.0\.113\.2/)).toBeInTheDocument();
  });

  it('should say what the emulator does not choose the answer by', async () => {
    // Arrange
    mockApi(zoneRoutes(STATE));

    // Act
    renderApp(PAGE);

    // Assert
    expect(
      await screen.findByText(
        /doesn't choose by the latency, distance or Availability Zone of the client/,
      ),
    ).toBeInTheDocument();
  });

  it('should check the addresses before it asks', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(zoneRoutes(STATE));
    renderApp(PAGE);
    await screen.findByRole('combobox', { name: /^Record name/ });

    // Act
    fill(/^Resolver IP address/, '192.0.2');
    fireEvent.change(screen.getByRole('spinbutton', { name: /^Subnet mask/ }), {
      target: { value: '24' },
    });
    await user.click(screen.getByRole('button', { name: 'Get response' }));

    // Assert
    expect(await screen.findByText('Enter an IPv4 or IPv6 address.')).toBeInTheDocument();
    expect(
      screen.getByText('Enter an EDNS0 client subnet IP for the subnet mask.'),
    ).toBeInTheDocument();
  });

  it('should take the old answer away when the next question has an error', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...zoneRoutes(STATE),
      [`${TEST_URL}?recordName=shop.test&recordType=A`]: { body: { answer: ANSWER } },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Get response' }));
    await screen.findByText('No Error');

    // Act
    fill(/^Resolver IP address/, '192.0.2');
    await user.click(screen.getByRole('button', { name: 'Get response' }));

    // Assert
    expect(await screen.findByText('Enter an IPv4 or IPv6 address.')).toBeInTheDocument();
    expect(screen.queryByText('No Error')).not.toBeInTheDocument();
  });

  it('should show the reason when Route 53 gives no answer', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...zoneRoutes(STATE),
      [`${TEST_URL}?recordName=shop.test&recordType=A`]: {
        status: 400,
        body: errorBody('InvalidInput', 'The zone is private.'),
      },
    });
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Get response' }));

    // Assert
    expect(await screen.findByText('The zone is private.')).toBeInTheDocument();
  });

  it('should say that a private hosted zone cannot be tested', async () => {
    // Arrange
    mockApi(zoneRoutes({ ...STATE, zone: zoneDetail({ isPrivate: true }) }));

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText(/^Route 53 cannot test the records/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Get response' })).not.toBeInTheDocument();
  });
});
