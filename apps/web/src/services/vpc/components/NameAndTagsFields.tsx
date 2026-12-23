import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';

import { TagsEditor } from '../../../components/TagsEditor';
import { OptionalLabel } from './OptionalLabel';
import type { NameAndTags } from './use-name-and-tags';

interface NameAndTagsFieldProps {
  form: NameAndTags;
  /** Errors show after the first submit. */
  showErrors: boolean;
}

/** The optional name of a create form, which becomes the resource's Name tag. */
export function NameTagField({
  form,
  showErrors,
  placeholder,
}: NameAndTagsFieldProps & { placeholder: string }) {
  return (
    <FormField
      label={
        <>
          Name - <i>optional</i>
        </>
      }
      description="Creates a tag with a key of 'Name' and a value that you specify."
      errorText={showErrors ? form.nameError : undefined}
    >
      <Input
        value={form.name}
        ariaLabel="Name"
        placeholder={placeholder}
        onChange={({ detail }) => form.setName(detail.value)}
      />
    </FormField>
  );
}

export function TagsContainer({ form, showErrors }: NameAndTagsFieldProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs."
        >
          <OptionalLabel text="Tags" />
        </Header>
      }
    >
      <TagsEditor
        tags={form.tags}
        onChange={form.setTags}
        keyErrors={showErrors ? form.tagErrors : undefined}
      />
    </Container>
  );
}
