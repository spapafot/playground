import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';

import { InfoLink } from '../../../components/InfoLink';
import type { PolicyHeader } from '../cloudfront-types';
import { CorsFields } from './CorsFields';
import type { PolicyFieldsProps } from './PolicyDetailsFields';
import {
  customHeaderErrorName,
  customHeaderValueName,
  MAX_CUSTOM_HEADERS,
  type ResponseHeadersPolicyValues,
  storedHeaderWarnings,
} from './response-headers-policy-form';
import { SecurityHeadersFields } from './SecurityHeadersFields';

type FieldsProps = PolicyFieldsProps<ResponseHeadersPolicyValues>;

const NEW_HEADER: PolicyHeader = { name: '', value: '', overridesOrigin: true };

function CustomHeadersFields({ values, opened, errors, onChange }: FieldsProps) {
  const { customHeaders } = values;
  const warnings = storedHeaderWarnings(values, opened);
  const update = (index: number, change: Partial<PolicyHeader>) =>
    onChange({
      customHeaders: customHeaders.map((header, position) =>
        position === index ? { ...header, ...change } : header,
      ),
    });
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Custom headers" />}
          description="CloudFront adds these headers to every response that it sends to viewers."
        >
          Custom headers - <i>optional</i>
        </Header>
      }
    >
      <AttributeEditor
        items={customHeaders}
        addButtonText="Add header"
        removeButtonText="Remove"
        empty="No custom headers"
        disableAddButton={customHeaders.length >= MAX_CUSTOM_HEADERS}
        additionalInfo={`A policy can have up to ${MAX_CUSTOM_HEADERS} custom headers.`}
        onAddButtonClick={() => onChange({ customHeaders: [...customHeaders, NEW_HEADER] })}
        onRemoveButtonClick={({ detail }) =>
          onChange({
            customHeaders: customHeaders.filter((_header, index) => index !== detail.itemIndex),
          })
        }
        definition={[
          {
            label: 'Name',
            control: ({ name }, index) => (
              <Input
                value={name}
                ariaLabel={`Header name ${index + 1}`}
                onChange={({ detail }) => update(index, { name: detail.value })}
              />
            ),
            errorText: (_header, index) => errors[customHeaderErrorName(index)],
          },
          {
            label: (
              <span>
                Value - <i>optional</i>
              </span>
            ),
            control: ({ value }, index) => (
              <Input
                value={value}
                ariaLabel={`Header value ${index + 1}`}
                onChange={({ detail }) => update(index, { value: detail.value })}
              />
            ),
            errorText: (_header, index) => errors[customHeaderValueName(index)],
            warningText: (_header, index) => warnings[customHeaderValueName(index)],
          },
          {
            label: 'Origin override',
            control: ({ overridesOrigin }, index) => (
              <Checkbox
                checked={overridesOrigin}
                ariaLabel={`Origin override for header ${index + 1}`}
                onChange={({ detail }) => update(index, { overridesOrigin: detail.checked })}
              />
            ),
          },
        ]}
      />
    </Container>
  );
}

export function ResponseHeadersPolicyFields(props: FieldsProps) {
  const { values, errors, onChange } = props;
  const { cors, serverTiming } = values;
  return (
    <SpaceBetween size="l">
      <CorsFields
        cors={cors}
        errors={errors}
        onChange={(changes) => onChange({ cors: { ...cors, ...changes } })}
      />
      <SecurityHeadersFields {...props} />
      <CustomHeadersFields {...props} />
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Remove headers" />}
            description="CloudFront removes these headers from what the origin sends."
          >
            Remove headers - <i>optional</i>
          </Header>
        }
      >
        <FormField
          label="Headers to remove"
          description="Enter one in each line."
          errorText={errors.removedHeaders}
        >
          <Textarea
            value={values.removedHeaders}
            rows={3}
            placeholder="X-Powered-By"
            onChange={({ detail }) => onChange({ removedHeaders: detail.value })}
          />
        </FormField>
      </Container>
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Server-Timing header" />}>
            Server-Timing header - <i>optional</i>
          </Header>
        }
      >
        <SpaceBetween size="l">
          <Toggle
            checked={serverTiming.isOn}
            ariaLabel="Enable the Server-Timing header"
            onChange={({ detail }) =>
              onChange({ serverTiming: { ...serverTiming, isOn: detail.checked } })
            }
          >
            Enable
          </Toggle>
          {serverTiming.isOn && (
            <FormField
              label="Sampling rate"
              description="The percentage of the responses that get the header, from 0 to 100."
              errorText={errors.samplingRate}
            >
              <Input
                value={serverTiming.samplingRate}
                inputMode="decimal"
                onChange={({ detail }) =>
                  onChange({ serverTiming: { ...serverTiming, samplingRate: detail.value } })
                }
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
