import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { FieldGroup } from '../components/FieldGroup';
import { TextListEditor } from '../components/TextListEditor';
import type { LoggingDraft } from './logging-draft';

interface RedactionFieldsProps {
  draft: LoggingDraft;
  /** By the position of the header. */
  headerErrors: readonly (string | undefined)[] | undefined;
  onChange: (changes: Partial<LoggingDraft>) => void;
}

/** The parts of a request that the logs leave out. */
export function RedactionFields({ draft, headerErrors, onChange }: RedactionFieldsProps) {
  return (
    <Container header={<Header variant="h2">Redacted fields</Header>}>
      <SpaceBetween size="l">
        <FieldGroup
          label="Redacted fields"
          description="Select the data fields that you want to omit from the logs."
        >
          <Checkbox
            checked={draft.redactsMethod}
            onChange={({ detail }) => onChange({ redactsMethod: detail.checked })}
          >
            HTTP method
          </Checkbox>
          <Checkbox
            checked={draft.redactsUriPath}
            onChange={({ detail }) => onChange({ redactsUriPath: detail.checked })}
          >
            URI path
          </Checkbox>
          <Checkbox
            checked={draft.redactsQueryString}
            onChange={({ detail }) => onChange({ redactsQueryString: detail.checked })}
          >
            Query string
          </Checkbox>
        </FieldGroup>
        <FieldGroup
          label="Redacted headers"
          description="Specify the headers you want to redact from the logs."
        >
          <TextListEditor
            values={draft.redactedHeaders}
            itemLabel="Redacted header"
            emptyText="No redacted headers"
            addLabel="Add header"
            hasAddIcon
            placeholder="authorization"
            errors={headerErrors}
            onChange={(redactedHeaders) => onChange({ redactedHeaders })}
          />
        </FieldGroup>
      </SpaceBetween>
    </Container>
  );
}
