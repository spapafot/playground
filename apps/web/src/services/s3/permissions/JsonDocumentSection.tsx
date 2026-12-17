import Container from '@cloudscape-design/components/container';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import type { ReactNode } from 'react';

import { SettingsSection } from '../components/SettingsSection';
import type { Section } from '../s3-types';
import { formatJsonDocument } from '../json-document';

const MIN_ROWS = 6;
const MAX_ROWS = 24;

interface JsonDocumentSectionProps {
  title: string;
  description: string;
  /** Shown in the empty textarea when the bucket has no such document. */
  placeholder: string;
  section: Section<string | null>;
  actions: ReactNode;
}

function countRows(text: string): number {
  return Math.min(Math.max(text.split('\n').length, MIN_ROWS), MAX_ROWS);
}

/** Read-only JSON settings of a bucket (policy, CORS) with a copy button below. */
export function JsonDocumentSection({
  title,
  description,
  placeholder,
  section,
  actions,
}: JsonDocumentSectionProps) {
  return (
    <Container
      header={
        <Header variant="h2" description={description} actions={actions}>
          {title}
        </Header>
      }
    >
      <SettingsSection section={section}>
        {(document) => {
          const text = formatJsonDocument(document);
          return (
            <SpaceBetween size="s">
              <Textarea
                value={text}
                readOnly
                rows={countRows(text)}
                placeholder={placeholder}
                ariaLabel={title}
                disableBrowserSpellcheck
              />
              <CopyToClipboard
                variant="button"
                copyButtonText="Copy"
                copyButtonAriaLabel={`Copy ${title}`}
                textToCopy={text}
                copySuccessText={`${title} copied`}
                copyErrorText={`Failed to copy ${title}`}
                disabled={!text}
              />
            </SpaceBetween>
          );
        }}
      </SettingsSection>
    </Container>
  );
}
