import Alert from '@cloudscape-design/components/alert';

export function FirehoseTargetAlert() {
  return (
    <Alert type="warning">
      The emulator doesn&apos;t send the records of a schedule to a Firehose stream, so nothing
      arrives there. Choose another target, such as a Kinesis data stream that a Firehose stream
      reads.
    </Alert>
  );
}
