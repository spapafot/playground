import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { FormQueryState } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import {
  useCapacityProvider,
  useUpdateCapacityProvider,
  type CapacityProvider,
} from './capacity-providers-api';
import { ScalingFields } from './ScalingFields';
import { toScalingChanges, toScalingDraft, validateScaling } from './scaling-form';

function EditScalingForm({ provider }: { provider: CapacityProvider }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateProvider = useUpdateCapacityProvider(provider.name);
  const [opened] = useState(() => toScalingDraft(provider));
  const [scaling, setScaling] = useState(opened);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = validateScaling(scaling);
  const backPath = lambdaPaths.capacityProvider(provider.name);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (Object.keys(errors).length > 0) return;
    const changes = toScalingChanges(opened, scaling);
    if (Object.keys(changes).length === 0) {
      navigate(backPath);
      return;
    }
    updateProvider.mutate(changes, {
      onSuccess: () => {
        notify({ type: 'success', content: `The capacity provider ${provider.name} was updated.` });
        navigate(backPath);
      },
      onError: (error) => reportError(error, 'Failed to update the capacity provider'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description="Only the scaling of a capacity provider can change after it is created."
          >
            Edit {provider.name}
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={updateProvider.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <Container header={<Header variant="h2">Auto scaling</Header>}>
          <ScalingFields value={scaling} errors={isSubmitted ? errors : {}} onChange={setScaling} />
        </Container>
      </Form>
    </form>
  );
}

export function EditCapacityProviderPage() {
  const { provider: name = '' } = useParams();
  const query = useCapacityProvider(name);
  return (
    <FormQueryState
      query={query}
      resourceLabel="capacity provider"
      notFound={{
        name: name,
        backHref: lambdaPaths.capacityProviders,
        backText: 'Go to Capacity providers',
      }}
    >
      {(provider) => <EditScalingForm provider={provider} />}
    </FormQueryState>
  );
}
