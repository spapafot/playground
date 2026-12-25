import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';
import Popover from '@cloudscape-design/components/popover';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Tiles, { type TilesProps } from '@cloudscape-design/components/tiles';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications } from '../../../shell/notifications';
import { applicationsPaths } from '../applications/applications-paths';
import { cognitoPaths } from '../cognito-paths';
import { ATTRIBUTE_DESCRIPTIONS } from './attribute-descriptions';
import { NAME_CONSTRAINT } from './pool-names';
import { useSetUpApplication } from './pools-queries';
import {
  type ApplicationType,
  type SignInIdentifier,
  STANDARD_ATTRIBUTES,
  type StandardAttribute,
} from './pools-types';
import {
  changeApplicationType,
  createInitialSetupForm,
  isMachineToMachine,
  randomNameSuffix,
  type SetupFormState,
  toSetupInput,
  validateSetupForm,
} from './setup-form';

const SELF_REGISTRATION_DOCS_URL =
  'https://docs.aws.amazon.com/cognito/latest/developerguide/signing-up-users-in-your-app.html';
const HOW_IT_WORKS_COLUMNS = 3;
const APPLICATION_TYPE_COLUMNS = 4;

const HOW_IT_WORKS_STEPS = [
  {
    title: '1. Tell us about your application',
    text: 'Make a few choices that customize Amazon Cognito authentication to your application architecture and platform.',
  },
  {
    title: '2. Create a new Cognito user directory',
    text: 'Create a user directory and authentication service in an Amazon Cognito user pool.',
  },
  {
    title: '3. Deploy and update your application',
    text: 'Get example code and follow our implementation guide. Extend your user pool to support more applications and features.',
  },
];

const APPLICATION_TYPE_TILES: TilesProps.TilesDefinition[] = [
  {
    value: 'traditional-web',
    label: 'Traditional web application',
    description:
      'An application hosted on a webserver. Uses redirects and separate pages to display information. Examples are Java, Python, nodeJS.',
  },
  {
    value: 'spa',
    label: 'Single-page application (SPA)',
    description:
      'A website with a single URL that updates content based on user interaction. Examples are JavaScript, Angular, React.',
  },
  {
    value: 'mobile',
    label: 'Mobile app',
    description: 'An app built with a mobile SDK. Examples are Android, iOS.',
  },
  {
    value: 'machine-to-machine',
    label: 'Machine-to-machine application',
    description:
      'Platform-independent server-to-server communications without user interaction. Authorizes API access with OAuth 2.0 scopes.',
  },
];

const SIGN_IN_OPTIONS: { identifier: SignInIdentifier; label: string }[] = [
  { identifier: 'email', label: 'Email' },
  { identifier: 'phone_number', label: 'Phone number' },
  { identifier: 'username', label: 'Username' },
];

const ATTRIBUTE_OPTIONS: MultiselectProps.Option[] = STANDARD_ATTRIBUTES.map((attribute) => ({
  value: attribute,
  label: attribute,
  description: ATTRIBUTE_DESCRIPTIONS[attribute],
}));

const RETURN_URL_CONSTRAINT =
  'The length of the return URL must be between 1 and 1024 characters. Valid characters are letters, marks, numbers, symbols, and punctuations. Amazon Cognito requires HTTPS over HTTP except for http://localhost, http://127.0.0.1, or http://[::1] for testing purposes only. App return URLs such as myapp://example are also supported. Must not contain a fragment.';

function HowItWorks() {
  return (
    <ExpandableSection variant="container" headerText="How it works" defaultExpanded>
      <ColumnLayout columns={HOW_IT_WORKS_COLUMNS}>
        {HOW_IT_WORKS_STEPS.map((step) => (
          <Box key={step.title} textAlign="center">
            <Box variant="h3">{step.title}</Box>
            <Box variant="p" color="text-body-secondary">
              {step.text}
            </Box>
          </Box>
        ))}
      </ColumnLayout>
    </ExpandableSection>
  );
}

interface SectionProps {
  form: SetupFormState;
  errors: ReturnType<typeof validateSetupForm>;
  update: (changes: Partial<SetupFormState>) => void;
}

function SignInIdentifiersField({ form, errors, update }: SectionProps) {
  function toggle(identifier: SignInIdentifier, checked: boolean): void {
    const others = form.signInIdentifiers.filter((item) => item !== identifier);
    update({ signInIdentifiers: checked ? [...others, identifier] : others });
  }

  return (
    <FormField
      label="Options for sign-in identifiers"
      info={<InfoLink topic="Options for sign-in identifiers" />}
      description="Choose sign-in attributes. Usernames can be an email address, phone number, or a user-selected username. When you select only email and phone, users must select either email or phone as their username type. When username is an option, users can sign in with any options you select if they have provided a value for that option."
      errorText={errors.signInIdentifiers}
    >
      <SpaceBetween size="xxs">
        {SIGN_IN_OPTIONS.map(({ identifier, label }) => (
          <Checkbox
            key={identifier}
            checked={form.signInIdentifiers.includes(identifier)}
            onChange={({ detail }) => toggle(identifier, detail.checked)}
          >
            {label}
          </Checkbox>
        ))}
        <Popover
          header="Social, SAML, and OIDC sign-in"
          dismissAriaLabel="Close"
          content="Create the user directory first. Then add social, SAML and OIDC providers to the user pool under Social and external providers."
        >
          Want to set up social, SAML, or OIDC sign-in?
        </Popover>
      </SpaceBetween>
    </FormField>
  );
}

function ConfigureOptions(props: SectionProps) {
  const { form, errors, update } = props;
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="You must make a few initial choices about the user pool that supports your application. To change these settings later, you must create a new user pool."
        >
          Configure options
        </Header>
      }
      footer={
        <StatusIndicator type="warning">
          Options for sign-in identifiers and required attributes can&apos;t be changed after the
          app has been created.
        </StatusIndicator>
      }
    >
      <SpaceBetween size="l">
        <SignInIdentifiersField {...props} />
        <FormField
          label="Self-registration"
          info={<InfoLink topic="Self-registration" />}
          description={
            <>
              If you activate user sign-up in your user pool, anyone on the internet can sign up for
              an account and sign in to your apps. Don&apos;t enable self-registration in your user
              pool until you want to open your app to public sign-up.{' '}
              <Link external href={SELF_REGISTRATION_DOCS_URL} fontSize="inherit">
                Learn more
              </Link>
            </>
          }
        >
          <Checkbox
            checked={form.selfRegistration}
            description='Display a "Sign up" link on the sign-in page in the hosted UI, and allow the use of public APIs to create new user accounts. When this feature is not enabled, federation and administrative API operations create user profiles.'
            onChange={({ detail }) => update({ selfRegistration: detail.checked })}
          >
            Enable self-registration
          </Checkbox>
        </FormField>
        <FormField
          label="Required attributes for sign-up"
          info={<InfoLink topic="Required attributes for sign-up" />}
          description="Choose any attributes that you want to require users to provide. With username alone, you must set email address or phone number as a required attribute."
          errorText={errors.requiredAttributes}
        >
          <Multiselect
            selectedOptions={ATTRIBUTE_OPTIONS.filter((option) =>
              form.requiredAttributes.includes(option.value as StandardAttribute),
            )}
            options={ATTRIBUTE_OPTIONS}
            placeholder="Select attributes"
            filteringType="auto"
            filteringAriaLabel="Find attributes"
            onChange={({ detail }) =>
              update({
                requiredAttributes: detail.selectedOptions.map(
                  (option) => option.value as StandardAttribute,
                ),
              })
            }
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

function ReturnUrlSection({ form, errors, update }: SectionProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Choose a return URL. Cognito redirects to this URL after successful sign-in with the managed login pages on your user pool domain. Your application can then process the resulting tokens."
        >
          Add a return URL - <i>optional</i>
        </Header>
      }
    >
      <FormField
        label="Return URL"
        stretch
        info={<InfoLink topic="Return URL" />}
        constraintText={RETURN_URL_CONSTRAINT}
        errorText={errors.returnUrl}
      >
        <Input
          value={form.returnUrl}
          ariaLabel="Return URL"
          onChange={({ detail }) => update({ returnUrl: detail.value })}
        />
      </FormField>
    </Container>
  );
}

export function SetUpApplicationPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const setUp = useSetUpApplication();
  const [nameSuffix] = useState(randomNameSuffix);
  const [form, setForm] = useState<SetupFormState>(() => createInitialSetupForm(nameSuffix));
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateSetupForm(form) : {};
  const hidesUserOptions = isMachineToMachine(form);
  const failure = dialogFailure(setUp.error, 'Failed to create user directory');

  function update(changes: Partial<SetupFormState>): void {
    setForm((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.keys(validateSetupForm(form)).length > 0) return;
    setUp.mutate(toSetupInput(form), {
      onSuccess: ({ userPool, appClient }) => {
        notify({ type: 'success', content: `User pool ${userPool.name} created.` });
        navigate(applicationsPaths.quickSetupGuide(userPool.id, appClient.clientId));
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic="Set up resources for your application" />}>
            Set up resources for your application
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create user directory"
            isSubmitting={setUp.isPending}
            onCancel={() => navigate(cognitoPaths.userPools)}
          />
        }
      >
        <SpaceBetween size="l">
          <HowItWorks />
          <Container
            header={
              <Header variant="h2" description="Choose an application type and give it a name.">
                Define your application
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField
                label="Application type"
                // The console's four tiles fill the container's width
                stretch
                info={<InfoLink topic="Application type" />}
                description="Choose the type of application that you're developing. We will show example code for application like yours."
              >
                <Tiles
                  value={form.applicationType}
                  items={APPLICATION_TYPE_TILES}
                  columns={APPLICATION_TYPE_COLUMNS}
                  ariaLabel="Application type"
                  onChange={({ detail }) =>
                    setForm((current) =>
                      changeApplicationType(current, detail.value as ApplicationType, nameSuffix),
                    )
                  }
                />
              </FormField>
              <FormField
                label="Name your application"
                stretch
                info={<InfoLink topic="Name your application" />}
                constraintText={NAME_CONSTRAINT}
                errorText={errors.applicationName}
              >
                <Input
                  value={form.applicationName}
                  placeholder="Enter a name"
                  ariaLabel="Name your application"
                  onChange={({ detail }) => update({ applicationName: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          {!hidesUserOptions && <ConfigureOptions form={form} errors={errors} update={update} />}
          {!hidesUserOptions && <ReturnUrlSection form={form} errors={errors} update={update} />}
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}
