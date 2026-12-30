import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import { DISTRIBUTION_CHANGE_KEYS } from '../cloudfront-queries';
import type { LogDelivery, LogDeliveryInput, LogOutputFormat } from '../cloudfront-types';
import { LoadedDistribution, PartNotFound } from '../distribution/LoadedDistribution';
import { FormPage } from '../forms/FormPage';
import { LoadedResource } from '../forms/LoadedResource';
import { useSettingsForm } from '../forms/use-settings-form';
import { BucketField } from './BucketField';
import {
  DEFAULT_SUFFIX_PATH,
  describeLogDelivery,
  fromLogValues,
  hasDelimiter,
  isSameDestination,
  type LogDeliveryErrors,
  MAX_SUFFIX_PATH_LENGTH,
  reapplyLogDelivery,
  suffixPathWarning,
  toDeliverySettings,
  toLogInput,
  toLogValues,
  validateLogDelivery,
} from './log-delivery-form';
import {
  delimiterLabelOf,
  DELIMITERS,
  FORMAT_LABELS,
  formatLabelOf,
  LOG_FIELDS,
  withPrefix,
} from './log-format';
import {
  createLogDelivery,
  logDeliveriesKey,
  updateLogDelivery,
  useLogDeliveries,
} from './logging-queries';

const FIELD_TOKEN_LIMIT = 6;
const NO_DELIVERIES: LogDelivery[] = [];
const FORMATS = Object.keys(FORMAT_LABELS) as LogOutputFormat[];

const toOption = (value: string) => ({ value, label: value });
const toDelimiterOption = (value: string) => ({ value, label: delimiterLabelOf(value) });

interface FieldsProps {
  values: LogDeliveryInput;
  errors: LogDeliveryErrors;
  isNew: boolean;
  onChange: (changes: Partial<LogDeliveryInput>) => void;
}

function DestinationFields({ values, errors, onChange }: Omit<FieldsProps, 'isNew'>) {
  return (
    <SpaceBetween size="l">
      <BucketField
        label="Destination"
        description="The S3 bucket that gets the log files."
        bucketName={values.bucketName}
        error={errors.bucketName}
        onChange={(bucketName) => onChange({ bucketName })}
      />
      <FormField
        label={
          <span>
            Prefix - <i>optional</i>
          </span>
        }
        description="A folder in the bucket, for example MyLogPrefix."
      >
        <Input
          value={values.prefix}
          onChange={({ detail }) => onChange({ prefix: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

/** For a new destination that the distribution has already. */
function DuplicateAlert({ id, values }: { id: string; values: LogDeliveryInput }) {
  const { data: deliveries = [] } = useLogDeliveries(id);
  if (!deliveries.some((delivery) => isSameDestination(delivery, values))) return null;
  return (
    <Alert type="warning">
      The distribution has a log destination with this bucket, prefix and output format already. If
      you add it again, every request is logged twice there.
    </Alert>
  );
}

function RecordFields({ values, errors, isNew, onChange }: FieldsProps) {
  const { fields, outputFormat, fieldDelimiter, suffixPath, isHiveCompatible } = values;
  return (
    <SpaceBetween size="l">
      <FormField
        label="Field selection"
        description="The fields of every record, in this order."
        errorText={errors.fields}
        stretch
      >
        <Multiselect
          selectedOptions={fields.map(toOption)}
          options={LOG_FIELDS.map(toOption)}
          placeholder="Choose fields"
          filteringType="auto"
          tokenLimit={FIELD_TOKEN_LIMIT}
          deselectAriaLabel={({ label }) => `Remove ${label}`}
          noMatch="No matches"
          onChange={({ detail }) =>
            onChange({ fields: detail.selectedOptions.map(({ value = '' }) => value) })
          }
        />
      </FormField>
      <FormField
        label="Partitioning"
        info={<InfoLink topic="Partitioning of access logs" />}
        description="The folders for the log files, with variables such as {yyyy}."
        constraintText={`Up to ${MAX_SUFFIX_PATH_LENGTH} characters. Leave it empty for ${DEFAULT_SUFFIX_PATH}`}
        warningText={suffixPathWarning(suffixPath)}
        errorText={errors.suffixPath}
        stretch
      >
        <Input
          value={suffixPath}
          onChange={({ detail }) => onChange({ suffixPath: detail.value })}
        />
      </FormField>
      <Checkbox
        checked={isHiveCompatible}
        description="The emulator names only the folders of the account and the service this way, and not those of the date."
        onChange={({ detail }) => onChange({ isHiveCompatible: detail.checked })}
      >
        Hive-compatible file format
      </Checkbox>
      {isNew && (
        <FormField
          label="Output format"
          description="It cannot be changed later."
          constraintText={
            outputFormat !== 'json' &&
            'The emulator writes all formats but JSON alike: compressed text with a line for each request and no heading.'
          }
        >
          <Select
            selectedOption={{ value: outputFormat, label: FORMAT_LABELS[outputFormat] }}
            options={FORMATS.map((format) => ({ value: format, label: FORMAT_LABELS[format] }))}
            onChange={({ detail }) =>
              onChange({ outputFormat: detail.selectedOption.value as LogOutputFormat })
            }
          />
        </FormField>
      )}
      {hasDelimiter(outputFormat) && (
        <FormField label="Field delimiter" description="What stands between two fields.">
          <Select
            selectedOption={toDelimiterOption(fieldDelimiter)}
            options={[...new Set([...DELIMITERS, fieldDelimiter])].map(toDelimiterOption)}
            onChange={({ detail }) =>
              onChange({ fieldDelimiter: detail.selectedOption.value ?? '' })
            }
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

interface LogDeliveryFormProps {
  distributionId: string;
  deliveries: LogDelivery[];
  /** Missing for a new destination. */
  deliveryId?: string;
}

function LogDeliveryForm({ distributionId, deliveries, deliveryId }: LogDeliveryFormProps) {
  const { values, change, errors, isNew, pageProps } = useSettingsForm<
    LogDelivery[],
    LogDeliveryInput,
    LogDeliveryInput,
    LogDeliveryErrors
  >({
    state: deliveries,
    queryKey: logDeliveriesKey(distributionId),
    settingsOf: (state) => toLogInput(state.find(({ id }) => id === deliveryId)),
    toValues: toLogValues,
    // An edit leaves a delimiter alone that the form does not show
    toSettings: deliveryId ? (current) => current : fromLogValues,
    validate: validateLogDelivery,
    save: (settings, loaded) =>
      loaded && deliveryId
        ? updateLogDelivery(distributionId, deliveryId, {
            ...toDeliverySettings(settings),
            loaded: toDeliverySettings(loaded),
          })
        : createLogDelivery(distributionId, settings),
    changedKeys: DISTRIBUTION_CHANGE_KEYS,
    label: 'log destination',
    nameOf: ({ bucketName, prefix }) => withPrefix(bucketName, prefix),
    backPath: cloudFrontPaths.distribution(distributionId, 'logging'),
    reapply: reapplyLogDelivery,
    describe: describeLogDelivery,
  });
  const storedFormat = deliveries.find(({ id }) => id === deliveryId)?.outputFormat;
  const fieldProps = { values, errors, isNew, onChange: change };
  return (
    <FormPage
      title={isNew ? 'Add Amazon S3 destination' : 'Edit Amazon S3 destination'}
      info={<InfoLink topic="Access log destinations" />}
      submitLabel={isNew ? 'Add destination' : 'Save changes'}
      {...pageProps}
    >
      <Container header={<Header variant="h2">Destination</Header>}>
        {isNew ? (
          <DestinationFields {...fieldProps} />
        ) : (
          <KeyValuePairs
            columns={2}
            items={[
              { label: 'Destination', value: withPrefix(values.bucketName, values.prefix) },
              { label: 'Output format', value: orEmpty(formatLabelOf(storedFormat ?? '')) },
            ]}
          />
        )}
      </Container>
      <Container header={<Header variant="h2">Additional settings</Header>}>
        <RecordFields {...fieldProps} />
      </Container>
      {isNew && <DuplicateAlert id={distributionId} values={values} />}
    </FormPage>
  );
}

/** Built without a capture. */
export function CreateLogDeliveryPage() {
  return (
    <LoadedDistribution isForm>
      {({ id }) => <LogDeliveryForm distributionId={id} deliveries={NO_DELIVERIES} />}
    </LoadedDistribution>
  );
}

/** Built without a capture. */
export function EditLogDeliveryPage() {
  const { distributionId = '', deliveryId = '' } = useParams();
  const backHref = cloudFrontPaths.distribution(distributionId, 'logging');
  return (
    <LoadedResource
      query={useLogDeliveries(distributionId)}
      label="log destination"
      id={deliveryId}
      backHref={backHref}
      backText="View the distribution"
      isForm
    >
      {(deliveries) =>
        deliveries.some(({ id, kind }) => id === deliveryId && kind === 'S3') ? (
          <LogDeliveryForm
            distributionId={distributionId}
            deliveries={deliveries}
            deliveryId={deliveryId}
          />
        ) : (
          <PartNotFound part="Log destination" name={deliveryId} backHref={backHref} />
        )
      }
    </LoadedResource>
  );
}
