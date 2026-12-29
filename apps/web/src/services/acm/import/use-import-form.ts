import { type FormEvent, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { focusInvalidField } from '../../../components/focus-invalid-field';
import { useFormFlash } from '../../../shell/use-form-flash';
import { acmPaths } from '../acm-paths';
import { useImportCertificate } from '../acm-queries';
import {
  EMPTY_MATERIAL,
  hasMaterialErrors,
  type MaterialDraft,
  refusedMaterialErrors,
  toMaterial,
  validateMaterial,
} from './certificate-material';

interface ImportFormOptions {
  /** The certificate to replace; none for a new one. */
  certificateId?: string;
  successMessage: (certificateId: string) => string;
  failureHeader: string;
}

/** What the import and the reimport page share: the PEM fields and what happens on submit. */
export function useImportForm({ certificateId, successMessage, failureHeader }: ImportFormOptions) {
  const navigate = useNavigate();
  const flash = useFormFlash('acm-import-certificate-page');
  const importCertificate = useImportCertificate(certificateId);
  const formRef = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState<MaterialDraft>(EMPTY_MATERIAL);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateMaterial(draft);
  const refused = refusedMaterialErrors(importCertificate.error);

  function showInvalidField(): void {
    if (formRef.current) focusInvalidField(formRef.current);
  }

  return {
    formRef,
    draft,
    hasSubmitted,
    isPending: importCertificate.isPending,
    /** An answer of the API counts until one of the fields changes. */
    errors: hasMaterialErrors(refused) ? refused : hasSubmitted ? errors : {},
    change: (changes: Partial<MaterialDraft>) => {
      setDraft((current) => ({ ...current, ...changes }));
      // A reset while the import runs would lose its answer and allow a second import
      if (importCertificate.isError) importCertificate.reset();
    },
    submit: (event: FormEvent, extra: { tags?: Record<string, string>; isValid: boolean }) => {
      event.preventDefault();
      setHasSubmitted(true);
      if (hasMaterialErrors(errors) || !extra.isValid) {
        showInvalidField();
        return;
      }
      const { tags } = extra;
      importCertificate.mutate(
        { ...toMaterial(draft), ...(tags && { tags }) },
        {
          onSuccess: (importedId) => {
            flash.reportSuccess(successMessage(importedId));
            navigate(acmPaths.certificate(importedId));
          },
          onError: (error) => {
            if (hasMaterialErrors(refusedMaterialErrors(error))) showInvalidField();
            else flash.reportFailure(error, failureHeader);
          },
        },
      );
    },
  };
}
