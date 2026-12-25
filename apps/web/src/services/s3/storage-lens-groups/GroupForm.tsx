import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent, type ReactNode } from 'react';

import { isChangedSinceOpened, type ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { DEFAULT_REGION } from '../../../config';
import { formatRegion } from '../../../utils/format';
import {
  toGroupFilter,
  validateGroupFilterForm,
  type GroupFilterFormValues,
} from './group-filter-form';
import { GroupFilterFields } from './GroupFilterFields';
import type { GroupFilter } from './storage-lens-groups-types';

interface GroupFormProps {
  initialValues: GroupFilterFormValues;
  /** The name: an input on the create page, text on the edit page. */
  renderNameField: (isSubmitted: boolean) => ReactNode;
  /** Sections after the scope, such as the tags of a new group. */
  renderFooter?: (isSubmitted: boolean) => ReactNode;
  /** Stands above the buttons, such as a warning about a change made elsewhere. */
  notice?: ReactNode;
  submitLabel: string;
  error: ApiError | null;
  isSubmitting: boolean;
  /** Called with a valid filter only. */
  onSubmit: (filter: GroupFilter) => void;
  onCancel: () => void;
}

/** Shared by "Create Storage Lens group" and "Edit Storage Lens group". */
export function GroupForm({
  initialValues,
  renderNameField,
  renderFooter,
  notice,
  submitLabel,
  error,
  isSubmitting,
  onSubmit,
  onCancel,
}: GroupFormProps) {
  const [form, setForm] = useState(initialValues);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = validateGroupFilterForm(form);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    onSubmit(toGroupFilter(form));
  }

  return (
    <form onSubmit={submit}>
      <Form
        errorText={isChangedSinceOpened(error) ? undefined : error?.message}
        actions={
          <FormActions submitLabel={submitLabel} isSubmitting={isSubmitting} onCancel={onCancel} />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">General</Header>}>
            <SpaceBetween size="l">
              <FormField label="Home Region">{formatRegion(DEFAULT_REGION)}</FormField>
              {renderNameField(isSubmitted)}
            </SpaceBetween>
          </Container>
          <GroupFilterFields
            form={form}
            errors={isSubmitted ? errors : {}}
            onChange={(update) => setForm((current) => ({ ...current, ...update }))}
          />
          {renderFooter?.(isSubmitted)}
          {notice}
        </SpaceBetween>
      </Form>
    </form>
  );
}
