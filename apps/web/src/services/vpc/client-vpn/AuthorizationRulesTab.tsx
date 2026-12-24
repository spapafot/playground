import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { formatValue } from '../../ec2/ec2-format';
import { ActionDialog } from '../components/ActionDialog';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { DescriptionField, isDescriptionValid } from '../components/DescriptionField';
import { EntriesTable } from '../components/EntriesTable';
import { getGoneReason } from '../components/gone-resource';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import {
  type AuthorizationRule,
  clientVpnApi,
  type ClientVpnEndpointSummary,
  type RuleKey,
} from './client-vpn-api';
import { getCidrError } from './client-vpn-form';
import { useAuthorizationRules, useClientVpnChange } from './client-vpn-queries';

const ADD = 'Add authorization rule';
const REMOVE = 'Remove authorization rule';
const ALL_USERS = 'All users';
const DESTINATION_EXAMPLE = '10.0.0.0/16';

type Access = 'all' | 'group';

const ACCESS_ITEMS: Array<{ value: Access; label: string }> = [
  { value: 'all', label: 'Allow access to all users' },
  { value: 'group', label: 'Allow access to users in a specific access group' },
];

const COLUMNS: TableProps.ColumnDefinition<AuthorizationRule>[] = [
  {
    id: 'destinationCidrBlock',
    header: 'Destination CIDR',
    minWidth: COLUMN_WIDTHS.address,
    cell: ({ destinationCidrBlock }) => destinationCidrBlock,
    sortingField: 'destinationCidrBlock',
    isRowHeader: true,
  },
  {
    id: 'accessGroupId',
    header: 'Access group ID',
    minWidth: COLUMN_WIDTHS.address,
    cell: ({ accessGroupId }) => accessGroupId ?? ALL_USERS,
    sortingField: 'accessGroupId',
  },
  {
    id: 'state',
    header: 'State',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ state }) => <VpcStateIndicator state={state} />,
    sortingField: 'state',
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => formatValue(description),
  },
];

const describeRule = ({ destinationCidrBlock, accessGroupId }: RuleKey) =>
  `${destinationCidrBlock} for ${accessGroupId ?? 'all users'}`;

interface DialogProps {
  endpointId: string;
  onDismiss: () => void;
}

function AddRuleDialog({ endpointId, onDismiss }: DialogProps) {
  const [destination, setDestination] = useState('');
  const [access, setAccess] = useState<Access>('all');
  const [groupId, setGroupId] = useState('');
  const [description, setDescription] = useState('');
  const destinationError = getCidrError(destination, DESTINATION_EXAMPLE);
  const groupError =
    access === 'group' && groupId.trim() === '' ? 'Enter the ID of an access group.' : undefined;
  const isValid = !destinationError && !groupError && isDescriptionValid(description);
  const rule = {
    destinationCidrBlock: destination.trim(),
    accessGroupId: access === 'group' ? groupId.trim() : null,
    description: description.trim(),
  };
  return (
    <ActionDialog
      title={ADD}
      confirmLabel={ADD}
      action={useClientVpnChange((input: typeof rule) => clientVpnApi.addRule(endpointId, input))}
      toInput={() => (isValid ? rule : null)}
      successText={`The authorization rule ${describeRule(rule)} was added.`}
      failureHeader="Failed to add the authorization rule"
      onDismiss={onDismiss}
    >
      {(showErrors) => (
        <SpaceBetween size="l">
          <FormField
            label="Destination network to enable access"
            description="The IPv4 CIDR block that the users can reach. Use 0.0.0.0/0 for the internet."
            errorText={showErrors ? destinationError : undefined}
          >
            <Input
              value={destination}
              placeholder={DESTINATION_EXAMPLE}
              onChange={({ detail }) => setDestination(detail.value)}
            />
          </FormField>
          <FormField label="Grant access to">
            <RadioGroup
              value={access}
              items={ACCESS_ITEMS}
              onChange={({ detail }) => setAccess(detail.value as Access)}
            />
          </FormField>
          {access === 'group' && (
            <FormField
              label="Access group ID"
              description="The ID of the group in the identity provider."
              errorText={showErrors ? groupError : undefined}
            >
              <Input value={groupId} onChange={({ detail }) => setGroupId(detail.value)} />
            </FormField>
          )}
          <DescriptionField value={description} showErrors={showErrors} onChange={setDescription} />
        </SpaceBetween>
      )}
    </ActionDialog>
  );
}

function RemoveRuleDialog({ endpointId, rule, onDismiss }: DialogProps & { rule: RuleKey }) {
  return (
    <ActionDialog
      title={REMOVE}
      confirmLabel={REMOVE}
      action={useClientVpnChange((key: RuleKey) => clientVpnApi.removeRule(endpointId, key))}
      toInput={() => rule}
      successText={`The authorization rule ${describeRule(rule)} was removed.`}
      failureHeader="Failed to remove the authorization rule"
      onDismiss={onDismiss}
    >
      <Box>
        Remove the rule {describeRule(rule)}? These users can no longer reach the network through
        the endpoint.
      </Box>
    </ActionDialog>
  );
}

/** The "Authorization rules" tab. */
export function AuthorizationRulesTab({ endpoint }: { endpoint: ClientVpnEndpointSummary }) {
  const { clientVpnEndpointId: endpointId } = endpoint;
  return (
    <EntriesTable
      title="Authorization rules"
      query={useAuthorizationRules(endpointId)}
      columns={COLUMNS}
      getKey={describeRule}
      getTexts={(rule) => [
        rule.destinationCidrBlock,
        rule.accessGroupId ?? ALL_USERS,
        rule.state,
        rule.description,
      ]}
      emptyDescription="Users reach no network until a rule allows it."
      creation={{
        label: ADD,
        disabledReason: getGoneReason(endpoint),
        renderDialog: (close) => <AddRuleDialog endpointId={endpointId} onDismiss={close} />,
      }}
      actions={[
        {
          id: 'remove',
          text: REMOVE,
          renderDialog: (rule, close) => (
            <RemoveRuleDialog endpointId={endpointId} rule={rule} onDismiss={close} />
          ),
        },
      ]}
    />
  );
}
