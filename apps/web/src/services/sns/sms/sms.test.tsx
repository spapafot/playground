import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { snsPaths } from '../sns-paths';
import type { SmsPreferences } from './sms-api';

const PREFERENCES_API_PATH = '/api/sns/sms-preferences';
const preferences: SmsPreferences = {
  isInSandbox: true,
  defaultMessageType: null,
  defaultSenderId: 'SHOP',
  monthlySpendLimit: '1',
  deliveryStatusRoleArn: null,
  successSampleRate: null,
  usageReportBucket: null,
};

function mockPreferences() {
  return mockApi({
    [`GET ${PREFERENCES_API_PATH}`]: { body: { smsPreferences: preferences } },
    [`PUT ${PREFERENCES_API_PATH}`]: { status: 204 },
    '/api/sns/service-roles': { body: { roles: [] } },
  });
}

describe('text messaging preferences', () => {
  it('should show the preferences with the sandbox status', async () => {
    mockPreferences();

    renderApp(snsPaths.textMessaging);

    expect(await screen.findByText('SHOP')).toBeInTheDocument();
    expect(screen.getByText('This account is in the SMS sandbox')).toBeInTheDocument();
    expect(screen.getByText('Promotional')).toBeInTheDocument();
    expect(screen.getByText('$1 per month')).toBeInTheDocument();
  });

  it('should refuse a sender ID of only digits and save a valid one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPreferences();
    renderApp(snsPaths.editSmsPreferences);
    const senderId = await screen.findByLabelText('Default sender ID - optional');
    const save = screen.getByRole('button', { name: 'Save changes' });

    // Act
    await user.clear(senderId);
    await user.type(senderId, '12345');
    await user.click(save);
    expect(getRequestBodies(fetchMock, 'PUT', PREFERENCES_API_PATH)).toHaveLength(0);
    await user.clear(senderId);
    await user.type(senderId, 'STORE');
    await user.click(screen.getByRole('radio', { name: /^Transactional/ }));
    await user.click(save);

    // Assert
    expect(
      await screen.findByText('Text messaging preferences updated successfully.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', PREFERENCES_API_PATH)).toEqual([
      { defaultMessageType: 'Transactional', defaultSenderId: 'STORE' },
    ]);
  });

  it('should send nothing when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPreferences();
    renderApp(snsPaths.editSmsPreferences);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('This account is in the SMS sandbox')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', PREFERENCES_API_PATH)).toHaveLength(0);
  });
});
