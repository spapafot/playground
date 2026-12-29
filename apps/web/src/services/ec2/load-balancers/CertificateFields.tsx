import FormField from '@cloudscape-design/components/form-field';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import type { ReactNode } from 'react';

import { CertificateActions } from '../../../components/CertificateActions';
import { CertificateSelect } from '../../../components/CertificateSelect';
import type { CertificateDraft, CertificateErrors, CertificateSource } from './certificate-draft';

const PEM_ROWS = 6;

interface CertificateFieldsProps {
  /** Keeps the control IDs of two listeners in one form apart. */
  idPrefix: string;
  /** What the listener does with the certificate. */
  description?: string;
  draft: CertificateDraft;
  errors: CertificateErrors;
  onChange: (draft: CertificateDraft) => void;
}

/** An ACM certificate, or one typed in the form that is imported into ACM with the listener. */
export function CertificateFields({
  idPrefix,
  description,
  draft,
  errors,
  onChange,
}: CertificateFieldsProps) {
  const pemField = (
    field: 'privateKey' | 'certificateBody' | 'certificateChain',
    label: ReactNode,
    placeholder: string,
    hint?: string,
  ) => (
    <FormField
      label={label}
      description={hint}
      controlId={`${idPrefix}-${field}`}
      errorText={errors[field]}
      stretch
    >
      <Textarea
        controlId={`${idPrefix}-${field}`}
        rows={PEM_ROWS}
        spellcheck={false}
        disableBrowserAutocorrect
        placeholder={placeholder}
        value={draft[field]}
        onChange={({ detail }) => onChange({ ...draft, [field]: detail.value })}
      />
    </FormField>
  );

  return (
    <SpaceBetween size="m">
      <FormField label="Certificate source" description={description}>
        <SegmentedControl
          label="Certificate source"
          selectedId={draft.source}
          options={[
            { id: 'acm', text: 'From ACM' },
            { id: 'import', text: 'Import certificate' },
          ]}
          onChange={({ detail }) =>
            onChange({ ...draft, source: detail.selectedId as CertificateSource })
          }
        />
      </FormField>
      {draft.source === 'acm' ? (
        <FormField
          label="Certificate (from ACM)"
          errorText={errors.certificateArn}
          secondaryControl={<CertificateActions />}
        >
          <CertificateSelect
            certificateArn={draft.certificateArn}
            invalid={Boolean(errors.certificateArn)}
            ariaLabel="Certificate (from ACM)"
            onChange={(certificateArn) => onChange({ ...draft, certificateArn })}
          />
        </FormField>
      ) : (
        <SpaceBetween size="m">
          {pemField(
            'privateKey',
            'Certificate private key',
            '-----BEGIN PRIVATE KEY-----',
            'PEM-encoded and without a passphrase.',
          )}
          {pemField('certificateBody', 'Certificate body', '-----BEGIN CERTIFICATE-----')}
          {pemField(
            'certificateChain',
            <>
              Certificate chain - <i>optional</i>
            </>,
            '-----BEGIN CERTIFICATE-----',
          )}
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}
