import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { S3LocationField } from '../../../components/S3LocationField';
import { serviceRoleError, suggestRoleName } from '../../../components/service-role';
import { ServiceRoleField } from '../../../components/ServiceRoleField';
import { useNotifications } from '../../../shell/notifications';
import { AccessGrantsInstanceGate } from './AccessGrantsInstanceGate';
import { accessGrantsPaths } from './access-grants-paths';
import { GRANTS_ROLE_SERVICE_ID, useRegisterLocation } from './access-grants-queries';
import { GRANTS_PRINCIPAL, GRANTS_ROLE_NAME_PREFIX } from './access-grants-role';
import { locationScopeError } from './access-grants-text';

export function RegisterLocationPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const registerLocation = useRegisterLocation();
  const [defaultRoleName] = useState(() => suggestRoleName(GRANTS_ROLE_NAME_PREFIX));
  const [scope, setScope] = useState('');
  const [role, setRole] = useState<Parameters<typeof serviceRoleError>[0]>({
    mode: 'new',
    roleName: defaultRoleName,
  });
  const [isSubmitted, setIsSubmitted] = useState(false);
  const scopeError = locationScopeError(scope);
  const roleError = serviceRoleError(role);
  const returnPath = accessGrantsPaths.tab('locations');

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (scopeError || roleError) return;
    registerLocation.mutate(
      { scope, role },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully registered location "${scope}"` });
          navigate(returnPath);
        },
      },
    );
  }

  return (
    <ContentLayout header={<Header variant="h1">Register location</Header>}>
      <AccessGrantsInstanceGate action="register a location">
        {() => (
          <form onSubmit={submit}>
            <Form
              errorText={registerLocation.error?.message}
              actions={
                <FormActions
                  submitLabel="Register location"
                  isSubmitting={registerLocation.isPending}
                  onCancel={() => navigate(returnPath)}
                />
              }
            >
              <SpaceBetween size="l">
                <Container header={<Header variant="h2">Location</Header>}>
                  <FormField
                    label="Location scope"
                    description="The bucket or prefix that grants can give access to."
                    constraintText="Enter s3:// to cover every bucket of the account in this Region."
                    errorText={isSubmitted ? scopeError : undefined}
                    stretch
                  >
                    <S3LocationField
                      serviceId="s3"
                      value={scope}
                      onChange={setScope}
                      ariaLabel="Location scope"
                    />
                  </FormField>
                </Container>
                <Container
                  header={
                    <Header
                      variant="h2"
                      description="S3 Access Grants assumes this role to give grantees access to the location. A new role has no permission policy, because the emulator does not check one."
                    >
                      IAM role
                    </Header>
                  }
                >
                  <ServiceRoleField
                    value={role}
                    onChange={setRole}
                    defaultRoleName={defaultRoleName}
                    errorText={isSubmitted ? roleError : undefined}
                    serviceId={GRANTS_ROLE_SERVICE_ID}
                    servicePrincipal={GRANTS_PRINCIPAL}
                  />
                </Container>
              </SpaceBetween>
            </Form>
          </form>
        )}
      </AccessGrantsInstanceGate>
    </ContentLayout>
  );
}
