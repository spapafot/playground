import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { changesSince } from '../../changes-since';
import { cognitoPaths } from '../../cognito-paths';
import { cognitoKeys } from '../../cognito-queries';
import type { EmailSender, UserPoolDetail } from '../../cognito-types';
import { errorsOfChanges } from '../../errors-of-changes';
import { authenticationApi } from '../authentication-api';
import { parseFromAddress, REGION_OPTION } from '../authentication-format';
import { useMfaConfig } from '../authentication-queries';
import type { EmailChange, EmailSettings, MfaConfigDetail } from '../authentication-types';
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

function senderOf(pool: UserPoolDetail): EmailSender {
  const { sendingAccount, sourceArn, from, configurationSet } = pool.emailConfiguration;
  return { sendingAccount, sourceArn, from, configurationSet };
}

/** Cognito sends the codes of email MFA only with Amazon SES. */
function usesEmailMfa(mfaConfig: MfaConfigDetail | undefined): boolean {
  return mfaConfig !== undefined && mfaConfig.mfaConfiguration !== 'OFF' && mfaConfig.emailEnabled;
}

function EmailForm({ pool }: { pool: UserPoolDetail }) {
  const mfaConfig = useMfaConfig(pool.id);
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
  const loaded = useLoadedState(cognitoKeys.userPool(pool.id), pool);
  const { submit, isSaving, failure } = useSettingsSave(authenticationApi.setEmail, {
    poolId: pool.id,
    returnPath,
    successMessage: `Email configuration for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update the email configuration',
    onRefused: loaded.reloadAfter,
  });

  const isSes = sendingAccount === 'DEVELOPER';
  const isEmailMfaInTheWay =
    !isSes && email.sendingAccount === 'DEVELOPER' && usesEmailMfa(mfaConfig.data);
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

  /** The parts of the sender belong together, so a save goes with the one it was made from. */
  function toSenderChanges(): EmailChange | undefined {
    const opened: Partial<EmailSettings> = {
      sendingAccount: email.sendingAccount,
      fromEmailAddress: storedFromAddress,
      fromSenderName: from.senderName,
      configurationSet: email.configurationSet,
    };
    const edited: Partial<EmailSettings> = {
      sendingAccount,
      ...(isSes && {
        fromEmailAddress: fromAddress.trim(),
        fromSenderName: optionalText(senderName),
        configurationSet: optionalText(configurationSet),
      }),
    };
    const changes = changesSince(opened, edited);
    if (!changes) return undefined;
    if (!loaded.hasChanged) return { ...changes, loaded: senderOf(pool) };
    return {
      ...edited,
      // A pool with only an identity has no address to send
      fromEmailAddress: edited.fromEmailAddress || undefined,
      ...(isSes && email.sourceArn ? { sourceArn: email.sourceArn } : {}),
      loaded: senderOf(loaded.state),
    };
  }

  function toChanges(): EmailChange | undefined {
    const replyToChange = changesSince<Partial<EmailSettings>>(
      { replyToEmailAddress: email.replyToEmailAddress },
      { replyToEmailAddress: optionalText(replyTo) },
    );
    const senderChanges = toSenderChanges();
    return replyToChange || senderChanges ? { ...replyToChange, ...senderChanges } : undefined;
  }

  async function onSubmit(): Promise<void> {
    setHasSubmitted(true);
    if (Object.values(errors).some((error) => error !== undefined)) return;
    // The way to turn email MFA off is on another page, which may be open in another tab
    if (isEmailMfaInTheWay && usesEmailMfa((await mfaConfig.refetch()).data)) return;
    submit(toChanges());
  }

  return (
    <SettingsForm
      title="Edit email"
      cancelPath={returnPath}
      isSubmitting={isSaving || mfaConfig.isRefetching}
      failure={failure}
      onSubmit={() => void onSubmit()}
    >
      <Container header={<Header variant="h2">Email</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Email provider"
            description="Choose how your user pool sends email messages to users."
            errorText={
              isEmailMfaInTheWay && (
                <>
                  Email MFA needs Amazon SES. Turn off the MFA method &quot;Email message&quot; in{' '}
                  <RouterLink href={cognitoPaths.section(pool.id, 'signIn')}>Sign-in</RouterLink>{' '}
                  first.
                </>
              )
            }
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
      {loaded.hasChanged && (
        <ChangedElsewhereAlert setting="The email sender">
          Save again to replace the email provider, the FROM address with its name and SES identity,
          and the configuration set with the ones on this page, or cancel to see them.
        </ChangedElsewhereAlert>
      )}
    </SettingsForm>
  );
}

export function EditEmailPage() {
  const { poolId = '' } = useParams();
  return (
    <OpenedPoolSettings poolId={poolId}>{(pool) => <EmailForm pool={pool} />}</OpenedPoolSettings>
  );
}
