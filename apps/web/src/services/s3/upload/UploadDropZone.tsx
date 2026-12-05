import './upload.css';

import Box from '@cloudscape-design/components/box';
import { useState, type DragEvent } from 'react';

import { readDroppedFiles } from './dropped-files';
import type { SelectedFile } from './upload-items';

const BASE_CLASS_NAME = 's3-upload-drop-zone';
const ACTIVE_CLASS_NAME = `${BASE_CLASS_NAME} s3-upload-drop-zone-active`;

interface UploadDropZoneProps {
  onFilesSelected: (files: SelectedFile[]) => void;
}

export function UploadDropZone({ onFilesSelected }: UploadDropZoneProps) {
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  function handleDragOver(event: DragEvent<HTMLDivElement>): void {
    // Without preventDefault the browser refuses the drop and opens the file instead.
    event.preventDefault();
    setIsDraggingOver(true);
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>): Promise<void> {
    event.preventDefault();
    setIsDraggingOver(false);
    onFilesSelected(await readDroppedFiles(event.dataTransfer));
  }

  return (
    <div
      className={isDraggingOver ? ACTIVE_CLASS_NAME : BASE_CLASS_NAME}
      data-testid="upload-drop-zone"
      onDragOver={handleDragOver}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={(event) => void handleDrop(event)}
    >
      <Box color="text-body-secondary">
        Drag and drop files and folders you want to upload here, or choose{' '}
        <strong>Add files</strong> or <strong>Add folder</strong>.
      </Box>
    </div>
  );
}
