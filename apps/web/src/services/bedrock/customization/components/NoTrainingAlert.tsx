import Alert from '@cloudscape-design/components/alert';

/** On the forms and the pages of customization jobs and custom models. */
export function NoTrainingAlert() {
  return (
    <Alert type="info">
      In the emulator, a customization job reads no training data, trains nothing and writes no
      output, and its model can&apos;t be called.
    </Alert>
  );
}
