import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup, { type RadioGroupProps } from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { FormPanel } from '../../components/FormPanel';
import { OptionalLabel } from '../../components/OptionalLabel';
import type { FileSystem, FileSystemType } from '../runtime-types';
import './agent-form.css';
import { hasErrors } from './agent-form';
import { BucketSelect } from './BucketSelect';
import {
  FILE_SYSTEM_LIMITS,
  formatFileSystemType,
  MAX_MOUNT_FOLDER_LENGTH,
  MOUNT_ROOT,
  validateFileSystem,
} from './file-systems';

const ARN_EXAMPLES: Partial<Record<FileSystemType, string>> = {
  S3_FILES:
    'arn:aws:s3files:<region>:<account id>:file-system/<file system id>/access-point/<access point id>',
  EFS: 'arn:aws:elasticfilesystem:<region>:<account id>:access-point/<access point id>',
};

function typeOptions(offersBuckets: boolean): RadioGroupProps.RadioButtonDefinition[] {
  return [
    {
      value: 'SESSION_STORAGE',
      label: (
        <>
          Managed session storage - <i>preview</i>
        </>
      ),
      description: 'Data is stored in S3-backed storage managed by AgentCore.',
    },
    {
      value: 'S3_BUCKET',
      label: (
        <>
          S3 bucket - <i>new</i>
        </>
      ),
      description: offersBuckets
        ? 'Mount one of your S3 buckets, or a prefix of it.'
        : 'Requires runtime platform version V2.',
      disabled: !offersBuckets,
    },
    {
      value: 'S3_FILES',
      label: formatFileSystemType('S3_FILES'),
      description: 'Connect an existing S3 Files file system through an access point.',
    },
    {
      value: 'EFS',
      label: formatFileSystemType('EFS'),
      description: 'Connect an existing EFS through an access point.',
    },
  ];
}

interface AddFileSystemPanelProps {
  /** The file systems that the agent has already. */
  others: readonly FileSystem[];
  /** AgentCore mounts buckets only for agents of platform version V2. */
  offersBuckets: boolean;
  onAdd: (fileSystem: FileSystem) => void;
  onDismiss: () => void;
}

/** "Add filesystem". The fields of a bucket are built without a capture. */
export function AddFileSystemPanel({
  others,
  offersBuckets,
  onAdd,
  onDismiss,
}: AddFileSystemPanelProps) {
  const [type, setType] = useState<FileSystemType>('SESSION_STORAGE');
  const [folder, setFolder] = useState('');
  const [source, setSource] = useState('');
  const [prefix, setPrefix] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isBucket = type === 'S3_BUCKET';
  const fileSystem: FileSystem = {
    type,
    mountPath: `${MOUNT_ROOT}${folder.trim()}`,
    source: type === 'SESSION_STORAGE' ? null : source.trim(),
    prefix: isBucket && prefix.trim() ? prefix.trim() : null,
  };
  const found = validateFileSystem(fileSystem, others);
  const errors = {
    ...found,
    type:
      isBucket && !offersBuckets
        ? 'Choose another type. An S3 bucket requires runtime platform version V2.'
        : found.type,
  };
  const shownErrors = hasSubmitted ? errors : null;

  function save(): void {
    setHasSubmitted(true);
    if (!hasErrors(errors)) onAdd(fileSystem);
  }

  return (
    <FormPanel header="Add filesystem" onSave={save} onDismiss={onDismiss}>
      <SpaceBetween size="l">
        <div>Choose where your agent stores files across sessions.</div>
        <FormField
          label="Filesystem type"
          description={FILE_SYSTEM_LIMITS}
          errorText={shownErrors?.type}
        >
          <RadioGroup
            value={type}
            items={typeOptions(offersBuckets)}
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
          >
            <Input
              value={source}
              placeholder="Enter access point ARN"
              onChange={({ detail }) => setSource(detail.value)}
            />
          </FormField>
        )}
        <FormField
          label="Mount path"
          constraintText={`Valid characters are a-z, A-Z, 0-9, . (period), _ (underscore) and - (hyphen). A trailing / is optional. Character count: ${folder.length}/${MAX_MOUNT_FOLDER_LENGTH}`}
          errorText={shownErrors?.mountPath}
        >
          <div className="agent-mount-path">
            <span>{MOUNT_ROOT}</span>
            <div className="agent-mount-path__input">
              <Input
                value={folder}
                placeholder="Enter mount path"
                onChange={({ detail }) => setFolder(detail.value)}
              />
            </div>
          </div>
        </FormField>
      </SpaceBetween>
    </FormPanel>
  );
}
