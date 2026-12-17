import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { type TagDraft, toTagMap } from '../../../utils/tags';
import { eventbridgePaths } from '../eventbridge-paths';
import { hasTagErrors, toKeyErrors, validateEventBridgeTags } from '../eventbridge-tags';
import { useCreateScheduleGroup } from './scheduler-queries';

const NAME_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
const NAME_CONSTRAINT = 'Up to 64 letters, numbers, periods (.), hyphens (-) and underscores (_).';

/** Built without a capture. */
export function CreateScheduleGroupPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createGroup = useCreateScheduleGroup();
  const [name, setName] = useState('');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const groupName = name.trim();
  const nameError = NAME_PATTERN.test(groupName) ? null : `Enter a name. ${NAME_CONSTRAINT}`;
  const tagErrors = validateEventBridgeTags(tags);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (nameError || hasTagErrors(tagErrors)) return;
    createGroup.mutate(
      { name: groupName, tags: toTagMap(tags) },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Schedule group ${groupName} was created successfully.`,
          });
          navigate(eventbridgePaths.scheduleGroup(groupName));
        },
        onError: (error) => reportError(error, 'Failed to create schedule group'),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create schedule group</Header>}
        actions={
          <FormActions
            submitLabel="Create schedule group"
            isSubmitting={createGroup.isPending}
            onCancel={() => navigate(eventbridgePaths.scheduleGroups)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Schedule group detail</Header>}>
            <FormField
              label="Schedule group name"
              constraintText={NAME_CONSTRAINT}
              errorText={hasSubmitted ? nameError : null}
            >
              <Input value={name} onChange={({ detail }) => setName(detail.value)} />
            </FormField>
          </Container>
          <Container
            header={
              <Header variant="h2">
                Tags - <i>optional</i>
              </Header>
            }
          >
            <TagsEditor
              tags={tags}
              keyErrors={hasSubmitted ? toKeyErrors(tagErrors) : {}}
              empty="No tags associated with this resource."
              onChange={setTags}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
