import Button from '@cloudscape-design/components/button';
import { useState } from 'react';

import type { FileSystem } from '../runtime-types';
import { AddFileSystemModal } from './AddFileSystemModal';
import { MAX_FILE_SYSTEMS } from './file-systems';
import { FileSystemsTable } from './FileSystemsTable';
import { FormSection } from './FormSection';

interface FileSystemsSectionProps {
  fileSystems: FileSystem[];
  onChange: (fileSystems: FileSystem[]) => void;
}

/** "Filesystem configuration - optional". The dialog that adds one is built without a capture. */
export function FileSystemsSection({ fileSystems, onChange }: FileSystemsSectionProps) {
  const [isAdding, setIsAdding] = useState(false);

  function removeButton(fileSystem: FileSystem) {
    return (
      <Button
        formAction="none"
        variant="inline-link"
        ariaLabel={`Remove ${fileSystem.mountPath}`}
        onClick={() => onChange(fileSystems.filter((other) => other !== fileSystem))}
      >
        Remove
      </Button>
    );
  }

  return (
    <>
      <FormSection
        // A new file system has to be seen, so the section opens with the first one
        key={fileSystems.length > 0 ? 'filled' : 'empty'}
        header="Filesystem configuration"
        isOptional
        description="Set a persistent storage directory to retain files in the runtime session stop and resume cycles. Select session storage to have your data automatically persisted in S3-backed managed session storage, mount your own S3 bucket or connect an existing filesystem from Elastic File System, S3 files. You can add up to 5 filesystem mounts in total, with at most 5 S3 bucket mounts, 2 S3 Files mounts, 2 EFS mounts, 1 managed session storage. The emulator keeps filesystems, but mounts none."
        actions={
          <Button
            formAction="none"
            disabled={fileSystems.length >= MAX_FILE_SYSTEMS}
            onClick={() => setIsAdding(true)}
          >
            Add filesystem
          </Button>
        }
        startsOpen={fileSystems.length > 0}
        hasError={false}
      >
        <FileSystemsTable fileSystems={fileSystems} variant="embedded" onRemove={removeButton} />
      </FormSection>
      {isAdding && (
        <AddFileSystemModal
          others={fileSystems}
          onDismiss={() => setIsAdding(false)}
          onAdd={(fileSystem) => {
            onChange([...fileSystems, fileSystem]);
            setIsAdding(false);
          }}
        />
      )}
    </>
  );
}
