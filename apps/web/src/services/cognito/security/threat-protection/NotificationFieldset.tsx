import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import type { NotificationTemplate } from '../security-types';
import {
  NOTIFICATION_TEMPLATES,
  type NotificationFields,
  type NotificationTemplateName,
  type RiskSettingsErrors,
  type TemplateErrors,
} from './risk-settings-form';

const TEMPLATE_NAMES: Record<NotificationTemplateName, string> = {
  noActionEmail: 'Allowed sign-in',
  mfaEmail: 'MFA',
  blockEmail: 'Blocked sign-in',
};
const EMPTY_TEMPLATE: NotificationTemplate = { subject: '', htmlBody: null, textBody: null };

/** An emptied body is left out: the message then has only the other format. */
function toBody(value: string): string | null {
  return value === '' ? null : value;
}

interface TemplateFieldsProps {
  name: string;
  template: NotificationTemplate | null;
  errors?: TemplateErrors;
  onChange: (template: NotificationTemplate | null) => void;
}

function TemplateFields({ name, template, errors, onChange }: TemplateFieldsProps) {
  return (
    <SpaceBetween size="s">
      <Checkbox
        checked={template !== null}
        description="Without a custom message, Cognito sends its own."
        onChange={({ detail }) => onChange(detail.checked ? EMPTY_TEMPLATE : null)}
      >
        Use a custom {name} message
      </Checkbox>
      {template && (
        <SpaceBetween size="s">
          <FormField label={`${name} subject`} errorText={errors?.subject}>
            <Input
              value={template.subject}
              onChange={({ detail }) => onChange({ ...template, subject: detail.value })}
            />
          </FormField>
          <FormField label={`${name} HTML message`} errorText={errors?.htmlBody}>
            <Textarea
              value={template.htmlBody ?? ''}
              onChange={({ detail }) => onChange({ ...template, htmlBody: toBody(detail.value) })}
            />
          </FormField>
          <FormField label={`${name} plaintext message`} errorText={errors?.textBody}>
            <Textarea
              value={template.textBody ?? ''}
              onChange={({ detail }) => onChange({ ...template, textBody: toBody(detail.value) })}
            />
          </FormField>
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}

interface NotificationFieldsetProps {
  value: NotificationFields;
  errors?: RiskSettingsErrors;
  onChange: (change: Partial<NotificationFields>) => void;
}

/** The email that tells a user about a risky sign-in. */
export function NotificationFieldset({ value, errors, onChange }: NotificationFieldsetProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="FROM email address"
        description="The email address of a verified Amazon SES identity whose sending authorization policy allows Amazon Cognito to send."
        errorText={errors?.fromAddress}
      >
        <Input
          value={value.fromAddress}
          type="email"
          placeholder="name@example.com"
          onChange={({ detail }) => onChange({ fromAddress: detail.value })}
        />
      </FormField>
      <FormField
        label="FROM sender name - optional"
        description="The name that appears before the FROM email address."
        errorText={errors?.senderName}
      >
        <Input
          value={value.senderName}
          onChange={({ detail }) => onChange({ senderName: detail.value })}
        />
      </FormField>
      <FormField
        label="REPLY-TO email address - optional"
        description="The address that receives the replies to your messages."
        errorText={errors?.replyTo}
      >
        <Input
          value={value.replyTo}
          type="email"
          placeholder="name@example.com"
          onChange={({ detail }) => onChange({ replyTo: detail.value })}
        />
      </FormField>
      <ExpandableSection headerText="Email templates" defaultExpanded>
        <SpaceBetween size="l">
          {NOTIFICATION_TEMPLATES.map((name) => (
            <TemplateFields
              key={name}
              name={TEMPLATE_NAMES[name]}
              template={value[name]}
              errors={errors?.templates[name]}
              onChange={(template) => onChange({ [name]: template })}
            />
          ))}
        </SpaceBetween>
      </ExpandableSection>
    </SpaceBetween>
  );
}
