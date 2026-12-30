import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { ErrorOpenedSection } from '../../../components/ErrorOpenedSection';
import type { ResponseBody, Scope } from '../waf-types';
import { hasActionErrors } from './action-draft';
import { ActionSelect } from './ActionSelect';
import { type CombinedDraft, isSeveral } from './combined-draft';
import { CombinedFields } from './CombinedFields';
import { CustomActionFields } from './CustomActionFields';
import { GroupFields } from './GroupFields';
import { LabelsField } from './LabelsField';
import type { NewAddresses } from './new-addresses';
import { RateFields } from './RateFields';
import type { RuleDraft, RuleErrors } from './rule-draft';
import { GeoRuleFields, IpRuleFields, NewAddressesFields } from './SimpleRuleFields';

/** The short forms of the console for a rule with one statement about addresses or countries. */
export type ShortForm = 'ip' | 'geo';

export interface AddressesProps {
  addresses: NewAddresses;
  needsAddresses: boolean;
  addressesError: string | undefined;
  onAddressesChange: (addresses: NewAddresses) => void;
}

interface RuleContentFieldsProps extends AddressesProps {
  draft: RuleDraft;
  /** Undefined until the first try to save. */
  errors: RuleErrors | undefined;
  scope: Scope;
  shortForm: ShortForm | undefined;
  responseBodies: Readonly<Record<string, ResponseBody>>;
  onChange: (changes: Partial<RuleDraft>) => void;
}

/** After an edit as JSON, the rule can be one that the short form has no fields for. */
function fitsShortForm(shortForm: ShortForm | undefined, statement: CombinedDraft): boolean {
  return !isSeveral(statement.combination) && statement.statements[0]?.inspect === shortForm;
}

function CustomContentFields({
  statement,
  ...props
}: Omit<RuleContentFieldsProps, 'responseBodies'> & { statement: CombinedDraft }) {
  const { draft, errors, scope, shortForm, onChange } = props;
  const { addresses, needsAddresses, addressesError, onAddressesChange } = props;
  const changeStatement = (changed: CombinedDraft) =>
    onChange({ content: { kind: 'custom', statement: changed } });

  if (shortForm === 'geo' && fitsShortForm(shortForm, statement)) {
    return (
      <GeoRuleFields draft={statement} errors={errors?.statement} onChange={changeStatement} />
    );
  }
  if (shortForm === 'ip' && fitsShortForm(shortForm, statement)) {
    return (
      <IpRuleFields
        draft={statement}
        errors={errors?.statement}
        scope={scope}
        ruleName={draft.name}
        addresses={addresses}
        addressesError={addressesError}
        onAddressesChange={onAddressesChange}
        onChange={changeStatement}
      />
    );
  }
  return (
    <SpaceBetween size="l">
      <CombinedFields
        draft={statement}
        errors={errors?.statement}
        scope={scope}
        onChange={changeStatement}
      />
      {needsAddresses && (
        <Container>
          <NewAddressesFields
            addresses={addresses}
            error={addressesError}
            ruleName={draft.name}
            onChange={onAddressesChange}
          />
        </Container>
      )}
    </SpaceBetween>
  );
}

function ContentFields(props: RuleContentFieldsProps): ReactNode {
  const { draft, errors, scope, onChange } = props;
  const { content } = draft;
  switch (content.kind) {
    case 'custom':
      return <CustomContentFields {...props} statement={content.statement} />;
    case 'rate':
      return (
        <RateFields
          draft={content.rate}
          errors={errors?.rate}
          scope={scope}
          onChange={(changes) =>
            onChange({ content: { kind: 'rate', rate: { ...content.rate, ...changes } } })
          }
        />
      );
    case 'group':
      return (
        <GroupFields
          draft={content.group}
          errors={errors?.group}
          scope={scope}
          onChange={(changes) =>
            onChange({ content: { kind: 'group', group: { ...content.group, ...changes } } })
          }
        />
      );
  }
}

/** The visual editor of a rule. */
export function RuleContentFields(props: RuleContentFieldsProps) {
  const { draft, errors, responseBodies, onChange } = props;
  const { name, action, labels, content } = draft;
  const isGroup = content.kind === 'group';
  return (
    <SpaceBetween size="l">
      {!isGroup && (
        <ActionSelect
          value={action.type}
          onChange={(type) => onChange({ action: { ...action, type } })}
        />
      )}
      <FormField
        label="Rule name"
        constraintText="Names must use 1-128 characters from A-Z, a-z, 0-9, hyphen, and underscore."
        errorText={errors?.name}
      >
        <Input value={name} onChange={({ detail }) => onChange({ name: detail.value })} />
      </FormField>
      <ContentFields {...props} />
      {!isGroup && (
        <ErrorOpenedSection
          defaultExpanded
          variant="container"
          headerText={
            <>
              Custom response - <i>optional</i>
            </>
          }
          hasErrors={errors?.action !== undefined && hasActionErrors(errors.action)}
        >
          <CustomActionFields
            draft={action}
            errors={errors?.action}
            responseBodies={responseBodies}
            onChange={(changed) => onChange({ action: changed })}
          />
        </ErrorOpenedSection>
      )}
      {!isGroup && (
        <ErrorOpenedSection
          defaultExpanded
          variant="container"
          headerText={
            <>
              Add labels - <i>optional</i>
            </>
          }
          hasErrors={errors?.labels.some(Boolean) ?? false}
        >
          <LabelsField
            labels={labels}
            errors={errors?.labels ?? []}
            onChange={(changed) => onChange({ labels: changed })}
          />
        </ErrorOpenedSection>
      )}
    </SpaceBetween>
  );
}
