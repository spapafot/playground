import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { FormModal } from '../../../../components/FormModal';
import { OptionalLabel } from '../../components/OptionalLabel';
import type { FileSystem, FileSystemType } from '../runtime-types';
import { hasErrors } from './agent-form';
import { BucketSelect } from './BucketSelect';
import { formatFileSystemType, NEW_FILE_SYSTEM_TYPES, validateFileSystem } from './file-systems';

const TYPE_DESCRIPTIONS: Record<(typeof NEW_FILE_SYSTEM_TYPES)[number], string> = {
  SESSION_STORAGE: 'Managed storage that keeps the files of a session between a stop and a resume.',
  S3_BUCKET: 'The objects of one of your buckets as files.',
  S3_FILES: 'An access point of an S3 file system.',
  EFS: 'An access point of an Elastic File System.',
};

const ARN_EXAMPLES: Partial<Record<FileSystemType, string>> = {
  S3_FILES:
    'arn:aws:s3files:<region>:<account id>:file-system/<file system id>/access-point/<access point id>',
  EFS: 'arn:aws:elasticfilesystem:<region>:<account id>:access-point/<access point id>',
};

interface AddFileSystemModalProps {
  /** The file systems that the agent has already. */
  others: readonly FileSystem[];
  onAdd: (fileSystem: FileSystem) => void;
  onDismiss: () => void;
}

/** Built without a capture: one file system for the table of the form. */
export function AddFileSystemModal({ others, onAdd, onDismiss }: AddFileSystemModalProps) {
  const [type, setType] = useState<FileSystemType>('SESSION_STORAGE');
  const [mountPath, setMountPath] = useState('/mnt/');
  const [source, setSource] = useState('');
  const [prefix, setPrefix] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isBucket = type === 'S3_BUCKET';
  const fileSystem: FileSystem = {
    type,
    mountPath: mountPath.trim(),
    source: type === 'SESSION_STORAGE' ? null : source.trim(),
    prefix: isBucket && prefix.trim() ? prefix.trim() : null,
  };
  const errors = validateFileSystem(fileSystem, others);
  const shownErrors = hasSubmitted ? errors : null;

  function add(): void {
    setHasSubmitted(true);
    if (!hasErrors(errors)) onAdd(fileSystem);
  }

  return (
    <FormModal
      header="Add filesystem"
      saveLabel="Add filesystem"
      saving={false}
      onSave={add}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <FormField label="Filesystem type" errorText={shownErrors?.type}>
          <RadioGroup
            value={type}
            items={NEW_FILE_SYSTEM_TYPES.map((value) => ({
              value,
              label: formatFileSystemType(value),
              description: TYPE_DESCRIPTIONS[value],
            }))}
            onChange={({ detail }) => {
              setType(detail.value as FileSystemType);
              setSource('');
            }}
          />
        </FormField>
        {isBucket && (
          <BucketSelect value={source} errorText={shownErrors?.source} onChange={setSource} />
        )}
        {isBucket && (
          <FormField
            label={<OptionalLabel>Prefix</OptionalLabel>}
            description="Only the objects under it are mounted. {runtimeSessionId} gives each session its own prefix."
            errorText={shownErrors?.prefix}
          >
            <Input
              value={prefix}
              placeholder="data/{runtimeSessionId}/"
              onChange={({ detail }) => setPrefix(detail.value)}
            />
          </FormField>
        )}
        {ARN_EXAMPLES[type] && (
          <FormField
            label="Access point ARN"
            constraintText={`Format: ${ARN_EXAMPLES[type]}`}
            errorText={shownErrors?.source}
            stretch
          >
            <Input value={source} onChange={({ detail }) => setSource(detail.value)} />
          </FormField>
        )}
        <FormField
          label="Mount path"
          description="Where the agent finds the files."
          constraintText="One folder under /mnt, such as /mnt/data."
          errorText={shownErrors?.mountPath}
        >
          <Input value={mountPath} onChange={({ detail }) => setMountPath(detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
