import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { changesSince } from '../../changes-since';
import { cognitoPaths } from '../../cognito-paths';
import type { UserPoolDetail } from '../../cognito-types';
import { errorsOfChanges } from '../../errors-of-changes';
import { authenticationApi } from '../authentication-api';
import { parseFromAddress, REGION_OPTION } from '../authentication-format';
import type { EmailSettings } from '../authentication-types';
import { optionalText, validateEmailAddress } from '../authentication-validation';
import { OpenedPoolSettings } from '../components/PoolSettingsContent';
import { SettingsForm } from '../components/SettingsForm';
import { useSettingsSave } from '../components/use-settings-save';
import { EMAIL_PROVIDER_LABELS } from './methods-format';

type SendingAccount = UserPoolDetail['emailConfiguration']['sendingAccount'];

const CONFIGURATION_SET_PATTERN = /^[\w-]{1,64}$/;

interface EmailFormErrors {
  fromAddress?: string;
  senderName?: string;
  replyTo?: string;
  configurationSet?: string;
}

function validateSenderName(value: string): string | undefined {
  return /[<>]/.test(value) ? 'The sender name cannot contain < or >.' : undefined;
}

function validateConfigurationSet(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '' || CONFIGURATION_SET_PATTERN.test(trimmed)) return undefined;
  return 'Up to 64 letters, numbers, hyphens (-) and underscores (_).';
}

function EmailForm({ pool }: { pool: UserPoolDetail }) {
  const email = pool.emailConfiguration;
  const from = parseFromAddress(email.from, email.sourceArn);
  const storedFromAddress = email.sendingAccount === 'DEVELOPER' ? (from.address ?? '') : '';
  const returnPath = cognitoPaths.section(pool.id, 'authenticationMethods');
  const [sendingAccount, setSendingAccount] = useState<SendingAccount>(email.sendingAccount);
  const [fromAddress, setFromAddress] = useState(storedFromAddress);
  const [senderName, setSenderName] = useState(from.senderName ?? '');
  const [replyTo, setReplyTo] = useState(email.replyToEmailAddress ?? '');
  const [configurationSet, setConfigurationSet] = useState(email.configurationSet ?? '');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { submit, isSaving, failure } = useSettingsSave(authenticationApi.setEmail, {
    poolId: pool.id,
    returnPath,
    successMessage: `Email configuration for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update the email configuration',
  });

  const isSes = sendingAccount === 'DEVELOPER';
  const allErrors: EmailFormErrors = {
    fromAddress: isSes ? validateEmailAddress(fromAddress, true) : undefined,
    senderName: isSes ? validateSenderName(senderName) : undefined,
    replyTo: validateEmailAddress(replyTo, false),
    configurationSet: isSes ? validateConfigurationSet(configurationSet) : undefined,
  };
  // Another sending account needs its fields, also those that are still empty
  const errors: EmailFormErrors =
    sendingAccount === email.sendingAccount
      ? errorsOfChanges(
          allErrors,
          {
            fromAddress: storedFromAddress,
            senderName: from.senderName ?? '',
            replyTo: email.replyToEmailAddress ?? '',
            configurationSet: email.configurationSet ?? '',
          },
          { fromAddress, senderName, replyTo, configurationSet },
        )
      : allErrors;
  const shownErrors: EmailFormErrors = hasSubmitted ? errors : {};

  function toChanges(): Partial<EmailSettings> | undefined {
    const loaded: Partial<EmailSettings> = {
      sendingAccount: email.sendingAccount,
      replyToEmailAddress: email.replyToEmailAddress,
      fromEmailAddress: storedFromAddress,
      fromSenderName: from.senderName,
      configurationSet: email.configurationSet,
    };
    return changesSince(loaded, {
      sendingAccount,
      replyToEmailAddress: optionalText(replyTo),
      ...(isSes && {
        fromEmailAddress: fromAddress.trim(),
        fromSenderName: optionalText(senderName),
        configurationSet: optionalText(configurationSet),
      }),
    });
  }

  function onSubmit(): void {
    setHasSubmitted(true);
    if (Object.values(errors).some((error) => error !== undefined)) return;
    submit(toChanges());
  }

  return (
    <SettingsForm
      title="Edit email"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={onSubmit}
    >
      <Container header={<Header variant="h2">Email</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Email provider"
            description="Choose how your user pool sends email messages to users."
          >
            <RadioGroup
              ariaLabel="Email provider"
              value={sendingAccount}
              onChange={({ detail }) => setSendingAccount(detail.value as SendingAccount)}
              items={[
                {
                  value: 'COGNITO_DEFAULT',
                  label: EMAIL_PROVIDER_LABELS.COGNITO_DEFAULT,
                  description:
                    'Cognito sends email messages from its own address, with a daily limit.',
                },
                {
                  value: 'DEVELOPER',
                  label: EMAIL_PROVIDER_LABELS.DEVELOPER,
                  description: 'Cognito sends email messages from your Amazon SES identity.',
                },
              ]}
            />
          </FormField>
          {isSes && (
            <SpaceBetween size="l">
              <FormField label="SES Region">
                <Select
                  selectedOption={REGION_OPTION}
                  options={[REGION_OPTION]}
                  onChange={() => undefined}
                />
              </FormField>
              <FormField
                label="FROM email address"
                description="The email address of a verified Amazon SES identity whose sending authorization policy allows Amazon Cognito to send."
                errorText={shownErrors.fromAddress}
              >
                <Input
                  value={fromAddress}
                  type="email"
                  placeholder="name@example.com"
                  onChange={({ detail }) => setFromAddress(detail.value)}
                />
              </FormField>
              <FormField
                label="FROM sender name - optional"
                description="The name that appears before the FROM email address."
                errorText={shownErrors.senderName}
              >
                <Input value={senderName} onChange={({ detail }) => setSenderName(detail.value)} />
              </FormField>
            </SpaceBetween>
          )}
          <FormField
            label="REPLY-TO email address - optional"
            description="The address that receives the replies to your messages."
            errorText={shownErrors.replyTo}
          >
            <Input
              value={replyTo}
              type="email"
              placeholder="name@example.com"
              onChange={({ detail }) => setReplyTo(detail.value)}
            />
          </FormField>
          {isSes && (
            <FormField
              label="Configuration set - optional"
              description="The Amazon SES configuration set to apply to the messages."
              errorText={shownErrors.configurationSet}
            >
              <Input
                value={configurationSet}
                onChange={({ detail }) => setConfigurationSet(detail.value)}
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
    </SettingsForm>
  );
}

export function EditEmailPage() {
  const { poolId = '' } = useParams();
  return (
    <OpenedPoolSettings poolId={poolId}>{(pool) => <EmailForm pool={pool} />}</OpenedPoolSettings>
  );
}
