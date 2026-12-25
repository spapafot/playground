import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { TEST_POOL_ID } from '../../cognito-test-data';
import {
  authenticationApiUrls,
  editPagePath,
  poolMocks,
  saveMock,
  sectionPath,
} from '../authentication-test-data';

const TEMPLATES_PATH = sectionPath('branding/message-templates');

/** user.type treats { as a special key, so the placeholders are set in one change. */
function setText(label: string, value: string): void {
  fireEvent.change(screen.getByRole('textbox', { name: label }), { target: { value } });
}

describe('MessageTemplatesPage', () => {
  it('should list the three message types and edit the selected one', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(poolMocks());
    renderApp(TEMPLATES_PATH);
    const edit = await screen.findByRole('button', { name: 'Edit Message templates' });
    expect(document.title).toBe(`Message templates | ${TEST_POOL_ID} | Cognito | us-east-1`);
    expect(screen.getAllByText('SMS; Email')).toHaveLength(2);
    expect(screen.getByText('MFA message')).toBeVisible();
    expect(edit).toBeDisabled();

    // Act
    await user.click(screen.getByRole('radio', { name: 'Select Invitation message' }));
    await user.click(edit);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Edit invitation message' }),
    ).toBeVisible();
  });
});

describe('EditVerificationMessagePage', () => {
  it('should switch to a verification link with the default link message', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('message-templates/verification') });
    renderApp(editPagePath('verificationMessage'));

    await user.click(await screen.findByRole('radio', { name: /Link/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText('Verification message for user pool lc-cog-test-pool updated.'),
    ).toBeVisible();
    expect(
      getRequestBodies(
        fetchMock,
        'PUT',
        authenticationApiUrls.setting('message-templates/verification'),
      ),
    ).toEqual([
      {
        defaultEmailOption: 'CONFIRM_WITH_LINK',
        emailSubjectByLink: 'Your verification link',
        emailMessageByLink:
          'Please click the link below to verify your email address. {##Verify Email##}',
      },
    ]);
  });

  it('should send only the text that was changed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('message-templates/verification') });
    renderApp(editPagePath('verificationMessage'));
    await screen.findByRole('textbox', { name: 'Email subject' });
    setText('Email subject', 'Welcome');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByText('Verification message for user pool lc-cog-test-pool updated.');
    expect(
      getRequestBodies(
        fetchMock,
        'PUT',
        authenticationApiUrls.setting('message-templates/verification'),
      ),
    ).toEqual([{ emailSubject: 'Welcome' }]);
  });

  it('should refuse an SMS message without the code placeholder', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('message-templates/verification') });
    renderApp(editPagePath('verificationMessage'));
    await screen.findByRole('textbox', { name: 'SMS message' });
    setText('SMS message', 'Your code is here');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByText('The message must contain {####}.')).toBeVisible();
    expect(
      getRequestBodies(
        fetchMock,
        'PUT',
        authenticationApiUrls.setting('message-templates/verification'),
      ),
    ).toHaveLength(0);
  });
});

describe('EditInvitationMessagePage', () => {
  it('should ask for the user name placeholder, then save the invitation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('message-templates/invitation') });
    renderApp(editPagePath('invitationMessage'));
    await screen.findByRole('textbox', { name: 'Email message' });
    setText('Email message', 'Your temporary password is {####}');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText('The message must contain {username}.')).toBeVisible();

    // Act
    setText('Email message', 'Hello {username}, your password is {####}');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('Invitation message for user pool lc-cog-test-pool updated.');
    expect(
      getRequestBodies(
        fetchMock,
        'PUT',
        authenticationApiUrls.setting('message-templates/invitation'),
      ),
    ).toEqual([{ emailMessage: 'Hello {username}, your password is {####}' }]);
  });
});

describe('EditMfaMessagePage', () => {
  it('should save the MFA message', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...poolMocks(), ...saveMock('message-templates/mfa') });
    renderApp(editPagePath('mfaMessage'));
    await screen.findByRole('textbox', { name: 'SMS message' });
    setText('SMS message', 'Your sign-in code is {####}');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await screen.findByText('MFA message for user pool lc-cog-test-pool updated.');
    expect(
      getRequestBodies(fetchMock, 'PUT', authenticationApiUrls.setting('message-templates/mfa')),
    ).toEqual([{ smsMessage: 'Your sign-in code is {####}' }]);
  });
});
