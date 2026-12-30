import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { EMPTY_VALUE } from '../../../config';
import { cachedMethodsOf } from '../behaviors/behavior-form';
import { usePolicyName } from '../behaviors/PolicySelect';
import { orEmpty, VIEWER_PROTOCOL_LABELS } from '../cloudfront-format';
import {
  domainKindOf,
  IP_ADDRESS_LABELS,
  oldestSslProtocol,
  ORIGIN_HTTP_VERSION_LABELS,
  type OriginValues,
  PROTOCOL_LABELS,
} from '../origins/origin-form';
import { webAclName } from '../security/web-acl-form';
import {
  behaviorOf,
  canGrantAccess,
  type CreateValues,
  ORIGIN_TYPES,
  originOf,
} from './create-form';

interface ReviewSectionProps {
  title: string;
  onEdit: () => void;
  notice?: ReactNode;
  items: KeyValuePairsProps.Item[];
}

function ReviewSection({ title, onEdit, notice, items }: ReviewSectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button formAction="none" ariaLabel={`Edit ${title.toLowerCase()}`} onClick={onEdit}>
              Edit
            </Button>
          }
        >
          {title}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {notice}
        <KeyValuePairs columns={3} items={items} />
      </SpaceBetween>
    </Container>
  );
}

/** The settings that the review names only when the user opened them. */
function customizedOriginItems(origin: OriginValues): KeyValuePairsProps.Item[] {
  const { protocolPolicy, hasCompletionTimeout, ipAddressType, httpVersion } = origin;
  const completion = {
    label: 'Response completion timeout',
    value: hasCompletionTimeout ? origin.responseCompletionTimeout : EMPTY_VALUE,
  };
  if (domainKindOf(origin.domainName) === 's3') return [completion];
  return [
    ...(protocolPolicy === 'https-only' ? [] : [{ label: 'HTTP port', value: origin.httpPort }]),
    ...(protocolPolicy === 'http-only'
      ? []
      : [
          { label: 'HTTPS port', value: origin.httpsPort },
          {
            label: 'Minimum Origin SSL protocol',
            value: oldestSslProtocol(origin.sslProtocols),
          },
        ]),
    { label: 'Keep-alive timeout', value: origin.keepAliveTimeout },
    completion,
    { label: 'Origin IP address type', value: IP_ADDRESS_LABELS[ipAddressType] },
    { label: 'Origin HTTP version', value: ORIGIN_HTTP_VERSION_LABELS[httpVersion] },
  ];
}

interface ReviewStepProps {
  values: CreateValues;
  onEdit: (stepIndex: number) => void;
}

export function ReviewStep({ values, onEdit }: ReviewStepProps) {
  const policyName = usePolicyName();
  const { webAcl } = values;
  const origin = originOf(values);
  const behavior = behaviorOf(values);
  const isBucket = domainKindOf(origin.domainName) === 's3';
  const hasGrant = canGrantAccess(values);
  const tags = values.tags.map(({ key, value }) => (value ? `${key}: ${value}` : key));

  return (
    <SpaceBetween size="l">
      <ReviewSection
        title="General configuration"
        onEdit={() => onEdit(0)}
        items={[
          { label: 'Distribution name', value: values.name },
          { label: 'Description', value: orEmpty(values.description) },
          { label: 'Tags', value: orEmpty(tags.join(', ')) },
        ]}
      />
      <ReviewSection
        title="Origin"
        onEdit={() => onEdit(1)}
        notice={
          isBucket &&
          values.grantsAccess && (
            <Alert type="info">
              Because you granted CloudFront access to your origin, CloudFront can write and update
              S3 bucket policies that restrict access to your S3 origin to CloudFront.
            </Alert>
          )
        }
        items={[
          {
            label: ORIGIN_TYPES[values.originType].originLabel,
            value: origin.domainName,
          },
          { label: 'Origin path', value: orEmpty(origin.path) },
          ...(hasGrant
            ? [
                {
                  label: 'Grant CloudFront access to origin',
                  value: values.grantsAccess ? 'Yes' : 'No',
                },
              ]
            : []),
          ...(isBucket
            ? []
            : [{ label: 'Protocol', value: PROTOCOL_LABELS[origin.protocolPolicy] }]),
          {
            label: 'Custom headers',
            value: orEmpty(origin.customHeaders.map(({ name }) => name).join(', ')),
          },
          {
            label: 'Enable Origin Shield',
            value: origin.hasShield ? `Yes (${origin.shieldRegion})` : 'No',
          },
          { label: 'Connection attempts', value: origin.connectionAttempts },
          { label: 'Connection timeout', value: origin.connectionTimeout },
          { label: 'Response timeout', value: origin.responseTimeout },
          ...(values.customizesOrigin ? customizedOriginItems(origin) : []),
        ]}
      />
      <ReviewSection
        title="Cache settings"
        onEdit={() => onEdit(1)}
        items={[
          {
            label: 'Viewer protocol policy',
            value: VIEWER_PROTOCOL_LABELS[behavior.viewerProtocolPolicy],
          },
          { label: 'Allowed HTTP methods', value: behavior.allowedMethods.join(', ') },
          { label: 'Cache HTTP methods', value: cachedMethodsOf(behavior).join(', ') },
          {
            label: 'Cache policy',
            value: orEmpty(policyName('cachePolicies', behavior.cachePolicyId)),
          },
          {
            label: 'Origin request policy',
            value: orEmpty(policyName('originRequestPolicies', behavior.originRequestPolicyId)),
          },
          {
            label: 'Response headers policy',
            value: orEmpty(policyName('responseHeadersPolicies', behavior.responseHeadersPolicyId)),
          },
        ]}
      />
      <ReviewSection
        title="Security"
        onEdit={() => onEdit(2)}
        items={[
          { label: 'Security protections', value: webAcl.isEnabled ? 'Enabled' : 'None' },
          {
            label: 'Use monitor mode',
            value: webAcl.isEnabled && !webAcl.usesExisting && webAcl.isMonitoring ? 'Yes' : 'No',
          },
          {
            label: 'Use existing WAF configuration',
            value:
              webAcl.isEnabled && webAcl.usesExisting && webAcl.arn ? webAclName(webAcl.arn) : 'No',
          },
        ]}
      />
    </SpaceBetween>
  );
}
