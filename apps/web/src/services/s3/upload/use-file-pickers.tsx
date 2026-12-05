import { useRef, type ChangeEvent, type ReactNode } from 'react';

import { readInputFiles } from './dropped-files';
import type { SelectedFile } from './upload-items';

/** Not in React's input typings; makes the browser's dialog pick a whole folder. */
const FOLDER_PICKER_ATTRIBUTES = { webkitdirectory: '' };

export interface FilePickers {
  /** The hidden inputs; render them once anywhere on the page. */
  inputs: ReactNode;
  openFilePicker: () => void;
  openFolderPicker: () => void;
}

/** Hidden file inputs behind the "Add files" and "Add folder" buttons. */
export function useFilePickers(onFilesSelected: (files: SelectedFile[]) => void): FilePickers {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    const input = event.currentTarget;
    onFilesSelected(readInputFiles(input));
    // Clearing lets the same file be chosen again after it was removed from the table.
    input.value = '';
  }

  const inputs = (
    <>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        hidden
        data-testid="upload-file-input"
        onChange={handleChange}
      />
      <input
        ref={folderInputRef}
        type="file"
        hidden
        data-testid="upload-folder-input"
        onChange={handleChange}
        {...FOLDER_PICKER_ATTRIBUTES}
      />
    </>
  );

  return {
    inputs,
    openFilePicker: () => fileInputRef.current?.click(),
    openFolderPicker: () => folderInputRef.current?.click(),
  };
}
