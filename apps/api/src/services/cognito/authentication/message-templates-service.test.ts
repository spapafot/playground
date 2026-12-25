import {
  CognitoIdentityProviderClient,
  DescribeUserPoolCommand,
  UpdateUserPoolCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  setInvitationMessage,
  setMfaMessage,
  setVerificationMessage,
} from './message-templates-service.js';

const POOL_ID = 'us-east-1_abc123';
const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
});

function sentUpdate() {
  return cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input;
}

beforeEach(() => {
  cognitoMock.reset();
  cognitoMock.on(DescribeUserPoolCommand).resolves({
    UserPool: {
      Id: POOL_ID,
      Name: 'lc-cog-auth-pool',
      MfaConfiguration: 'OFF',
      AdminCreateUserConfig: { AllowAdminCreateUserOnly: true },
      VerificationMessageTemplate: {
        DefaultEmailOption: 'CONFIRM_WITH_CODE',
        EmailSubject: 'Stored subject',
        EmailMessage: 'Stored code {####}',
        EmailMessageByLink: 'Stored link {##Verify##}',
      },
      SmsAuthenticationMessage: 'Old {####}',
    },
  });
  cognitoMock.on(UpdateUserPoolCommand).resolves({});
});

describe('setVerificationMessage', () => {
  it('should send both email variants with the chosen type', async () => {
    await setVerificationMessage(client, POOL_ID, {
      defaultEmailOption: 'CONFIRM_WITH_LINK',
      emailSubject: 'Your code',
      emailMessage: 'Code {####}',
      emailSubjectByLink: 'Verify',
      emailMessageByLink: 'Click {##Verify Email##}',
      smsMessage: 'Code {####}',
    });

    expect(sentUpdate()?.VerificationMessageTemplate).toEqual({
      DefaultEmailOption: 'CONFIRM_WITH_LINK',
      EmailSubject: 'Your code',
      EmailMessage: 'Code {####}',
      EmailSubjectByLink: 'Verify',
      EmailMessageByLink: 'Click {##Verify Email##}',
      SmsMessage: 'Code {####}',
    });
  });

  it('should keep every text that the request leaves out', async () => {
    await setVerificationMessage(client, POOL_ID, { smsMessage: 'Text {####}' });

    expect(sentUpdate()?.VerificationMessageTemplate).toEqual({
      DefaultEmailOption: 'CONFIRM_WITH_CODE',
      EmailSubject: 'Stored subject',
      EmailMessage: 'Stored code {####}',
      EmailMessageByLink: 'Stored link {##Verify##}',
      SmsMessage: 'Text {####}',
    });
  });
});

describe('setInvitationMessage', () => {
  it('should save the invitation and keep self-registration', async () => {
    await setInvitationMessage(client, POOL_ID, {
      emailSubject: 'Welcome',
      emailMessage: 'User {username} code {####}',
      smsMessage: 'User {username} code {####}',
    });

    expect(sentUpdate()?.AdminCreateUserConfig).toEqual({
      AllowAdminCreateUserOnly: true,
      InviteMessageTemplate: {
        EmailSubject: 'Welcome',
        EmailMessage: 'User {username} code {####}',
        SMSMessage: 'User {username} code {####}',
      },
    });
  });
});

describe('setInvitationMessage with one text', () => {
  it('should keep the texts of the other channels', async () => {
    cognitoMock.on(DescribeUserPoolCommand).resolves({
      UserPool: {
        Id: POOL_ID,
        Name: 'lc-cog-auth-pool',
        MfaConfiguration: 'OFF',
        AdminCreateUserConfig: {
          AllowAdminCreateUserOnly: true,
          InviteMessageTemplate: { EmailSubject: 'Stored', SMSMessage: 'Stored' },
        },
      },
    });

    await setInvitationMessage(client, POOL_ID, { emailSubject: 'Hello' });

    expect(sentUpdate()?.AdminCreateUserConfig).toEqual({
      AllowAdminCreateUserOnly: true,
      InviteMessageTemplate: { EmailSubject: 'Hello', SMSMessage: 'Stored' },
    });
  });
});

describe('setMfaMessage', () => {
  it('should save the SMS authentication message', async () => {
    await setMfaMessage(client, POOL_ID, 'Sign-in code {####}');

    expect(sentUpdate()?.SmsAuthenticationMessage).toBe('Sign-in code {####}');
  });
});
