import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { TagsEditor } from '../../../../components/TagsEditor';
import { validateTags } from '../../../../utils/tags';
import { NAME_CONSTRAINT, validateIdentityPoolName } from '../identity-pool-name';
import type { CreateIdentityPoolValues } from './create-identity-pool-form';

export const BASIC_FLOW_DESCRIPTION =
  'Activate the classic authentication flow if your app relies on separate API requests to retrieve an identity token, and then to assume a role using that token. When you activate the classic flow, you can still use the recommended enhanced flow.';

export function BasicFlowField({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <SpaceBetween size="m">
      <FormField label="Basic authentication">
        <Checkbox checked={checked} onChange={({ detail }) => onChange(detail.checked)}>
          Activate basic flow
        </Checkbox>
      </FormField>
      <Alert type="info">
        Basic (classic) authentication replaces identity pool role-based access control. The basic
        authentication flow delegates the logic of IAM role selection to your application. This can
        lead to unintended access to resources in your AWS account.{' '}
        <Link
          external
          href="https://docs.aws.amazon.com/cognito/latest/developerguide/authentication-flow.html"
        >
          Learn more
        </Link>
      </Alert>
    </SpaceBetween>
  );
}

interface PropertiesStepProps {
  values: CreateIdentityPoolValues;
  showErrors: boolean;
  onChange: (changes: Partial<CreateIdentityPoolValues>) => void;
}

export function PropertiesStep({ values, showErrors, onChange }: PropertiesStepProps) {
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header variant="h2" description="Create a friendly name for your identity pool.">
            Identity pool name
          </Header>
        }
      >
        <FormField
          label="Name"
          constraintText={NAME_CONSTRAINT}
          errorText={showErrors ? validateIdentityPoolName(values.name) : undefined}
          stretch
        >
          <Input
            value={values.name}
            placeholder="Enter a name"
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Basic (classic) authentication" />}
            description={BASIC_FLOW_DESCRIPTION}
          >
            Basic (classic) authentication
          </Header>
        }
      >
        <BasicFlowField
          checked={values.allowClassicFlow}
          onChange={(allowClassicFlow) => onChange({ allowClassicFlow })}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            counter={`(${values.tags.length})`}
            info={<InfoLink topic="Tags" />}
            description="Tags are key-value pairs you can add to AWS resources to help identify, organize, or search for resources. Choose any tags you want to associate with this identity pool."
          >
            Tags - <i>optional</i>
          </Header>
        }
      >
        <TagsEditor
          tags={values.tags}
          keyErrors={showErrors ? validateTags(values.tags) : []}
          empty="No tags associated with this identity pool."
          additionalInfo={(remaining) =>
            `You can add up to ${remaining} more ${remaining === 1 ? 'tag' : 'tags'}.`
          }
          onChange={(tags) => onChange({ tags })}
        />
      </Container>
    </SpaceBetween>
  );
}
