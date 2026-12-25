import Box from '@cloudscape-design/components/box';
import FileUpload, { type FileUploadProps } from '@cloudscape-design/components/file-upload';
import FormField from '@cloudscape-design/components/form-field';
import Popover from '@cloudscape-design/components/popover';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import type { DocumentInputType, DocumentSourceErrors, DocumentSourceValues } from './policy-form';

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

const DOCUMENT_UPLOAD_STRINGS = fileUploadStrings('Choose PDF or TXT file');

const INPUT_TYPE_ITEMS = [
  { value: 'file', label: 'Document', description: 'Upload a PDF or TXT document' },
  { value: 'text', label: 'Text', description: 'Enter source content directly' },
];

interface DocumentSourceFieldsProps {
  values: DocumentSourceValues;
  errors: DocumentSourceErrors;
  onChange: (change: Partial<DocumentSourceValues>) => void;
}

function SourceExample() {
  return (
    <Popover
      triggerType="text-inline"
      size="large"
      dismissButton={false}
      content={
        <>
          <Box variant="p">
            I&apos;m building a chatbot that answers employee questions about the HR guidelines in
            this document. The document is an FAQ where the questions specify the topic and the
            answer the rules. You can ignore the section about legal disclaimers. Below is an
            example Q&amp;A:
          </Box>
          <Box variant="p">- Question: Can I take my kids to work?</Box>
          <Box variant="p">
            - Answer: There are specific days when bringing your children to work is allowed.
          </Box>
        </>
      }
    >
      <Box variant="span" fontSize="body-s">
        Show an example
      </Box>
    </Popover>
  );
}

/** "Source type", "Source content" and "Describe the source content", from 28-create-...html. */
export function DocumentSourceFields({ values, errors, onChange }: DocumentSourceFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Source type">
        <RadioGroup
          value={values.inputType}
          items={INPUT_TYPE_ITEMS}
          onChange={({ detail }) => onChange({ inputType: detail.value as DocumentInputType })}
        />
      </FormField>
      {values.inputType === 'file' ? (
        <FormField
          label="Source content"
          constraintText="A .pdf or .txt file of up to 5 MB."
          errorText={errors.file}
        >
          <FileUpload
            value={values.file ? [values.file] : []}
            accept=".pdf,.txt,application/pdf,text/plain"
            showFileSize
            i18nStrings={DOCUMENT_UPLOAD_STRINGS}
            onChange={({ detail }) => onChange({ file: detail.value[0] ?? null })}
          />
        </FormField>
      ) : (
        <FormField
          stretch
          label="Source content"
          constraintText="The source content can have up to 100,000 characters."
          errorText={errors.text}
        >
          <Textarea
            rows={10}
            value={values.text}
            placeholder="Enter the text of your policy document"
            onChange={({ detail }) => onChange({ text: detail.value })}
          />
        </FormField>
      )}
      <FormField
        stretch
        label="Describe the source content"
        description={
          <>
            Explain your use-case, the format of the content, and provide an example validation.{' '}
            <SourceExample />
          </>
        }
        constraintText="Description can have up to 4000 characters."
        errorText={errors.description}
      >
        <Textarea
          rows={5}
          value={values.description}
          placeholder="The document is in the form of a customer-facing FAQ. The questions define the topic and the answer lists what is and isn't allowed. Ignore the appendix and references sections."
          onChange={({ detail }) => onChange({ description: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}
