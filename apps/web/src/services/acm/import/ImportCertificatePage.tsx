import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { type TagDraft, toTagMap, validateTags } from '../../../utils/tags';
import { acmPaths } from '../acm-paths';
import { TagsContainer } from '../TagsContainer';
import { CertificateMaterialFields } from './CertificateMaterialFields';
import { useImportForm } from './use-import-form';

export function ImportCertificatePage() {
  const navigate = useNavigate();
  const [tags, setTags] = useState<TagDraft[]>([]);
  const tagErrors = validateTags(tags);
  const form = useImportForm({
    successMessage: (certificateId) =>
      `Successfully imported certificate with ID ${certificateId}.`,
    failureHeader: 'Failed to import the certificate',
  });

  return (
    <form
      ref={form.formRef}
      noValidate
      onSubmit={(event) =>
        form.submit(event, { tags: toTagMap(tags), isValid: tagErrors.every((error) => !error) })
      }
    >
      <Form
        header={<Header variant="h1">Import certificate</Header>}
        actions={
          <FormActions
            submitLabel="Import certificate"
            isSubmitting={form.isPending}
            onCancel={() => navigate(acmPaths.certificates)}
          />
        }
      >
        <SpaceBetween size="l">
          <CertificateMaterialFields
            draft={form.draft}
            errors={form.errors}
            onChange={form.change}
          />
          <TagsContainer
            tags={tags}
            keyErrors={form.hasSubmitted ? tagErrors : []}
            onChange={setTags}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}
