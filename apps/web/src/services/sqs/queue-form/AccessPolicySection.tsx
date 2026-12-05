import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../components/InfoLink';
import { JsonBlock } from '../../../components/JsonBlock';
import {
  buildBasicPolicy,
  formatPolicy,
  type AccessScope,
  type PolicyMethod,
  type QueueFormContext,
} from './queue-form-model';
import type { QueueFormSectionProps } from './queue-form-types';

const ADVANCED_POLICY_ROWS = 20;
const PRINCIPALS_ROWS = 3;

const METHOD_TILES = [
  {
    value: 'basic',
    label: 'Basic',
    description: 'Use simple criteria to define a basic access policy.',
  },
  {
    value: 'advanced',
    label: 'Advanced',
    description: 'Use a JSON object to define an advanced access policy.',
  },
];

interface AccessChoiceProps {
  /** "send messages to" or "receive messages from". */
  action: string;
  scope: AccessScope;
  principals: string;
  errorText: string | undefined;
  onScopeChange: (scope: AccessScope) => void;
  onPrincipalsChange: (principals: string) => void;
}

function AccessChoice({
  action,
  scope,
  principals,
  errorText,
  onScopeChange,
  onPrincipalsChange,
}: AccessChoiceProps) {
  const label = `Define who can ${action} the queue`;

  return (
    <SpaceBetween size="s">
      <FormField label={label}>
        <RadioGroup
          ariaLabel={label}
          value={scope}
          items={[
            {
              value: 'owner',
              label: 'Only the queue owner',
              description: `Only the owner of the queue can ${action} the queue.`,
            },
            {
              value: 'specified',
              label: 'Only the specified AWS accounts, IAM users and roles',
              description:
                'Only the specified AWS account IDs, IAM users and roles can ' +
                `${action} the queue.`,
            },
          ]}
          onChange={({ detail }) => onScopeChange(detail.value as AccessScope)}
        />
      </FormField>
      {scope === 'specified' && (
        <FormField
          description="Enter AWS account IDs, IAM user ARNs or IAM role ARNs, separated by commas."
          errorText={errorText}
        >
          <Textarea
            ariaLabel={`AWS accounts, IAM users and roles that can ${action} the queue`}
            rows={PRINCIPALS_ROWS}
            value={principals}
            placeholder="111122223333, arn:aws:iam::111122223333:role/MyRole"
            onChange={({ detail }) => onPrincipalsChange(detail.value)}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

export function AccessPolicySection({
  values,
  errors,
  context,
  onChange,
}: QueueFormSectionProps & { context: QueueFormContext }) {
  const generatedPolicy = formatPolicy(buildBasicPolicy(values, context));

  function changeMethod(method: PolicyMethod): void {
    // The JSON editor starts from what the Basic choices generated, as in the console.
    const startsAdvancedEmpty = method === 'advanced' && values.advancedPolicy.trim() === '';
    onChange({
      policyMethod: method,
      ...(startsAdvancedEmpty ? { advancedPolicy: generatedPolicy } : {}),
    });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Access policy" />}
          description="Define who can access your queue."
        >
          Access policy
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField label="Choose method" stretch>
          <Tiles
            ariaLabel="Choose method"
            columns={2}
            value={values.policyMethod}
            items={METHOD_TILES}
            onChange={({ detail }) => changeMethod(detail.value as PolicyMethod)}
          />
        </FormField>
        {values.policyMethod === 'basic' ? (
          <ColumnLayout columns={2}>
            <SpaceBetween size="l">
              <AccessChoice
                action="send messages to"
                scope={values.sendAccess}
                principals={values.sendPrincipals}
                errorText={errors.sendPrincipals}
                onScopeChange={(sendAccess) => onChange({ sendAccess })}
                onPrincipalsChange={(sendPrincipals) => onChange({ sendPrincipals })}
              />
              <AccessChoice
                action="receive messages from"
                scope={values.receiveAccess}
                principals={values.receivePrincipals}
                errorText={errors.receivePrincipals}
                onScopeChange={(receiveAccess) => onChange({ receiveAccess })}
                onPrincipalsChange={(receivePrincipals) => onChange({ receivePrincipals })}
              />
            </SpaceBetween>
            <FormField label="JSON (read-only)" stretch>
              <JsonBlock label="Access policy JSON" text={generatedPolicy} />
            </FormField>
          </ColumnLayout>
        ) : (
          <FormField
            label="JSON"
            description="Edit the access policy document."
            errorText={errors.advancedPolicy}
            stretch
          >
            <div className="playground-monospace-input">
              <Textarea
                rows={ADVANCED_POLICY_ROWS}
                spellcheck={false}
                value={values.advancedPolicy}
                onChange={({ detail }) => onChange({ advancedPolicy: detail.value })}
              />
            </div>
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}
