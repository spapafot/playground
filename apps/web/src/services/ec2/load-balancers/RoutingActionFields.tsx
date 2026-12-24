import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../components/InfoLink';
import { ec2Paths } from '../ec2-paths';
import {
  MAX_MESSAGE_BODY_LENGTH,
  MAX_TARGET_GROUPS,
  MAX_WEIGHT,
  type ActionDraft,
  type ActionErrors,
  type FixedResponseDraft,
  type RedirectDraft,
  type RoutingActionType,
  type TargetGroupDraft,
} from './listener-draft';
import { targetGroupProtocolsFor } from './listener-protocols';
import { weightPercent } from './load-balancer-format';
import type { Elbv2LoadBalancerType } from './load-balancer-types';
import { TargetGroupField } from './TargetGroupField';

const FORWARD_DESCRIPTION = (
  <>
    Choose a target group and specify routing weight or{' '}
    <Link href={ec2Paths.createTargetGroup} external variant="primary" fontSize="inherit">
      create target group
    </Link>
    .
  </>
);

const REDIRECT_PROTOCOLS = [
  { value: 'HTTPS', label: 'HTTPS' },
  { value: 'HTTP', label: 'HTTP' },
  { value: '#{protocol}', label: '#{protocol}' },
];
const REDIRECT_STATUS_CODES = [
  { value: 'HTTP_301', label: '301 - Permanently moved' },
  { value: 'HTTP_302', label: '302 - Found' },
];
const CONTENT_TYPES = [
  'text/plain',
  'text/css',
  'text/html',
  'application/javascript',
  'application/json',
].map((value) => ({ value, label: value }));
const MESSAGE_BODY_ROWS = 4;

interface FieldsProps<Draft, Errors> {
  idPrefix: string;
  draft: Draft;
  errors: Errors;
  onChange: (draft: Draft) => void;
}

function ForwardFields({
  idPrefix,
  type,
  vpcId,
  listenerProtocol,
  draft,
  errors,
  onChange,
}: FieldsProps<ActionDraft, ActionErrors> & {
  type: Elbv2LoadBalancerType;
  vpcId: string | null;
  listenerProtocol: string;
}) {
  const { targetGroups } = draft;
  const isApplication = type === 'application';
  const weights = targetGroups.map((group) => Number(group.weight) || 0);
  const isWeighted = targetGroups.length > 1;
  const remaining = MAX_TARGET_GROUPS - targetGroups.length;

  function changeGroup(index: number, next: Partial<TargetGroupDraft>): void {
    onChange({
      ...draft,
      targetGroups: targetGroups.map((group, other) =>
        other === index ? { ...group, ...next } : group,
      ),
    });
  }

  return (
    <SpaceBetween size="m">
      {targetGroups.map((group, index) => (
        <SpaceBetween key={index} size="s">
          <TargetGroupField
            controlId={`${idPrefix}-target-group-${index}`}
            label={index === 0 ? 'Forward to target group' : `Target group ${index + 1}`}
            description={index === 0 ? FORWARD_DESCRIPTION : ''}
            vpcId={vpcId}
            protocols={targetGroupProtocolsFor(type, listenerProtocol)}
            includeLambda={isApplication}
            selectedArn={group.arn}
            onChange={(arn) => changeGroup(index, { arn })}
            errorText={errors.targetGroups?.[index]?.arn}
          />
          {isWeighted && (
            <SpaceBetween direction="horizontal" size="s" alignItems="center">
              <FormField
                label={index === 0 ? 'Weight' : `Weight ${index + 1}`}
                controlId={`${idPrefix}-weight-${index}`}
                constraintText={`0-${MAX_WEIGHT}. ${weightPercent(weights, index)} of the traffic.`}
                errorText={errors.targetGroups?.[index]?.weight}
              >
                <Input
                  controlId={`${idPrefix}-weight-${index}`}
                  type="number"
                  inputMode="numeric"
                  value={group.weight}
                  onChange={({ detail }) => changeGroup(index, { weight: detail.value })}
                />
              </FormField>
              <Button
                formAction="none"
                ariaLabel={`Remove target group ${index + 1}`}
                onClick={() =>
                  onChange({
                    ...draft,
                    targetGroups: targetGroups.filter((_group, other) => other !== index),
                  })
                }
              >
                Remove
              </Button>
            </SpaceBetween>
          )}
        </SpaceBetween>
      ))}
      {isApplication && (
        <SpaceBetween size="xxs">
          <Button
            formAction="none"
            disabled={remaining === 0}
            onClick={() =>
              onChange({ ...draft, targetGroups: [...targetGroups, { arn: null, weight: '1' }] })
            }
          >
            Add target group
          </Button>
          <Box variant="small" color="text-body-secondary">
            You can add up to {remaining} more target groups.
          </Box>
        </SpaceBetween>
      )}
      {isApplication && (
        <FormField
          label="Target group stickiness"
          description="Binds a client to one target group with a cookie. To bind it to one target, turn on the Stickiness attribute of the target group."
        >
          <Checkbox
            checked={draft.isSticky}
            onChange={({ detail }) => onChange({ ...draft, isSticky: detail.checked })}
          >
            Turn on target group stickiness
          </Checkbox>
        </FormField>
      )}
      {isApplication && draft.isSticky && (
        <FormField
          label="Stickiness duration (seconds)"
          controlId={`${idPrefix}-stickiness`}
          constraintText="1-604800 (7 days)"
          errorText={errors.stickinessSeconds}
        >
          <Input
            controlId={`${idPrefix}-stickiness`}
            type="number"
            inputMode="numeric"
            value={draft.stickinessSeconds}
            onChange={({ detail }) => onChange({ ...draft, stickinessSeconds: detail.value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

function RedirectFields({
  idPrefix,
  draft,
  errors,
  onChange,
}: FieldsProps<RedirectDraft, NonNullable<ActionErrors['redirect']>>) {
  const textField = (
    field: 'host' | 'port' | 'path' | 'query',
    label: string,
    constraintText: string,
  ) => (
    <FormField
      label={label}
      controlId={`${idPrefix}-redirect-${field}`}
      constraintText={constraintText}
      errorText={errors[field]}
    >
      <Input
        controlId={`${idPrefix}-redirect-${field}`}
        value={draft[field]}
        onChange={({ detail }) => onChange({ ...draft, [field]: detail.value })}
      />
    </FormField>
  );
  return (
    <SpaceBetween size="m">
      <FormField
        label="Redirect protocol"
        controlId={`${idPrefix}-redirect-protocol`}
        constraintText="#{protocol} keeps the protocol of the request."
        errorText={errors.protocol}
      >
        <Select
          controlId={`${idPrefix}-redirect-protocol`}
          options={REDIRECT_PROTOCOLS}
          selectedOption={
            REDIRECT_PROTOCOLS.find((option) => option.value === draft.protocol) ?? null
          }
          onChange={({ detail }) =>
            onChange({ ...draft, protocol: detail.selectedOption.value ?? draft.protocol })
          }
        />
      </FormField>
      {textField('port', 'Redirect port', '1-65535, or #{port} to keep the original port.')}
      {textField('host', 'Host', 'Enter #{host} to keep the original host.')}
      {textField('path', 'Path', 'Begins with /. Enter /#{path} to keep the original path.')}
      {textField(
        'query',
        'Query',
        'Without the leading "?". Enter #{query} to keep the original query.',
      )}
      <FormField label="Status code" controlId={`${idPrefix}-redirect-status`}>
        <Select
          controlId={`${idPrefix}-redirect-status`}
          options={REDIRECT_STATUS_CODES}
          selectedOption={
            REDIRECT_STATUS_CODES.find((option) => option.value === draft.statusCode) ?? null
          }
          onChange={({ detail }) =>
            onChange({
              ...draft,
              statusCode: detail.selectedOption.value as RedirectDraft['statusCode'],
            })
          }
        />
      </FormField>
    </SpaceBetween>
  );
}

function FixedResponseFields({
  idPrefix,
  draft,
  errors,
  onChange,
}: FieldsProps<FixedResponseDraft, NonNullable<ActionErrors['fixedResponse']>>) {
  return (
    <SpaceBetween size="m">
      <FormField
        label="Response code"
        controlId={`${idPrefix}-response-code`}
        constraintText="2XX, 4XX, 5XX"
        errorText={errors.statusCode}
      >
        <Input
          controlId={`${idPrefix}-response-code`}
          inputMode="numeric"
          value={draft.statusCode}
          onChange={({ detail }) => onChange({ ...draft, statusCode: detail.value })}
        />
      </FormField>
      <FormField label="Content type" controlId={`${idPrefix}-content-type`}>
        <Select
          controlId={`${idPrefix}-content-type`}
          options={CONTENT_TYPES}
          selectedOption={
            CONTENT_TYPES.find((option) => option.value === draft.contentType) ?? null
          }
          onChange={({ detail }) =>
            onChange({ ...draft, contentType: detail.selectedOption.value ?? '' })
          }
        />
      </FormField>
      <FormField
        label={
          <>
            Response body - <i>optional</i>
          </>
        }
        controlId={`${idPrefix}-response-body`}
        constraintText={`Up to ${MAX_MESSAGE_BODY_LENGTH} characters.`}
        errorText={errors.messageBody}
        stretch
      >
        <Textarea
          controlId={`${idPrefix}-response-body`}
          rows={MESSAGE_BODY_ROWS}
          value={draft.messageBody}
          onChange={({ detail }) => onChange({ ...draft, messageBody: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

/** The routing action of a listener or a rule. Network Load Balancers only forward. */
export function RoutingActionFields({
  label,
  description,
  ...props
}: FieldsProps<ActionDraft, ActionErrors> & {
  label: string;
  description: string;
  type: Elbv2LoadBalancerType;
  vpcId: string | null;
  listenerProtocol: string;
}) {
  const { idPrefix, type, draft, errors, onChange } = props;
  if (type !== 'application') return <ForwardFields {...props} />;
  return (
    <SpaceBetween size="l">
      <FormField label={label} info={<InfoLink topic={label} />} description={description} stretch>
        <Tiles
          ariaLabel="Routing action"
          columns={3}
          value={draft.type}
          items={[
            { value: 'forward', label: 'Forward to target groups' },
            { value: 'redirect', label: 'Redirect to URL' },
            { value: 'fixed-response', label: 'Return fixed response' },
          ]}
          onChange={({ detail }) => onChange({ ...draft, type: detail.value as RoutingActionType })}
        />
      </FormField>
      {draft.type === 'forward' && <ForwardFields {...props} />}
      {draft.type === 'redirect' && (
        <RedirectFields
          idPrefix={idPrefix}
          draft={draft.redirect}
          errors={errors.redirect ?? {}}
          onChange={(redirect) => onChange({ ...draft, redirect })}
        />
      )}
      {draft.type === 'fixed-response' && (
        <FixedResponseFields
          idPrefix={idPrefix}
          draft={draft.fixedResponse}
          errors={errors.fixedResponse ?? {}}
          onChange={(fixedResponse) => onChange({ ...draft, fixedResponse })}
        />
      )}
    </SpaceBetween>
  );
}
