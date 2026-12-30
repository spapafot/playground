import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications } from '../../../shell/notifications';
import { useSubmittedRows } from '../components/use-submitted-rows';
import { route53Paths } from '../route53-paths';
import {
  type LocationDraft,
  toLocation,
  validateCollectionName,
  validateLocation,
} from './cidr-form';
import { useCreateCidrCollection } from './cidr-queries';
import { CidrLocationFields } from './CidrLocationFields';

const TITLE = 'Create CIDR collection';

/** Built without a capture. */
export function CreateCidrCollectionPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createCollection = useCreateCidrCollection();
  const [name, setName] = useState('');
  const [drafts, setDrafts] = useState<LocationDraft[]>([{ key: 0, name: '', blocksText: '' }]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { isSubmitted, submitRows, forgetRow } = useSubmittedRows();
  const failure = dialogFailure(createCollection.error, 'Failed to create CIDR collection');
  const nameError = validateCollectionName(name);
  const locationErrors = drafts.map((draft, index) =>
    validateLocation(draft, drafts.slice(0, index).map(toLocation)),
  );

  function changeDraft(key: number, change: Partial<LocationDraft>): void {
    setDrafts((current) =>
      current.map((draft) => (draft.key === key ? { ...draft, ...change } : draft)),
    );
  }

  function addDraft(): void {
    setDrafts((current) => [
      ...current,
      { key: Math.max(-1, ...current.map(({ key }) => key)) + 1, name: '', blocksText: '' },
    ]);
  }

  function removeDraft(key: number): void {
    setDrafts((current) => current.filter((draft) => draft.key !== key));
    forgetRow(key);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    submitRows(drafts);
    if (nameError || locationErrors.some((errors) => Object.keys(errors).length > 0)) return;
    createCollection.mutate(
      { name, locations: drafts.map(toLocation) },
      {
        onSuccess: (collectionId) => {
          notify({ type: 'success', content: `CIDR collection ${name} was created.` });
          navigate(route53Paths.cidrCollection(collectionId));
        },
      },
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic={TITLE} />}
          description="A CIDR collection groups the IP address ranges that records with the IP-based routing policy answer by."
        >
          {TITLE}
        </Header>
      }
    >
      <form onSubmit={submit} noValidate>
        <Form
          actions={
            <FormActions
              submitLabel={TITLE}
              isSubmitting={createCollection.isPending}
              onCancel={() => navigate(route53Paths.cidrCollections)}
            />
          }
        >
          <SpaceBetween size="l">
            <Container header={<Header variant="h2">Collection details</Header>}>
              <FormField
                label="Collection name"
                constraintText="Up to 64 characters. Valid characters: A-Z, a-z, 0-9, - (hyphen), and _ (underscore)."
                errorText={hasSubmitted ? nameError : undefined}
              >
                <Input
                  value={name}
                  spellcheck={false}
                  onChange={({ detail }) => setName(detail.value)}
                />
              </FormField>
            </Container>
            {drafts.map((draft, index) => (
              <Container
                key={draft.key}
                header={
                  <Header
                    variant="h2"
                    actions={
                      <Button
                        formAction="none"
                        ariaLabel={`Remove CIDR location ${index + 1}`}
                        onClick={() => removeDraft(draft.key)}
                      >
                        Remove
                      </Button>
                    }
                  >
                    CIDR location {index + 1}
                  </Header>
                }
              >
                <CidrLocationFields
                  value={draft}
                  errors={isSubmitted(draft) ? (locationErrors[index] ?? {}) : {}}
                  onChange={(change) => changeDraft(draft.key, change)}
                />
              </Container>
            ))}
            <Button formAction="none" iconName="add-plus" onClick={addDraft}>
              Add CIDR location
            </Button>
            {failure && <DialogError error={failure} />}
          </SpaceBetween>
        </Form>
      </form>
    </ContentLayout>
  );
}
