import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { cognitoPaths } from '../../cognito-paths';
import type { UserPoolDetail } from '../../cognito-types';
import { authenticationApi } from '../authentication-api';
import type { VerificationType } from '../authentication-types';
import { PoolSettingsContent } from '../components/PoolSettingsContent';
import { SettingsForm } from '../components/SettingsForm';
import { useSettingsSave } from '../components/use-settings-save';
import {
  CODE_PLACEHOLDER,
  DEFAULT_TEMPLATES,
  EMAIL_MESSAGE_CONSTRAINT,
  LINK_PLACEHOLDER_EXAMPLE,
  SMS_MESSAGE_CONSTRAINT,
  SUBJECT_CONSTRAINT,
  USERNAME_PLACEHOLDER,
  validateEmailCodeMessage,
  validateEmailLinkMessage,
  validateInvitationEmailMessage,
  validateInvitationSmsMessage,
  validateSmsCodeMessage,
  validateSubject,
} from './template-rules';

const TEXTAREA_ROWS = 4;

function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

interface MessageFieldProps {
  label: string;
  description: string;
  constraintText: string;
  value: string;
  errorText?: string;
  onChange: (value: string) => void;
}

function SubjectField({
  value,
  errorText,
  onChange,
}: Omit<MessageFieldProps, 'label' | 'description' | 'constraintText'>) {
  return (
    <FormField label="Email subject" constraintText={SUBJECT_CONSTRAINT} errorText={errorText}>
      <Input value={value} onChange={({ detail }) => onChange(detail.value)} />
    </FormField>
  );
}

function MessageField({
  label,
  description,
  constraintText,
  value,
  errorText,
  onChange,
}: MessageFieldProps) {
  return (
    <FormField
      label={label}
      description={description}
      constraintText={constraintText}
      errorText={errorText}
    >
      <Textarea
        rows={TEXTAREA_ROWS}
        value={value}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

function useTemplateSave<Value>(
  pool: UserPoolDetail,
  save: (poolId: string, value: Value) => Promise<void>,
  messageName: string,
) {
  return useSettingsSave(save, {
    poolId: pool.id,
    returnPath: cognitoPaths.section(pool.id, 'messageTemplates'),
    successMessage: `${messageName} for user pool ${pool.name} updated.`,
    failureHeader: `Failed to update the ${messageName.toLowerCase()}`,
  });
}

function VerificationMessageForm({ pool }: { pool: UserPoolDetail }) {
  const template = pool.verificationMessageTemplate;
  const [verificationType, setVerificationType] = useState<VerificationType>(
    template.defaultEmailOption,
  );
  const [codeSubject, setCodeSubject] = useState(
    template.emailSubject ?? DEFAULT_TEMPLATES.verificationEmailSubject,
  );
  const [codeMessage, setCodeMessage] = useState(
    template.emailMessage ?? DEFAULT_TEMPLATES.verificationEmailMessage,
  );
  const [linkSubject, setLinkSubject] = useState(
    template.emailSubjectByLink ?? DEFAULT_TEMPLATES.verificationLinkSubject,
  );
  const [linkMessage, setLinkMessage] = useState(
    template.emailMessageByLink ?? DEFAULT_TEMPLATES.verificationLinkMessage,
  );
  const [smsMessage, setSmsMessage] = useState(
    template.smsMessage ?? DEFAULT_TEMPLATES.verificationSmsMessage,
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { submit, isSaving } = useTemplateSave(
    pool,
    authenticationApi.setVerificationMessage,
    'Verification message',
  );
  const isLink = verificationType === 'CONFIRM_WITH_LINK';
  const subject = isLink ? linkSubject : codeSubject;
  const message = isLink ? linkMessage : codeMessage;
  const errors = {
    subject: validateSubject(subject),
    message: isLink ? validateEmailLinkMessage(message) : validateEmailCodeMessage(message),
    sms: validateSmsCodeMessage(smsMessage),
  };
  const shown: Partial<typeof errors> = hasSubmitted ? errors : {};

  function onSubmit(): void {
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    // The other type's text goes back as the pool has it, so switching back finds it again
    submit({
      defaultEmailOption: verificationType,
      emailSubject: isLink ? template.emailSubject : codeSubject,
      emailMessage: isLink ? template.emailMessage : codeMessage,
      emailSubjectByLink: isLink ? linkSubject : template.emailSubjectByLink,
      emailMessageByLink: isLink ? linkMessage : template.emailMessageByLink,
      smsMessage,
    });
  }

  return (
    <SettingsForm
      title="Edit verification message"
      cancelPath={cognitoPaths.section(pool.id, 'messageTemplates')}
      isSubmitting={isSaving}
      onSubmit={onSubmit}
    >
      <Container header={<Header variant="h2">Verification message</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Verification type"
            description="Choose how users verify their email address."
          >
            <RadioGroup
              ariaLabel="Verification type"
              value={verificationType}
              onChange={({ detail }) => setVerificationType(detail.value as VerificationType)}
              items={[
                {
                  value: 'CONFIRM_WITH_CODE',
                  label: 'Code',
                  description: 'Users enter a code from the email message.',
                },
                {
                  value: 'CONFIRM_WITH_LINK',
                  label: 'Link',
                  description: 'Users select a link in the email message.',
                },
              ]}
            />
          </FormField>
          <SubjectField
            value={subject}
            errorText={shown.subject}
            onChange={isLink ? setLinkSubject : setCodeSubject}
          />
          <MessageField
            label="Email message"
            description={
              isLink
                ? `Place the verification link with ${LINK_PLACEHOLDER_EXAMPLE}; the text between the markers becomes the link text.`
                : `Place the verification code with ${CODE_PLACEHOLDER}.`
            }
            constraintText={EMAIL_MESSAGE_CONSTRAINT}
            value={message}
            errorText={shown.message}
            onChange={isLink ? setLinkMessage : setCodeMessage}
          />
          <MessageField
            label="SMS message"
            description={`Place the verification code with ${CODE_PLACEHOLDER}.`}
            constraintText={SMS_MESSAGE_CONSTRAINT}
            value={smsMessage}
            errorText={shown.sms}
            onChange={setSmsMessage}
          />
        </SpaceBetween>
      </Container>
    </SettingsForm>
  );
}

function InvitationMessageForm({ pool }: { pool: UserPoolDetail }) {
  const template = pool.inviteMessageTemplate;
  const [subject, setSubject] = useState(
    template.emailSubject ?? DEFAULT_TEMPLATES.invitationEmailSubject,
  );
  const [emailMessage, setEmailMessage] = useState(
    template.emailMessage ?? DEFAULT_TEMPLATES.invitationEmailMessage,
  );
  const [smsMessage, setSmsMessage] = useState(
    template.smsMessage ?? DEFAULT_TEMPLATES.invitationSmsMessage,
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { submit, isSaving } = useTemplateSave(
    pool,
    authenticationApi.setInvitationMessage,
    'Invitation message',
  );
  const errors = {
    subject: validateSubject(subject),
    email: validateInvitationEmailMessage(emailMessage),
    sms: validateInvitationSmsMessage(smsMessage),
  };
  const shown: Partial<typeof errors> = hasSubmitted ? errors : {};
  const placeholders = `Place the user name with ${USERNAME_PLACEHOLDER} and the temporary password with ${CODE_PLACEHOLDER}.`;

  function onSubmit(): void {
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    submit({ emailSubject: subject, emailMessage, smsMessage });
  }

  return (
    <SettingsForm
      title="Edit invitation message"
      description="Cognito sends this message to users that an administrator creates."
      cancelPath={cognitoPaths.section(pool.id, 'messageTemplates')}
      isSubmitting={isSaving}
      onSubmit={onSubmit}
    >
      <Container header={<Header variant="h2">Invitation message</Header>}>
        <SpaceBetween size="l">
          <SubjectField value={subject} errorText={shown.subject} onChange={setSubject} />
          <MessageField
            label="Email message"
            description={placeholders}
            constraintText={EMAIL_MESSAGE_CONSTRAINT}
            value={emailMessage}
            errorText={shown.email}
            onChange={setEmailMessage}
          />
          <MessageField
            label="SMS message"
            description={placeholders}
            constraintText={SMS_MESSAGE_CONSTRAINT}
            value={smsMessage}
            errorText={shown.sms}
            onChange={setSmsMessage}
          />
        </SpaceBetween>
      </Container>
    </SettingsForm>
  );
}

function MfaMessageForm({ pool }: { pool: UserPoolDetail }) {
  const [smsMessage, setSmsMessage] = useState(
    pool.smsAuthenticationMessage ?? DEFAULT_TEMPLATES.mfaSmsMessage,
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { submit, isSaving } = useTemplateSave(
    pool,
    authenticationApi.setMfaMessage,
    'MFA message',
  );
  const error = validateSmsCodeMessage(smsMessage);

  function onSubmit(): void {
    setHasSubmitted(true);
    if (error) return;
    submit(smsMessage);
  }

  return (
    <SettingsForm
      title="Edit MFA message"
      description="Cognito sends this message with the code of SMS multi-factor authentication and SMS sign-in."
      cancelPath={cognitoPaths.section(pool.id, 'messageTemplates')}
      isSubmitting={isSaving}
      onSubmit={onSubmit}
    >
      <Container header={<Header variant="h2">MFA message</Header>}>
        <MessageField
          label="SMS message"
          description={`Place the authentication code with ${CODE_PLACEHOLDER}.`}
          constraintText={SMS_MESSAGE_CONSTRAINT}
          value={smsMessage}
          errorText={hasSubmitted ? error : undefined}
          onChange={setSmsMessage}
        />
      </Container>
    </SettingsForm>
  );
}

export function EditVerificationMessagePage() {
  const { poolId = '' } = useParams();
  return (
    <PoolSettingsContent poolId={poolId}>
      {(pool) => <VerificationMessageForm pool={pool} />}
    </PoolSettingsContent>
  );
}

export function EditInvitationMessagePage() {
  const { poolId = '' } = useParams();
  return (
    <PoolSettingsContent poolId={poolId}>
      {(pool) => <InvitationMessageForm pool={pool} />}
    </PoolSettingsContent>
  );
}

export function EditMfaMessagePage() {
  const { poolId = '' } = useParams();
  return (
    <PoolSettingsContent poolId={poolId}>
      {(pool) => <MfaMessageForm pool={pool} />}
    </PoolSettingsContent>
  );
}
