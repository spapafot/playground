import Button from '@cloudscape-design/components/button';
import { useState } from 'react';

import type { FileSystem } from '../runtime-types';
import { AddFileSystemPanel } from './AddFileSystemPanel';
import { FILE_SYSTEM_LIMITS, MAX_FILE_SYSTEMS } from './file-systems';
import { FileSystemsTable } from './FileSystemsTable';
import { CollapsibleSection } from '../../components/CollapsibleSection';

interface FileSystemsSectionProps {
  fileSystems: FileSystem[];
  /** AgentCore mounts buckets only for agents of platform version V2. */
  offersBuckets: boolean;
  /** An agent on instances mounts the volumes of its capacity provider, which cannot be added. */
  canAdd: boolean;
  onChange: (fileSystems: FileSystem[]) => void;
}

/** "Filesystem configuration - optional" */
export function FileSystemsSection({
  fileSystems,
  offersBuckets,
  canAdd,
  onChange,
}: FileSystemsSectionProps) {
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
      <CollapsibleSection
        // A new file system has to be seen, so the section opens with the first one
        key={fileSystems.length > 0 ? 'filled' : 'empty'}
        header="Filesystem configuration"
        isOptional
        description={`Set a persistent storage directory to retain files in the runtime session stop and resume cycles. Select session storage to have your data automatically persisted in S3-backed managed session storage, mount your own S3 bucket or connect an existing filesystem from Elastic File System, S3 files. ${FILE_SYSTEM_LIMITS} The emulator keeps filesystems, but mounts none.`}
        actions={
          canAdd && (
            <Button
              formAction="none"
              disabled={fileSystems.length >= MAX_FILE_SYSTEMS}
              onClick={() => setIsAdding(true)}
            >
              Add filesystem
            </Button>
          )
        }
        startsOpen={fileSystems.length > 0}
        hasError={false}
      >
        <FileSystemsTable fileSystems={fileSystems} variant="embedded" onRemove={removeButton} />
      </CollapsibleSection>
      {isAdding && (
        <AddFileSystemPanel
          others={fileSystems}
          offersBuckets={offersBuckets}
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
