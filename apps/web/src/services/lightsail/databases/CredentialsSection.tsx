import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { CreateDatabaseErrors, CreateDatabaseForm } from './create-database-form';
import { ENGINE_LIMITS, passwordConstraint } from './databases-format';

type CredentialFields = Pick<
  CreateDatabaseForm,
  | 'engine'
  | 'isCredentialsShown'
  | 'masterUsername'
  | 'masterUserPassword'
  | 'confirmPassword'
  | 'isDatabaseNameShown'
  | 'masterDatabaseName'
>;

interface CredentialsSectionProps {
  form: CredentialFields;
  onChange: (changes: Partial<CredentialFields>) => void;
  errors: CreateDatabaseErrors | null;
}

/**
 * The console's "Optional" section: two link-style buttons that reveal the login credentials
 * and the master database name (the revealed fields were not captured).
 */
export function CredentialsSection({ form, onChange, errors }: CredentialsSectionProps) {
  const limits = ENGINE_LIMITS[form.engine];

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="You can specify your own database user name and password. Otherwise, we'll manage them for you."
        >
          Optional
        </Header>
      }
    >
      <SpaceBetween size="l">
        <SpaceBetween size="m">
          <Link
            variant="primary"
            onFollow={() => onChange({ isCredentialsShown: !form.isCredentialsShown })}
          >
            Specify login credentials
          </Link>
          {form.isCredentialsShown && (
            <SpaceBetween size="m">
              <FormField
                label="Master user name"
                constraintText={`1 to ${limits.maxUsernameLength} letters, numbers and underscores, starting with a letter.`}
                errorText={errors?.masterUsername}
              >
                <Input
                  value={form.masterUsername}
                  onChange={({ detail }) => onChange({ masterUsername: detail.value })}
                />
              </FormField>
              <FormField
                label="Master password"
                description="Leave the password empty and Lightsail creates a strong one for you."
                constraintText={passwordConstraint(form.engine)}
                errorText={errors?.masterUserPassword}
              >
                <Input
                  type="password"
                  value={form.masterUserPassword}
                  onChange={({ detail }) => onChange({ masterUserPassword: detail.value })}
                />
              </FormField>
              <FormField label="Confirm master password" errorText={errors?.confirmPassword}>
                <Input
                  type="password"
                  value={form.confirmPassword}
                  disabled={!form.masterUserPassword}
                  onChange={({ detail }) => onChange({ confirmPassword: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          )}
        </SpaceBetween>
        <SpaceBetween size="m">
          <Link
            variant="primary"
            onFollow={() => onChange({ isDatabaseNameShown: !form.isDatabaseNameShown })}
          >
            Specify the master database name
          </Link>
          {form.isDatabaseNameShown && (
            <FormField
              label="Master database name"
              constraintText={`1 to ${limits.maxDatabaseNameLength} letters, numbers and underscores, starting with a letter.`}
              errorText={errors?.masterDatabaseName}
            >
              <Input
                value={form.masterDatabaseName}
                onChange={({ detail }) => onChange({ masterDatabaseName: detail.value })}
              />
            </FormField>
          )}
        </SpaceBetween>
      </SpaceBetween>
    </Container>
  );
}
