import type { FileUploadProps } from '@cloudscape-design/components/file-upload';

export const FILE_UPLOAD_STRINGS: FileUploadProps.I18nStrings = {
  uploadButtonText: (isMultiple) => (isMultiple ? 'Choose files' : 'Choose file'),
  dropzoneText: (isMultiple) => (isMultiple ? 'Drop files to upload' : 'Drop file to upload'),
  removeFileAriaLabel: (fileIndex) => `Remove file ${fileIndex + 1}`,
  limitShowFewer: 'Show fewer files',
  limitShowMore: 'Show more files',
  errorIconAriaLabel: 'Error',
};
