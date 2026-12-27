import type { FileUploadProps } from '@cloudscape-design/components/file-upload';

export function fileUploadStrings(buttonText: string): FileUploadProps.I18nStrings {
  return {
    uploadButtonText: () => buttonText,
    dropzoneText: () => 'Drop a file to upload',
    removeFileAriaLabel: (_fileIndex, fileName) => `Remove file ${fileName}`,
    limitShowFewer: 'Show fewer files',
    limitShowMore: 'Show more files',
    errorIconAriaLabel: 'Error',
    warningIconAriaLabel: 'Warning',
  };
}
