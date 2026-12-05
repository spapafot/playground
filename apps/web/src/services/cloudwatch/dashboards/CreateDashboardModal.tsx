import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import { cloudwatchPaths } from '../cloudwatch-paths';
import { useCreateDashboard } from './dashboards-queries';

const DASHBOARD_NAME_PATTERN = /^[0-9A-Za-z_-]{1,255}$/;
const NAME_CONSTRAINT = 'Valid characters in dashboard names include "0-9A-Za-z-_".';

interface CreateDashboardModalProps {
  initialName?: string;
  onDismiss: () => void;
}

/** The console's "Create new dashboard" dialog (capture 13). Mount it only while it is open. */
export function CreateDashboardModal({ initialName = '', onDismiss }: CreateDashboardModalProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createDashboard = useCreateDashboard();
  const [name, setName] = useState(initialName);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const nameError = DASHBOARD_NAME_PATTERN.test(name) ? undefined : NAME_CONSTRAINT;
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
        onError: (error) => reportError(error, `Failed to create dashboard ${name}`),
      },
    );
  }

  return (
    <Modal
      visible
      size="large"
      header="Create new dashboard"
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={createDashboard.isPending} onClick={submit}>
              Create dashboard
            </Button>
          </SpaceBetween>
        </Box>
      }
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
              constraintText={NAME_CONSTRAINT}
              errorText={isSubmitted ? nameError : undefined}
            >
              <Input
                value={name}
                placeholder="Dashboard name"
                ariaLabel="Dashboard name"
                onChange={({ detail }) => setName(detail.value)}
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
    </Modal>
  );
}
