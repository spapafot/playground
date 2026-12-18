import Alert from '@cloudscape-design/components/alert';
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

import { groupNameError } from './group-filter-form';
import { storageLensGroupPaths } from './storage-lens-groups-paths';

/** The console's list of groups. The emulator can't list them, so a group opens by its name. */
export function StorageLensGroupsPage() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const nameError = groupNameError(name.trim());

  function open(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (nameError) return;
    navigate(storageLensGroupPaths.group(name.trim()));
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Storage Lens groups aggregate the metrics of the objects that match their filters."
          actions={
            <Button variant="primary" onClick={() => navigate(storageLensGroupPaths.create)}>
              Create Storage Lens group
            </Button>
          }
        >
          Storage Lens groups
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Alert type="info">
          The emulator can&apos;t list Storage Lens groups. Open a group by its name, or create one.
        </Alert>
        <form onSubmit={open}>
          <Container header={<Header variant="h2">Open a Storage Lens group</Header>}>
            <Form actions={<Button formAction="submit">View group</Button>}>
              <FormField
                label="Storage Lens group name"
                errorText={isSubmitted ? nameError : undefined}
              >
                <Input value={name} onChange={({ detail }) => setName(detail.value)} />
              </FormField>
            </Form>
          </Container>
        </form>
      </SpaceBetween>
    </ContentLayout>
  );
}
