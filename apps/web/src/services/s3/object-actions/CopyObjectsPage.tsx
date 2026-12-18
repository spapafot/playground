import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import { useState } from 'react';

import { S3LocationField } from '../../../components/S3LocationField';
import { isDirectoryBucketName } from '../directory-buckets/directory-bucket-name';
import { parseS3Uri } from '../s3-uri';
import { objectActionsApi, toActionTargets } from './object-actions-api';
import { ObjectActionForm, type ObjectActionLabels } from './ObjectActionForm';
import { ObjectActionPage, type ObjectSelection } from './ObjectActionPage';

const COPY_SETTINGS = 'copy';
const NO_SETTINGS = 'none';
const DESTINATION_ERROR = 'Enter a destination such as s3://bucket/folder/, ending with a slash.';
const DIRECTORY_BUCKET_TAGS_NOTE = "Directory buckets don't keep object tags: the copies get none.";

type CopyKind = 'copy' | 'move';

const LABELS: Record<CopyKind, ObjectActionLabels> = {
  copy: {
    title: 'Copy',
    submit: 'Copy',
    success: 'Successfully copied objects.',
    succeeded: 'Successfully copied',
    failed: 'Failed to copy',
    error: 'Failed to copy objects',
  },
  move: {
    title: 'Move',
    submit: 'Move',
    success: 'Successfully moved objects.',
    succeeded: 'Successfully moved',
    failed: 'Failed to move',
    error: 'Failed to move objects',
  },
};

const NOTES: Record<CopyKind, string[]> = {
  copy: [
    'This action creates a copy of all specified objects with updated settings, updated ' +
      'last-modified date in the specified location, and preserves the original object.',
    'Copying folders copies the objects in the specified folders. Objects with the same name in ' +
      'the destination are overwritten.',
  ],
  move: [
    'Moving objects copies the objects to the destination, then deletes them from the source.',
    'Moving folders moves the objects in the specified folders. Objects with the same name in ' +
      'the destination are overwritten.',
  ],
};

/** The folder the objects go to, or null when the text names none. */
function parseDestination(uri: string): { bucket: string; prefix: string } | null {
  const location = parseS3Uri(uri);
  const isFolder = location && (!location.prefix || location.prefix.endsWith('/'));
  return isFolder ? location : null;
}

/** Moving an object onto itself would delete it, so S3 refuses what the form refuses here. */
function staysInPlace(
  destination: { bucket: string; prefix: string },
  { bucketName, prefix, rows }: ObjectSelection,
): boolean {
  if (destination.bucket !== bucketName) return false;
  const folders = toActionTargets(rows).prefixes;
  return (
    destination.prefix === prefix || folders.some((folder) => destination.prefix.startsWith(folder))
  );
}

function CopyForm({ kind, selection }: { kind: CopyKind; selection: ObjectSelection }) {
  const { bucketName, prefix, rows } = selection;
  const [destinationUri, setDestinationUri] = useState('');
  const [settings, setSettings] = useState(COPY_SETTINGS);
  const [showErrors, setShowErrors] = useState(false);
  const destination = parseDestination(destinationUri);
  const destinationError = !destination
    ? DESTINATION_ERROR
    : kind === 'move' && staysInPlace(destination, selection)
      ? 'Choose a destination outside the folder the objects are in.'
      : undefined;

  function prepare() {
    setShowErrors(true);
    if (!destination || destinationError) return null;
    return () =>
      objectActionsApi[kind](bucketName, {
        targets: toActionTargets(rows),
        basePrefix: prefix,
        destinationBucket: destination.bucket,
        destinationPrefix: destination.prefix,
        copiesSettings: settings === COPY_SETTINGS,
      });
  }

  return (
    <ObjectActionForm
      selection={selection}
      labels={LABELS[kind]}
      notes={NOTES[kind]}
      destination={destinationUri}
      prepare={prepare}
    >
      <Container header={<Header variant="h2">Destination</Header>}>
        <FormField
          label="Destination"
          stretch
          errorText={showErrors ? destinationError : undefined}
          constraintText={
            destination && isDirectoryBucketName(destination.bucket)
              ? DIRECTORY_BUCKET_TAGS_NOTE
              : undefined
          }
        >
          <S3LocationField
            serviceId="s3"
            value={destinationUri}
            ariaLabel="Destination"
            onChange={setDestinationUri}
          />
        </FormField>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Specify additional settings for the copied objects at the destination."
          >
            Additional copy settings
          </Header>
        }
      >
        <FormField label="Choose whether to specify additional copy settings">
          <RadioGroup
            value={settings}
            items={[
              {
                value: COPY_SETTINGS,
                label: 'Copy source settings',
                description:
                  'The storage class, server-side encryption, metadata, tags and, where the ' +
                  'destination allows them, ACLs are copied.',
              },
              {
                value: NO_SETTINGS,
                label: "Don't specify settings",
                description:
                  'Objects are stored in the Standard storage class with the default encryption ' +
                  'of the destination. Metadata and tags are copied.',
              },
            ]}
            onChange={({ detail }) => setSettings(detail.value)}
          />
        </FormField>
      </Container>
    </ObjectActionForm>
  );
}

export function CopyObjectsPage() {
  return (
    <ObjectActionPage>
      {(selection) => <CopyForm kind="copy" selection={selection} />}
    </ObjectActionPage>
  );
}

export function MoveObjectsPage() {
  return (
    <ObjectActionPage>
      {(selection) => <CopyForm kind="move" selection={selection} />}
    </ObjectActionPage>
  );
}
