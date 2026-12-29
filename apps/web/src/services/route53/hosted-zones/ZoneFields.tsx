import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Textarea from '@cloudscape-design/components/textarea';

import { InfoLink } from '../../../components/InfoLink';
import { ReservedTags } from '../../../components/ReservedTags';
import { TagsEditor } from '../../../components/TagsEditor';
import type { TagDraft } from '../../../utils/tags';
import { MAX_DESCRIPTION_LENGTH } from './hosted-zone-form';

interface DescriptionFieldProps {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

export function DescriptionField({ value, onChange, error }: DescriptionFieldProps) {
  return (
    <FormField
      label={
        <>
          Description - <i>optional</i>
        </>
      }
      info={<InfoLink topic="Description" />}
      description="This value lets you distinguish hosted zones that have the same name."
      constraintText={`The description can have up to ${MAX_DESCRIPTION_LENGTH} characters. ${value.length}/${MAX_DESCRIPTION_LENGTH}`}
      errorText={error}
    >
      <Textarea
        value={value}
        placeholder="The hosted zone is used for..."
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

interface PublicDnsFallbackFieldProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Only an advanced zone has the setting. */
  disabled: boolean;
  /** Added to what the setting does. */
  note?: string;
}

export function PublicDnsFallbackField({
  checked,
  onChange,
  disabled,
  note,
}: PublicDnsFallbackFieldProps) {
  return (
    <FormField label="Public DNS fallback" info={<InfoLink topic="Public DNS fallback" />}>
      <Checkbox
        checked={checked}
        disabled={disabled}
        onChange={({ detail }) => onChange(detail.checked)}
        description={`When a name doesn't exist in this private hosted zone, Route 53 retries the query against public DNS and returns the public answer instead of NXDOMAIN. When the name doesn't exist in public DNS either, the query still returns NXDOMAIN. Applies to all names in the zone, across every associated VPC. The emulator stores the setting, but always looks the name up in its public hosted zones.${note ? ` ${note}` : ''}`}
      >
        Enable public DNS fallback
      </Checkbox>
    </FormField>
  );
}

interface ZoneTagsContainerProps {
  tags: TagDraft[];
  onChange: (tags: TagDraft[]) => void;
  errors?: readonly (string | null)[];
  /** The tags of the zone, to show those that AWS sets. */
  storedTags?: Readonly<Record<string, string>>;
}

export function ZoneTagsContainer({
  tags,
  onChange,
  errors = [],
  storedTags = {},
}: ZoneTagsContainerProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Tags" />}
          description="Apply tags to hosted zones to help organize and identify them."
        >
          Tags
        </Header>
      }
    >
      <ReservedTags tags={storedTags} />
      <TagsEditor
        tags={tags}
        keyErrors={errors}
        onChange={onChange}
        addButtonText="Add tag"
        additionalInfo={(remainingTags) => `You can add up to ${remainingTags} more tags.`}
      />
    </Container>
  );
}
