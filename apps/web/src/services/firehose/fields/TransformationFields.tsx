import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { lambdaPaths } from '../../lambda/lambda-paths';
import { useMissingFunction } from './missing-function';
import { NumberField } from './NumberField';
import {
  LAMBDA_BUFFER_RANGE,
  LAMBDA_INTERVAL_RANGE,
  type TransformationErrors,
  type TransformationValues,
} from './transformation-values';

const BUFFER_SIZE_STEP = 0.1;
// The console describes the transformation in another way for a stream that exists
const NEW_STREAM_DESCRIPTION =
  'Amazon Data Firehose can invoke an AWS Lambda function to transform, filter, decompress, convert and process your source data records. The specified AWS Lambda function can also be used to provide data partitioning keys for the incoming source data before its delivery to the specified destination.';
const STORED_STREAM_DESCRIPTION =
  'To return records from AWS Lambda to Amazon Data Firehose after transformation, the Lambda function you invoke must be compliant with the required record transformation output model.';

interface TransformationFieldsProps {
  values: TransformationValues;
  errors: TransformationErrors;
  /** Not for an HTTP endpoint: the emulator sends it the records as they came. */
  canDecompress: boolean;
  isNew: boolean;
  /** Why the function can't be turned off. */
  functionStaysReason?: string;
  onChange: (changes: Partial<TransformationValues>) => void;
}

function LambdaFields({
  values,
  errors,
  onChange,
}: Pick<TransformationFieldsProps, 'values' | 'errors' | 'onChange'>) {
  const missingFunction = useMissingFunction(values.functionArn);
  return (
    <SpaceBetween size="l">
      <SpaceBetween size="xs">
        <LambdaFunctionField
          label="AWS Lambda function"
          description="Format: arn:aws:lambda:[Region]:[AccountId]:function:[FunctionName]. For a version or an alias, add it at the end, for example :live."
          placeholder="Choose a Lambda function or enter an ARN"
          value={values.functionArn}
          errorText={errors.functionArn}
          onChange={(functionArn) => onChange({ functionArn })}
        />
        <Button
          href={lambdaPaths.createFunction}
          target="_blank"
          iconName="external"
          iconAlign="right"
        >
          Create function
        </Button>
      </SpaceBetween>
      {missingFunction && (
        <Alert type="warning">
          There is no Lambda function {missingFunction} in the emulator. Without it, the stream
          loses every record and does not report an error.
        </Alert>
      )}
      <NumberField
        label="Buffer size"
        description="The AWS Lambda function has a 6 MB invocation payload quota. Your data can expand in size after it's processed by the AWS Lambda function. A smaller buffer size allows for more room should the data expand after processing."
        unit="MB"
        range={LAMBDA_BUFFER_RANGE}
        step={BUFFER_SIZE_STEP}
        value={values.bufferSizeMb}
        errorText={errors.bufferSizeMb}
        onChange={(bufferSizeMb) => onChange({ bufferSizeMb })}
      />
      <NumberField
        label="Buffer interval"
        description="The period of time during which Amazon Data Firehose buffers incoming data before invoking the AWS Lambda function. The AWS Lambda function is invoked once the value of the buffer size or the buffer interval is reached."
        unit="seconds"
        range={LAMBDA_INTERVAL_RANGE}
        value={values.bufferIntervalSeconds}
        errorText={errors.bufferIntervalSeconds}
        onChange={(bufferIntervalSeconds) => onChange({ bufferIntervalSeconds })}
      />
    </SpaceBetween>
  );
}

export function TransformationFields({
  values,
  errors,
  canDecompress,
  isNew,
  functionStaysReason,
  onChange,
}: TransformationFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Transform source records with AWS Lambda"
        info={<InfoLink topic="Transform source records with AWS Lambda" />}
        description={isNew ? NEW_STREAM_DESCRIPTION : STORED_STREAM_DESCRIPTION}
        stretch
      >
        <Checkbox
          checked={values.usesLambda}
          disabled={functionStaysReason !== undefined}
          description={functionStaysReason}
          onChange={({ detail }) => onChange({ usesLambda: detail.checked })}
        >
          Turn on data transformation
        </Checkbox>
      </FormField>
      {values.usesLambda && <LambdaFields values={values} errors={errors} onChange={onChange} />}
      {canDecompress && (
        <FormField
          label="Decompress source records from Amazon CloudWatch Logs"
          info={<InfoLink topic="Decompress source records from Amazon CloudWatch Logs" />}
          description="When this feature is turned on, Amazon Data Firehose decompresses Amazon CloudWatch Logs and delivers them to the destination. After enabling decompression, you have the option to turn on message extraction to deliver only the content inside the message fields."
          stretch
        >
          <Checkbox
            checked={values.decompressesLogs}
            onChange={({ detail }) => onChange({ decompressesLogs: detail.checked })}
          >
            Turn on decompression
          </Checkbox>
        </FormField>
      )}
      {canDecompress && (
        <FormField label="Extract message fields only from log events">
          <Checkbox
            checked={values.decompressesLogs && values.extractsMessages}
            disabled={!values.decompressesLogs}
            onChange={({ detail }) => onChange({ extractsMessages: detail.checked })}
          >
            Turn on message extraction
          </Checkbox>
        </FormField>
      )}
      {canDecompress && values.decompressesLogs && (
        <Alert type="info">
          With decompression the stream takes only the records of a subscription filter of
          CloudWatch Logs. Every other record is refused.
        </Alert>
      )}
    </SpaceBetween>
  );
}
