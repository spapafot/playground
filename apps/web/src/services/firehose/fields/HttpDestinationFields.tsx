import Alert from '@cloudscape-design/components/alert';
import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { NOT_ENABLED } from '../firehose-format';
import type { HttpAttribute } from '../firehose-types';
import {
  HTTP_LIMITS,
  type HttpDestinationErrors,
  type HttpDestinationValues,
} from './destination-values';
import { NumberField } from './NumberField';
import { DEFAULT_RETRY_SECONDS, RETRY_RANGE } from './number-range';
import { DEFAULT_BUFFER_INTERVAL, DEFAULT_BUFFER_SIZE } from './s3-delivery-values';

const MAX_PARAMETERS = 50;

interface HttpDestinationFieldsProps {
  values: HttpDestinationValues;
  errors: HttpDestinationErrors;
  /** The endpoint that is stored, for an edit. Firehose doesn't tell its access key. */
  opened?: HttpDestinationValues;
  onChange: (changes: Partial<HttpDestinationValues>) => void;
}

function ParametersEditor({ values, errors, onChange }: HttpDestinationFieldsProps) {
  const { attributes } = values;

  function changeParameter(index: number, changes: Partial<HttpAttribute>): void {
    onChange({
      attributes: attributes.map((attribute, attributeIndex) =>
        attributeIndex === index ? { ...attribute, ...changes } : attribute,
      ),
    });
  }

  return (
    <FormField
      label={
        <>
          Parameters - <i>optional</i>
        </>
      }
      description="Amazon Data Firehose includes these key-value pairs in each HTTP call. They help you to identify and organize your data."
      stretch
    >
      <AttributeEditor
        items={attributes}
        addButtonText="Add parameter"
        removeButtonText="Remove"
        disableAddButton={attributes.length >= MAX_PARAMETERS}
        empty="No parameters."
        definition={[
          {
            label: 'Key',
            control: (attribute, index) => (
              <Input
                value={attribute.name}
                placeholder="Enter key"
                onChange={({ detail }) => changeParameter(index, { name: detail.value })}
              />
            ),
            errorText: (_attribute, index) => errors.attributes?.[index],
          },
          {
            label: 'Value',
            control: (attribute, index) => (
              <Input
                value={attribute.value}
                placeholder="Enter value"
                onChange={({ detail }) => changeParameter(index, { value: detail.value })}
              />
            ),
          },
        ]}
        onAddButtonClick={() => onChange({ attributes: [...attributes, { name: '', value: '' }] })}
        onRemoveButtonClick={({ detail }) =>
          onChange({ attributes: attributes.filter((_item, index) => index !== detail.itemIndex) })
        }
      />
    </FormField>
  );
}

export function HttpDestinationFields({
  values,
  errors,
  opened,
  onChange,
}: HttpDestinationFieldsProps) {
  const losesAccessKey =
    opened !== undefined &&
    !values.accessKey &&
    (values.url.trim() !== opened.url || values.endpointName.trim() !== opened.endpointName);

  return (
    <SpaceBetween size="l">
      <FormField
        label={
          <>
            HTTP endpoint name - <i>optional</i>
          </>
        }
        description="A name for the endpoint, to recognize it by."
        errorText={errors.endpointName}
      >
        <Input
          value={values.endpointName}
          placeholder="Enter a name"
          onChange={({ detail }) => onChange({ endpointName: detail.value })}
        />
      </FormField>
      <FormField
        label="HTTP endpoint URL"
        info={<InfoLink topic="HTTP endpoint" />}
        description="The emulator reaches only its own addresses, for example the function URL of a Lambda function."
        constraintText="The URL has to begin with https://."
        errorText={errors.url}
      >
        <Input
          type="url"
          value={values.url}
          placeholder="Enter an endpoint URL"
          spellcheck={false}
          ariaRequired
          onChange={({ detail }) => onChange({ url: detail.value })}
        />
      </FormField>
      <FormField
        label={
          <>
            Access key - <i>optional</i>
          </>
        }
        description={
          opened
            ? 'Firehose does not show a stored access key, or whether there is one. Leave the field empty to keep it.'
            : 'Amazon Data Firehose sends the key with each call, in the header X-Amz-Firehose-Access-Key.'
        }
      >
        <Input
          type="password"
          value={values.accessKey}
          placeholder="Enter an access key"
          autoComplete={false}
          onChange={({ detail }) => onChange({ accessKey: detail.value })}
        />
      </FormField>
      {losesAccessKey && (
        <Alert type="warning">
          Firehose forgets the access key when the URL or the name of the endpoint changes. If the
          endpoint needs one, enter it again.
        </Alert>
      )}
      <FormField
        label="Content encoding"
        description="Amazon Data Firehose can compress the body of a request before it sends it to the endpoint."
      >
        <RadioGroup
          value={values.contentEncoding}
          items={[
            { value: 'NONE', label: NOT_ENABLED },
            { value: 'GZIP', label: 'GZIP' },
          ]}
          onChange={({ detail }) =>
            onChange({ contentEncoding: detail.value === 'GZIP' ? 'GZIP' : 'NONE' })
          }
        />
      </FormField>
      <NumberField
        label="Retry duration"
        description="How long Amazon Data Firehose tries again when the endpoint doesn't take the data. After that the records go to the backup bucket."
        unit="seconds"
        range={RETRY_RANGE}
        recommended={DEFAULT_RETRY_SECONDS}
        value={values.retrySeconds}
        errorText={errors.retrySeconds}
        onChange={(retrySeconds) => onChange({ retrySeconds })}
      />
      <ParametersEditor values={values} errors={errors} onChange={onChange} />
      <NumberField
        label="Buffer size"
        description="Amazon Data Firehose sends the records once the buffer size or the buffer interval is reached."
        unit="MiB"
        range={HTTP_LIMITS.size}
        recommended={DEFAULT_BUFFER_SIZE}
        value={values.bufferSizeMb}
        errorText={errors.bufferSizeMb}
        onChange={(bufferSizeMb) => onChange({ bufferSizeMb })}
      />
      <NumberField
        label="Buffer interval"
        unit="seconds"
        range={HTTP_LIMITS.interval}
        recommended={DEFAULT_BUFFER_INTERVAL}
        value={values.bufferIntervalSeconds}
        errorText={errors.bufferIntervalSeconds}
        onChange={(bufferIntervalSeconds) => onChange({ bufferIntervalSeconds })}
      />
    </SpaceBetween>
  );
}
