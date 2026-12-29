import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import type { ReactNode } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import type { MaterialDraft, MaterialErrors } from './certificate-material';

const PEM_ROWS = 3;

interface CertificateMaterialFieldsProps {
  draft: MaterialDraft;
  errors: MaterialErrors;
  onChange: (changes: Partial<MaterialDraft>) => void;
}

/** The "Certificate details" container of the import and reimport pages. */
export function CertificateMaterialFields({
  draft,
  errors,
  onChange,
}: CertificateMaterialFieldsProps) {
  const pemField = (
    field: keyof MaterialDraft,
    label: ReactNode,
    placeholder: string,
    info?: ReactNode,
  ) => (
    <FormField label={label} info={info} errorText={errors[field]}>
      <Textarea
        rows={PEM_ROWS}
        spellcheck={false}
        autoComplete={false}
        disableBrowserAutocorrect
        placeholder={placeholder}
        value={draft[field]}
        onChange={({ detail }) => onChange({ [field]: detail.value })}
      />
    </FormField>
  );

  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Certificate details" />}>
          Certificate details
        </Header>
      }
    >
      <SpaceBetween size="l">
        {pemField(
          'certificateBody',
          'Certificate body',
          'Paste the PEM-encoded certificate body below.',
        )}
        {pemField(
          'privateKey',
          'Certificate private key',
          'Paste the PEM-encoded certificate private key below.',
        )}
        {pemField(
          'certificateChain',
          <>
            Certificate chain - <i>optional</i>
          </>,
          'Paste the PEM-encoded certificate chain below.',
          <InfoLink topic="Certificate chain" />,
        )}
      </SpaceBetween>
    </Container>
  );
}
