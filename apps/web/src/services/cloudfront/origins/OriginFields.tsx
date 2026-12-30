import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { originHeaderProblem } from '../header-values';
import {
  domainKindOf,
  IP_ADDRESS_LABELS,
  oldestSslProtocol,
  ORIGIN_HTTP_VERSION_LABELS,
  type OriginErrors,
  type OriginValues,
  PROTOCOL_LABELS,
  SSL_PROTOCOLS,
} from './origin-form';

const NO = 'no';
const YES = 'yes';

const PROTOCOL_ITEMS = Object.entries(PROTOCOL_LABELS).map(([value, label]) => ({ value, label }));

const IP_ADDRESS_ITEMS = [
  {
    value: 'ipv4',
    label: IP_ADDRESS_LABELS.ipv4,
    description: 'Choose if your origin only supports IPv4 addresses.',
  },
  {
    value: 'ipv6',
    label: IP_ADDRESS_LABELS.ipv6,
    description: 'Choose if your origin only supports IPv6 addresses.',
  },
  {
    value: 'dualstack',
    label: IP_ADDRESS_LABELS.dualstack,
    description:
      'Choose if your origin supports both protocols. This helps to optimize reliability.',
  },
];

const HTTP_VERSION_ITEMS = [
  { value: 'http1.1', label: ORIGIN_HTTP_VERSION_LABELS['http1.1'] },
  {
    value: 'http2',
    label: ORIGIN_HTTP_VERSION_LABELS.http2,
    description:
      "CloudFront offers HTTP/2 to your origin and uses HTTP/1.1 if the origin doesn't support HTTP/2.",
  },
];

/** The Regions that have Origin Shield. */
const SHIELD_REGIONS = [
  'us-east-1',
  'us-east-2',
  'us-west-2',
  'ap-south-1',
  'ap-northeast-1',
  'ap-northeast-2',
  'ap-southeast-1',
  'ap-southeast-2',
  'eu-central-1',
  'eu-west-1',
  'eu-west-2',
  'sa-east-1',
  'me-central-1',
];

export interface OriginFieldsProps {
  values: OriginValues;
  /** The stored values. Nothing for a new origin. */
  opened?: OriginValues;
  errors: OriginErrors;
  onChange: (changes: Partial<OriginValues>) => void;
}

/** Only for an origin that is no bucket. */
export function OriginProtocolFields({ values, errors, onChange }: OriginFieldsProps) {
  const { protocolPolicy } = values;
  return (
    <SpaceBetween size="l">
      <FormField label="Protocol" info={<InfoLink topic="Protocol" />}>
        <RadioGroup
          value={protocolPolicy}
          items={PROTOCOL_ITEMS}
          onChange={({ detail }) => onChange({ protocolPolicy: detail.value })}
        />
      </FormField>
      {(protocolPolicy !== 'https-only' || errors.httpPort) && (
        <FormField
          label="HTTP port"
          description="Enter your origin's HTTP port. The default is port 80."
          errorText={errors.httpPort}
        >
          <Input
            value={values.httpPort}
            inputMode="numeric"
            onChange={({ detail }) => onChange({ httpPort: detail.value })}
          />
        </FormField>
      )}
      {(protocolPolicy !== 'http-only' || errors.httpsPort) && (
        <FormField
          label="HTTPS port"
          description="Enter your origin's HTTPS port. The default is port 443."
          errorText={errors.httpsPort}
        >
          <Input
            value={values.httpsPort}
            inputMode="numeric"
            onChange={({ detail }) => onChange({ httpsPort: detail.value })}
          />
        </FormField>
      )}
      {protocolPolicy !== 'http-only' && (
        <FormField
          label="Minimum Origin SSL protocol"
          description="The minimum SSL protocol that CloudFront uses with the origin."
        >
          <RadioGroup
            value={oldestSslProtocol(values.sslProtocols)}
            items={SSL_PROTOCOLS.map((value) => ({ value, label: value }))}
            onChange={({ detail }) =>
              onChange({
                sslProtocols: SSL_PROTOCOLS.slice(0, SSL_PROTOCOLS.indexOf(detail.value) + 1),
              })
            }
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

export function OriginPathField({
  values,
  errors,
  onChange,
  description,
  placeholder,
}: OriginFieldsProps & { description: string; placeholder: string }) {
  return (
    <FormField
      label={
        <span>
          Origin path - <i>optional</i>
        </span>
      }
      description={description}
      constraintText={
        domainKindOf(values.domainName) === 'api' &&
        'A REST API needs its stage here, such as /prod.'
      }
      errorText={errors.path}
    >
      <Input
        value={values.path}
        placeholder={placeholder}
        onChange={({ detail }) => onChange({ path: detail.value })}
      />
    </FormField>
  );
}

export function OriginHeaderFields({ values, opened, errors, onChange }: OriginFieldsProps) {
  const { customHeaders } = values;
  const storedValues = opened?.customHeaders.map(({ value }) => value) ?? [];
  const update = (index: number, change: { name: string } | { value: string }) =>
    onChange({
      customHeaders: customHeaders.map((header, position) =>
        position === index ? { ...header, ...change } : header,
      ),
    });
  return (
    <FormField
      label={
        <span>
          Add custom header - <i>optional</i>
        </span>
      }
      description="CloudFront includes this header in all requests that it sends to your origin."
      stretch
    >
      <AttributeEditor
        items={customHeaders}
        addButtonText="Add header"
        removeButtonText="Remove"
        empty={null}
        onAddButtonClick={() =>
          onChange({ customHeaders: [...customHeaders, { name: '', value: '' }] })
        }
        onRemoveButtonClick={({ detail }) =>
          onChange({
            customHeaders: customHeaders.filter((_header, index) => index !== detail.itemIndex),
          })
        }
        definition={[
          {
            label: 'Header name',
            control: ({ name }, index) => (
              <Input
                value={name}
                ariaLabel={`Header name ${index + 1}`}
                onChange={({ detail }) => update(index, { name: detail.value })}
              />
            ),
            errorText: (_header, index) => errors.customHeaders?.[index]?.name,
          },
          {
            label: 'Value',
            control: ({ value }, index) => (
              <Input
                value={value}
                ariaLabel={`Header value ${index + 1}`}
                onChange={({ detail }) => update(index, { value: detail.value })}
              />
            ),
            errorText: (_header, index) => errors.customHeaders?.[index]?.value,
            warningText: ({ name, value }) =>
              storedValues.includes(value) ? originHeaderProblem(name, value) : undefined,
          },
        ]}
      />
    </FormField>
  );
}

export function OriginShieldFields({ values, onChange }: OriginFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Enable Origin Shield"
        info={<InfoLink topic="Origin Shield" />}
        description="Origin shield is an additional caching layer that can help reduce the load on your origin and help protect its availability."
      >
        <RadioGroup
          value={values.hasShield ? YES : NO}
          items={[
            { value: NO, label: 'No' },
            { value: YES, label: 'Yes' },
          ]}
          onChange={({ detail }) => onChange({ hasShield: detail.value === YES })}
        />
      </FormField>
      {values.hasShield && (
        <FormField
          label="Origin Shield region"
          description="Choose the AWS Region that has the lowest latency to your origin."
        >
          <Select
            selectedOption={{ value: values.shieldRegion }}
            options={SHIELD_REGIONS.map((value) => ({ value }))}
            onChange={({ detail }) =>
              onChange({ shieldRegion: detail.selectedOption.value ?? values.shieldRegion })
            }
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

type NumberFieldName =
  'connectionAttempts' | 'connectionTimeout' | 'responseTimeout' | 'keepAliveTimeout';

const NUMBER_FIELDS: readonly {
  field: NumberFieldName;
  label: string;
  info: ReactNode;
  description: string;
  isCustomOnly?: boolean;
}[] = [
  {
    field: 'connectionAttempts',
    label: 'Connection attempts',
    info: <InfoLink topic="Connection attempts and timeout" />,
    description:
      'The number of times that CloudFront attempts to connect to the origin, from 1 to 3. The default is 3.',
  },
  {
    field: 'connectionTimeout',
    label: 'Connection timeout',
    info: <InfoLink topic="Connection attempts and timeout" />,
    description:
      'The number of seconds that CloudFront waits when trying to establish a connection to the origin, from 1 to 10. The default is 10.',
  },
  {
    field: 'responseTimeout',
    label: 'Response timeout',
    info: <InfoLink topic="Response timeout" />,
    description:
      'The number of seconds that CloudFront waits for a response from the origin, from 1 to 120. The default is 30.',
  },
  {
    field: 'keepAliveTimeout',
    label: 'Keep-alive timeout',
    info: <InfoLink topic="Keep-alive timeout" />,
    description:
      'The number of seconds that CloudFront maintains an idle connection with the origin, from 1 to 120. The default is 5.',
    isCustomOnly: true,
  },
];

export function OriginTimeoutFields({
  values,
  errors,
  onChange,
  isCustom,
}: OriginFieldsProps & { isCustom: boolean }) {
  return (
    <SpaceBetween size="l">
      {NUMBER_FIELDS.filter(({ isCustomOnly }) => isCustom || !isCustomOnly).map(
        ({ field, label, info, description }) => (
          <FormField
            key={field}
            label={label}
            info={info}
            description={description}
            errorText={errors[field]}
          >
            <Input
              value={values[field]}
              inputMode="numeric"
              onChange={({ detail }) => onChange({ [field]: detail.value })}
            />
          </FormField>
        ),
      )}
      <FormField
        label="Response completion timeout"
        info={<InfoLink topic="Response completion timeout" />}
        description="A timeout that measures the total duration from when CloudFront begins fetching content from your origin until the last byte is received. This timeout encompasses the entire origin operation, including connection time, request transfer, and response transfer."
        errorText={errors.responseCompletionTimeout}
      >
        <SpaceBetween size="xs">
          <Checkbox
            checked={values.hasCompletionTimeout}
            onChange={({ detail }) => onChange({ hasCompletionTimeout: detail.checked })}
          >
            Enable
          </Checkbox>
          {values.hasCompletionTimeout && (
            <Input
              value={values.responseCompletionTimeout}
              inputMode="numeric"
              ariaLabel="Response completion timeout in seconds"
              onChange={({ detail }) => onChange({ responseCompletionTimeout: detail.value })}
            />
          )}
        </SpaceBetween>
      </FormField>
      {isCustom && (
        <SpaceBetween size="l">
          <FormField
            label="Origin IP address type"
            info={<InfoLink topic="Origin IP address type and HTTP version" />}
            description="This setting determines which IP protocol(s) CloudFront uses when connecting to your origin."
          >
            <RadioGroup
              value={values.ipAddressType}
              items={IP_ADDRESS_ITEMS}
              onChange={({ detail }) => onChange({ ipAddressType: detail.value })}
            />
          </FormField>
          <FormField
            label="Origin HTTP version"
            description="The HTTP version CloudFront uses for connections to your origin."
          >
            <RadioGroup
              value={values.httpVersion}
              items={HTTP_VERSION_ITEMS}
              onChange={({ detail }) => onChange({ httpVersion: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}
