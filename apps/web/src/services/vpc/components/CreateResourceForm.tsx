import type { UseMutationResult } from '@tanstack/react-query';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import type { ResourcePaths } from '../vpc-paths';
import { type EmulatorLimit, EmulatorLimitAlert } from './EmulatorLimitAlert';
import { NameTagField, TagsContainer } from './NameAndTagsFields';
import { useFormFlash } from '../../../shell/use-form-flash';
import { useNameAndTags } from './use-name-and-tags';

export interface NameAndTagsInput {
  name?: string;
  tags: Ec2Tag[];
}

interface CreateResourceFormProps<Settings, Created> {
  /** In running text, for example "peering connection". */
  resourceType: string;
  description: string;
  paths: ResourcePaths;
  /** An example for the "Name - optional" field; left out when the resource has a name of its own. */
  namePlaceholder?: string;
  creation: UseMutationResult<Created, ApiError, Settings & NameAndTagsInput>;
  /** The request without the name and the tags, or null while a field is invalid. */
  toSettings: () => Settings | null;
  getId: (created: Created) => string;
  /** Shown above the form: what the emulator stores without acting on it. */
  emulatorLimit?: EmulatorLimit;
  /** A container above the settings, for a choice that changes the fields. */
  leadingSection?: ReactNode;
  /** The fields of the settings container. Errors show after the first submit. */
  children?: (showErrors: boolean) => ReactNode;
  /** Containers between the settings and the tags. */
  renderSections?: (showErrors: boolean) => ReactNode;
}

function capitalize(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/** A create page with a name, the area's own fields and tags, which opens the new resource. */
export function CreateResourceForm<Settings, Created>({
  resourceType,
  description,
  paths,
  namePlaceholder,
  creation,
  toSettings,
  getId,
  emulatorLimit,
  leadingSection,
  children,
  renderSections,
}: CreateResourceFormProps<Settings, Created>) {
  const navigate = useNavigate();
  const flash = useFormFlash(`vpc-create-${resourceType}`);
  const nameAndTags = useNameAndTags();
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const title = `Create ${resourceType}`;

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = event.currentTarget;
    setHasSubmitted(true);
    const settings = toSettings();
    if (settings === null || !nameAndTags.isValid || creation.isPending) return;
    creation.mutate(
      { ...nameAndTags.toInput(), ...settings },
      {
        onSuccess: (created) => {
          const id = getId(created);
          flash.reportSuccess(`${capitalize(resourceType)} ${id} was created.`);
          navigate(paths.details(id));
        },
        onError: (error) => {
          flash.reportFailure(error, `Failed to create ${resourceType}`);
          // The answer can be about one field
          focusInvalidField(form);
        },
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic={title} />} description={description}>
            {title}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={title}
            isSubmitting={creation.isPending}
            onCancel={() => navigate(paths.list)}
          />
        }
      >
        <SpaceBetween size="l">
          {emulatorLimit && <EmulatorLimitAlert limit={emulatorLimit} />}
          {leadingSection}
          <Container
            header={<Header variant="h2">{`${capitalize(resourceType)} settings`}</Header>}
          >
            <SpaceBetween size="l">
              {namePlaceholder !== undefined && (
                <NameTagField
                  form={nameAndTags}
                  showErrors={hasSubmitted}
                  placeholder={namePlaceholder}
                />
              )}
              {children?.(hasSubmitted)}
            </SpaceBetween>
          </Container>
          {renderSections?.(hasSubmitted)}
          <TagsContainer form={nameAndTags} showErrors={hasSubmitted} />
        </SpaceBetween>
      </Form>
    </form>
  );
}
