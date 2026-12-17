import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';

import { isFileChanged, validateFilePath, type CodeDraft } from './code-draft';

interface FilePathModalProps {
  title: string;
  submitLabel: string;
  initialPath: string;
  draft: CodeDraft;
  onSubmit: (path: string) => void;
  onDismiss: () => void;
}

function FilePathModal({
  title,
  submitLabel,
  initialPath,
  draft,
  onSubmit,
  onDismiss,
}: FilePathModalProps) {
  const [path, setPath] = useState(initialPath);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const isUnchanged = path === initialPath && path !== '';
  const error = isUnchanged ? undefined : validateFilePath(path, draft);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (!error) onSubmit(path);
  }

  return (
    <Modal visible header={title} closeAriaLabel="Close dialog" onDismiss={onDismiss}>
      <form onSubmit={submit}>
        <Form
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" formAction="none" onClick={onDismiss}>
                Cancel
              </Button>
              <Button variant="primary">{submitLabel}</Button>
            </SpaceBetween>
          }
        >
          <FormField
            label="File name"
            description="Use forward slashes for folders, for example lib/util.mjs."
            errorText={isSubmitted ? error : undefined}
          >
            <Input
              value={path}
              ariaLabel="File name"
              autoFocus
              onChange={({ detail }) => setPath(detail.value)}
            />
          </FormField>
        </Form>
      </form>
    </Modal>
  );
}

type FileAction = { kind: 'new' } | { kind: 'rename' | 'delete'; path: string };

interface CodeExplorerProps {
  folderName: string;
  draft: CodeDraft;
  openPath: string | undefined;
  isReadOnly: boolean;
  onOpen: (path: string) => void;
  onAdd: (path: string) => void;
  onRename: (path: string, newPath: string) => void;
  onDelete: (path: string) => void;
}

/** The "Explorer" of the code editor: the files of the package and what can be done to them. */
export function CodeExplorer({
  folderName,
  draft,
  openPath,
  isReadOnly,
  onOpen,
  onAdd,
  onRename,
  onDelete,
}: CodeExplorerProps) {
  const [action, setAction] = useState<FileAction | null>(null);
  const close = () => setAction(null);

  return (
    <nav aria-label="Explorer">
      <div className="lambda-code-explorer-header">
        <div className="lambda-code-section-title">Explorer</div>
        {!isReadOnly && (
          <SpaceBetween direction="horizontal" size="xxs">
            <Button
              variant="inline-icon"
              iconName="add-plus"
              ariaLabel="New File..."
              onClick={() => setAction({ kind: 'new' })}
            />
            <Button
              variant="inline-icon"
              iconName="edit"
              ariaLabel="Rename file"
              disabled={openPath === undefined}
              onClick={() => openPath && setAction({ kind: 'rename', path: openPath })}
            />
            <Button
              variant="inline-icon"
              iconName="remove"
              ariaLabel="Delete file"
              disabled={openPath === undefined}
              onClick={() => openPath && setAction({ kind: 'delete', path: openPath })}
            />
          </SpaceBetween>
        )}
      </div>
      <div className="lambda-code-folder">{folderName}</div>
      <ul className="lambda-code-files">
        {draft.files.map((file) => (
          <li key={file.path}>
            <button
              type="button"
              className={
                file.path === openPath
                  ? 'lambda-code-file lambda-code-file-open'
                  : 'lambda-code-file'
              }
              aria-current={file.path === openPath ? 'true' : undefined}
              onClick={() => onOpen(file.path)}
            >
              {file.path}
              {file.note ? ` (${file.note})` : ''}
              {isFileChanged(file) ? ' •' : ''}
            </button>
          </li>
        ))}
      </ul>
      {action?.kind === 'new' && (
        <FilePathModal
          title="New file"
          submitLabel="Create"
          initialPath=""
          draft={draft}
          onDismiss={close}
          onSubmit={(path) => {
            onAdd(path);
            close();
          }}
        />
      )}
      {action?.kind === 'rename' && (
        <FilePathModal
          title={`Rename ${action.path}`}
          submitLabel="Rename"
          initialPath={action.path}
          draft={draft}
          onDismiss={close}
          onSubmit={(path) => {
            if (path !== action.path) onRename(action.path, path);
            close();
          }}
        />
      )}
      {action?.kind === 'delete' && (
        <Modal
          visible
          header={`Delete ${action.path}`}
          closeAriaLabel="Close dialog"
          onDismiss={close}
          footer={
            <Box float="right">
              <SpaceBetween direction="horizontal" size="xs">
                <Button variant="link" onClick={close}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    onDelete(action.path);
                    close();
                  }}
                >
                  Delete
                </Button>
              </SpaceBetween>
            </Box>
          }
        >
          The file leaves the package with the next deploy.
        </Modal>
      )}
    </nav>
  );
}
