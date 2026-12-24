import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { ListenerDraft, ListenerErrors } from './listener-draft';
import { isSecureProtocol, LISTENER_PROTOCOLS } from './listener-protocols';
import type { Elbv2LoadBalancerType } from './load-balancer-types';
import { RoutingActionFields } from './RoutingActionFields';
import { SecureListenerFields } from './SecureListenerFields';

const SECURE_PORT = '443';
const PLAIN_PORT = '80';

/** The port follows the protocol while it is still the usual one of the other kind. */
function portFor(draft: ListenerDraft, protocol: string): string {
  if (isSecureProtocol(protocol) && draft.port === PLAIN_PORT) return SECURE_PORT;
  if (!isSecureProtocol(protocol) && draft.port === SECURE_PORT) return PLAIN_PORT;
  return draft.port;
}

/** Protocol, port, default action and TLS settings of an Application or Network listener. */
export function ListenerFields({
  idPrefix,
  type,
  vpcId,
  draft,
  errors,
  onChange,
}: {
  idPrefix: string;
  type: Elbv2LoadBalancerType;
  vpcId: string | null;
  draft: ListenerDraft;
  errors: ListenerErrors;
  onChange: (draft: ListenerDraft) => void;
}) {
  return (
    <SpaceBetween size="l">
      {type !== 'gateway' && (
        <SpaceBetween direction="horizontal" size="m">
          <FormField label="Protocol" controlId={`${idPrefix}-protocol`}>
            <Select
              controlId={`${idPrefix}-protocol`}
              options={LISTENER_PROTOCOLS[type].map((value) => ({ value, label: value }))}
              selectedOption={{ value: draft.protocol, label: draft.protocol }}
              onChange={({ detail }) => {
                const protocol = detail.selectedOption.value ?? draft.protocol;
                onChange({
                  ...draft,
                  protocol,
                  port: portFor(draft, protocol),
                  // The groups of a Network Load Balancer must match the listener's protocol
                  action:
                    type === 'application'
                      ? draft.action
                      : { ...draft.action, targetGroups: [{ arn: null, weight: '1' }] },
                });
              }}
            />
          </FormField>
          <FormField
            label="Port"
            controlId={`${idPrefix}-port`}
            constraintText="1-65535"
            errorText={errors.port}
          >
            <Input
              controlId={`${idPrefix}-port`}
              type="number"
              inputMode="numeric"
              value={draft.port}
              onChange={({ detail }) => onChange({ ...draft, port: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      )}
      <RoutingActionFields
        idPrefix={idPrefix}
        label="Default action"
        description="The default action is used if no other rules apply. Choose the default action for traffic on this listener."
        type={type}
        vpcId={vpcId}
        listenerProtocol={draft.protocol}
        draft={draft.action}
        errors={errors.action ?? {}}
        onChange={(action) => onChange({ ...draft, action })}
      />
      {isSecureProtocol(draft.protocol) && (
        <SecureListenerFields
          idPrefix={idPrefix}
          draft={draft}
          errors={errors}
          onChange={onChange}
        />
      )}
    </SpaceBetween>
  );
}
