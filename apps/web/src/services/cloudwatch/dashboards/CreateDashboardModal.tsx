import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormModal } from '../../../components/FormModal';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import { toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import { cloudwatchPaths } from '../cloudwatch-paths';
import {
  DASHBOARD_NAME_CONSTRAINT,
  dashboardNameError,
  nameDialogFailure,
  takenNameError,
} from './dashboard-name';
import { useCreateDashboard } from './dashboards-queries';

interface CreateDashboardModalProps {
  initialName?: string;
  onDismiss: () => void;
}

/** The console's "Create new dashboard" dialog (capture 13). Mount it only while it is open. */
export function CreateDashboardModal({ initialName = '', onDismiss }: CreateDashboardModalProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createDashboard = useCreateDashboard();
  const [name, setName] = useState(initialName);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [takenName, setTakenName] = useState<string | undefined>();

  const nameError = dashboardNameError(name);
  const tagErrors = validateTags(tags);

  function submit(): void {
    setIsSubmitted(true);
    if (nameError || tagErrors.some(Boolean)) {
      return;
    }
    createDashboard.mutate(
      { name, tags: tags.length > 0 ? toTagMap(tags) : undefined },
      {
        onSuccess: (dashboard) => {
          notify({ type: 'success', content: `Successfully created dashboard ${dashboard.name}.` });
          onDismiss();
          navigate(cloudwatchPaths.dashboard(dashboard.name));
        },
        onError: (error) => setTakenName(takenNameError(error, name)),
      },
    );
  }

  return (
    <FormModal
      size="large"
      header="Create new dashboard"
      saveLabel="Create dashboard"
      saving={createDashboard.isPending}
      error={nameDialogFailure(createDashboard.error, `Failed to create dashboard ${name}`)}
      onSave={submit}
      onDismiss={onDismiss}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Form>
          <SpaceBetween size="l">
            <FormField
              label="Dashboard name"
              constraintText={DASHBOARD_NAME_CONSTRAINT}
              errorText={(isSubmitted ? nameError : undefined) ?? takenName}
            >
              <Input
                value={name}
                placeholder="Dashboard name"
                ariaLabel="Dashboard name"
                onChange={({ detail }) => {
                  setName(detail.value);
                  setTakenName(undefined);
                }}
              />
            </FormField>
            <SpaceBetween size="s">
              <Header
                variant="h3"
                description="A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs."
              >
                Tags
              </Header>
              <TagsEditor
                tags={tags}
                onChange={setTags}
                keyErrors={isSubmitted ? tagErrors : {}}
                empty="No tags associated with the resource."
                additionalInfo={(remainingTags) => `You can add up to ${remainingTags} tags.`}
              />
            </SpaceBetween>
          </SpaceBetween>
        </Form>
      </form>
    </FormModal>
  );
}
