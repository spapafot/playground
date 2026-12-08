import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import { JsonEditor } from '../../../../components/JsonEditor';
import { useNotifications } from '../../../../shell/notifications';
import { ecsPaths } from '../../ecs-paths';
import { useRegisterTaskDefinition } from '../task-definitions-queries';
import { parseTaskDefinitionJson } from './task-definition-form-model';
import { createdMessage } from './TaskDefinitionForm';

const EDITOR_HEIGHT_PX = 480;

interface TaskDefinitionJsonFormProps {
  /** The h1: "Create new task definition with JSON" or "Create new revision with JSON". */
  title: string;
  initialText: string;
  cancelHref: string;
}

/** The JSON mode of both create pages (built without a capture). */
export function TaskDefinitionJsonForm({
  title,
  initialText,
  cancelHref,
}: TaskDefinitionJsonFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const register = useRegisterTaskDefinition();
  const [text, setText] = useState(initialText);
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent): void {
    event.preventDefault();
    const parsed = parseTaskDefinitionJson(text);
    if (parsed.error !== undefined) {
      setError(parsed.error);
      return;
    }
    setError(null);
    register.mutate(parsed.input, {
      onSuccess: (detail) => {
        notify({ type: 'success', content: createdMessage(detail) });
        const { family = parsed.input.family, revision = 1 } = detail.taskDefinition;
        navigate(ecsPaths.revision(family, revision));
      },
      // The emulator's message says which member it refused, so it belongs next to the text
      onError: (apiError) => setError(apiError.message),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic="Task definition JSON" />}>
            {title}
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create"
            isSubmitting={register.isPending}
            onCancel={() => navigate(cancelHref)}
          />
        }
      >
        <Container header={<Header variant="h2">Task definition JSON</Header>}>
          <FormField
            stretch
            description="The JSON is sent to RegisterTaskDefinition. Read-only fields of a described task definition (taskDefinitionArn, revision, status, registeredAt and the like) are removed first."
          >
            <JsonEditor
              value={text}
              onChange={setText}
              ariaLabel="Task definition JSON"
              height={EDITOR_HEIGHT_PX}
              errorText={error ?? undefined}
            />
          </FormField>
        </Container>
      </Form>
    </form>
  );
}
