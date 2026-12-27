import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import type { InvocationLogging, InvocationLoggingDataTypes } from '../customization-types';

const DATA_TYPE_LABELS: Record<keyof InvocationLoggingDataTypes, string> = {
  text: 'Text',
  image: 'Image',
  embedding: 'Embedding',
  video: 'Video',
  audio: 'Audio',
};

/** One line per stored setting. */
function describeLogging({ s3Uri, cloudWatch, dataTypes }: InvocationLogging): string[] {
  const types = (Object.keys(DATA_TYPE_LABELS) as Array<keyof InvocationLoggingDataTypes>)
    .filter((type) => dataTypes[type])
    .map((type) => DATA_TYPE_LABELS[type]);
  return [
    `Data types: ${types.join(', ') || 'none'}`,
    `S3 location: ${s3Uri ?? 'none'}`,
    `Log group: ${cloudWatch?.logGroupName ?? 'none'}`,
    ...(cloudWatch
      ? [
          `Service role: ${cloudWatch.roleArn}`,
          `S3 bucket for large data delivery: ${cloudWatch.largeDataS3Uri ?? 'none'}`,
        ]
      : []),
  ];
}

/** Shown when logging was turned on or off elsewhere while the form was open. */
export function ChangedLoggingAlert({ stored }: { stored: InvocationLogging | null }) {
  return (
    <ChangedElsewhereAlert setting="Model invocation logging">
      {stored ? (
        <>
          Saving again replaces these settings with those of this form. Stored now:
          <ul>
            {describeLogging(stored).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </>
      ) : (
        'Logging is off now. Saving again turns it on with the settings of this form.'
      )}
    </ChangedElsewhereAlert>
  );
}
