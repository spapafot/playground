import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FileUpload from '@cloudscape-design/components/file-upload';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { fileUploadStrings } from '../../components/file-upload-strings';
import { DocumentSourceFields } from './DocumentSourceFields';
import type { CreatePolicyErrors, CreatePolicyFormValues } from './policy-form';

const DEFINITION_UPLOAD_STRINGS = fileUploadStrings('Choose JSON file');

type ImportValues = Pick<
  CreatePolicyFormValues,
  'definitionFile' | 'hasAdditionalDocument' | 'document'
>;

interface ImportSourceFieldsProps {
  values: ImportValues;
  errors: Pick<CreatePolicyErrors, 'definitionFile' | 'document'>;
  onChange: (change: Partial<ImportValues>) => void;
}

/** The fields of "Import from existing policy". Those of the document are by convention. */
export function ImportSourceFields({ values, errors, onChange }: ImportSourceFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Existing policy definitions"
        constraintText="A JSON file with the policy's types, variables and rules, as an exported policy version holds them."
        errorText={errors.definitionFile}
      >
        <FileUpload
          value={values.definitionFile ? [values.definitionFile] : []}
          accept=".json,application/json"
          showFileSize
          i18nStrings={DEFINITION_UPLOAD_STRINGS}
          onChange={({ detail }) => onChange({ definitionFile: detail.value[0] ?? null })}
        />
      </FormField>
      <ExpandableSection
        defaultExpanded
        headerText={
          <>
            Additional document - <i>optional</i>
          </>
        }
      >
        <SpaceBetween size="l">
          <Checkbox
            checked={values.hasAdditionalDocument}
            onChange={({ detail }) => onChange({ hasAdditionalDocument: detail.checked })}
          >
            Add a document to extend the policy by extracting rules from the document text and
            merging them with the selected definitions
          </Checkbox>
          {values.hasAdditionalDocument && (
            <DocumentSourceFields
              values={values.document}
              errors={errors.document}
              onChange={(change) => onChange({ document: { ...values.document, ...change } })}
            />
          )}
        </SpaceBetween>
      </ExpandableSection>
    </SpaceBetween>
  );
}
