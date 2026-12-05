import ColumnLayout from '@cloudscape-design/components/column-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../components/InfoLink';
import { JsonBlock } from '../../../components/JsonBlock';
import { JsonEditor } from '../../../components/JsonEditor';
import { OptionalHeading } from './OptionalHeading';
import {
  buildBasicPolicy,
  formatJson,
  type AccessScope,
  type PolicyMethod,
  type TopicFormContext,
} from './topic-form-model';
import type { TopicFormSectionProps } from './topic-form-types';

const ADVANCED_EDITOR_HEIGHT_PX = 400;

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

/** "publish to" or "subscribe to", as the option descriptions word it. */
type AccessVerb = 'publish to' | 'subscribe to';

function accessOptions(verb: AccessVerb): SelectProps.Option[] {
  return [
    {
      value: 'owner',
      label: 'Only the topic owner',
      description: `Only the owner of the topic can ${verb} the topic`,
    },
    { value: 'everyone', label: 'Everyone', description: `Anybody can ${verb} the topic` },
    {
      value: 'specified',
      label: 'Only the specified AWS accounts',
      description: `Only the specified AWS accounts can ${verb} the topic`,
    },
  ];
}

interface AccessChoiceProps {
  label: string;
  description: string;
  verb: AccessVerb;
  scope: AccessScope;
  accounts: string;
  errorText: string | undefined;
  onScopeChange: (scope: AccessScope) => void;
  onAccountsChange: (accounts: string) => void;
}

function AccessChoice({
  label,
  description,
  verb,
  scope,
  accounts,
  errorText,
  onScopeChange,
  onAccountsChange,
}: AccessChoiceProps) {
  const options = accessOptions(verb);

  return (
    <SpaceBetween size="s">
      <FormField label={label} description={description}>
        <Select
          triggerVariant="option"
          selectedOption={options.find((option) => option.value === scope) ?? null}
          options={options}
          onChange={({ detail }) => onScopeChange(detail.selectedOption.value as AccessScope)}
        />
      </FormField>
      {scope === 'specified' && (
        <FormField
          description="Enter 12-digit AWS account IDs, separated by commas."
          errorText={errorText}
        >
          <Input
            ariaLabel={`AWS accounts that can ${verb} the topic`}
            value={accounts}
            placeholder="111122223333, 444455556666"
            onChange={({ detail }) => onAccountsChange(detail.value)}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

export function AccessPolicySection({
  mode,
  values,
  errors,
  context,
  onChange,
}: TopicFormSectionProps & { context: TopicFormContext }) {
  const generatedPolicy = formatJson(buildBasicPolicy(values, context));

  function changeMethod(method: PolicyMethod): void {
    // The JSON editor starts from what the Basic choices generated, as in the console.
    const startsAdvancedEmpty = method === 'advanced' && values.advancedPolicy.trim() === '';
    onChange({
      policyMethod: method,
      ...(startsAdvancedEmpty ? { advancedPolicy: generatedPolicy } : {}),
    });
  }

  return (
    <ExpandableSection
      variant="container"
      headingTagOverride="h2"
      defaultExpanded={mode === 'edit'}
      headerText={<OptionalHeading text="Access policy" />}
      headerInfo={<InfoLink topic="Access policy" />}
      headerDescription={
        'This policy defines who can access your topic. By default, only the topic owner can ' +
        'publish or subscribe to the topic.'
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
                label="Publishers"
                description="Specify who can publish messages to the topic."
                verb="publish to"
                scope={values.publishers}
                accounts={values.publisherAccounts}
                errorText={errors.fields.publisherAccounts}
                onScopeChange={(publishers) => onChange({ publishers })}
                onAccountsChange={(publisherAccounts) => onChange({ publisherAccounts })}
              />
              <AccessChoice
                label="Subscribers"
                description="Specify who can subscribe to this topic."
                verb="subscribe to"
                scope={values.subscribers}
                accounts={values.subscriberAccounts}
                errorText={errors.fields.subscriberAccounts}
                onScopeChange={(subscribers) => onChange({ subscribers })}
                onAccountsChange={(subscriberAccounts) => onChange({ subscriberAccounts })}
              />
            </SpaceBetween>
            <FormField label="JSON preview" stretch>
              <JsonBlock label="Access policy JSON preview" text={generatedPolicy} />
            </FormField>
          </ColumnLayout>
        ) : (
          <FormField label="JSON editor" description="Edit the access policy document." stretch>
            <JsonEditor
              ariaLabel="Access policy JSON"
              value={values.advancedPolicy}
              height={ADVANCED_EDITOR_HEIGHT_PX}
              errorText={errors.fields.advancedPolicy}
              onChange={(advancedPolicy) => onChange({ advancedPolicy })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </ExpandableSection>
  );
}
