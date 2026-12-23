import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { type TagDraft } from '../../../utils/tags';
import { focusInvalidField } from '../components/focus-invalid-field';
import { ec2Paths } from '../ec2-paths';
import { ElbNameField, isNameTaken, takenNameError } from '../load-balancers/ElbNameField';
import { fromTagDrafts } from '../load-balancers/ElbTags';
import {
  LoadBalancerTagsSection,
  MAX_NAME_LENGTH,
  validateElbName,
} from '../load-balancers/LoadBalancerFormSections';
import { validatePlainTags } from '../shared/plain-tags';
import {
  CreateS3BucketLink,
  EMPTY_PEM_OBJECT,
  isFileRefused,
  type PemObjectDraft,
  pemObjectErrors,
  PemObjectFields,
  RevocationsSection,
  toPemObjectInput,
  validateS3Uri,
} from './PemObjectFields';
import { trustStoresApi, type CreateTrustStoreInput } from './trust-stores-api';
import { useTrustStoreMutation } from './trust-stores-queries';

export function CreateTrustStorePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [name, setName] = useState('');
  const [caBundle, setCaBundle] = useState(EMPTY_PEM_OBJECT);
  const [revocations, setRevocations] = useState<PemObjectDraft[]>([]);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const create = useTrustStoreMutation((input: CreateTrustStoreInput) =>
    trustStoresApi.createTrustStore(input),
  );
  const nameError = validateElbName(name, 'trust store');
  const hasFileError = [caBundle, ...revocations].some(({ s3Uri }) => validateS3Uri(s3Uri));

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = event.currentTarget;
    setHasSubmitted(true);
    if (nameError || hasFileError || validatePlainTags(tags).some(Boolean)) return;
    create.mutate(
      {
        name,
        ...toPemObjectInput(caBundle),
        revocations: revocations.map(toPemObjectInput),
        tags: fromTagDrafts(tags),
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created trust store: ${name}` });
          navigate(ec2Paths.trustStore(name));
        },
        onError: (error) => {
          if (isNameTaken(error)) return;
          if (isFileRefused(error)) focusInvalidField(form);
          else reportError(error, 'Failed to create trust store');
        },
      },
    );
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create trust store" />}
            description="A trust store contains certificates and certificate authorities that you trust to identify clients. Certificate revocation lists can be added to trust stores."
          >
            Create trust store
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create trust store"
            isSubmitting={create.isPending}
            onCancel={() => navigate(ec2Paths.trustStores)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Trust store configuration</Header>}>
            <SpaceBetween size="l">
              <ElbNameField
                label="Trust store name"
                controlId="trust-store-name"
                description="Name must be unique within each region and can't be changed after the trust store is created."
                constraintText={`A maximum of 32 alphanumeric characters including hyphens are allowed. The name must not begin or end with a hyphen. Count: ${name.length}/${MAX_NAME_LENGTH}`}
                placeholder="Enter trust store name"
                value={name}
                onChange={setName}
                errorText={hasSubmitted ? nameError : undefined}
                takenError={takenNameError(create, name)}
              />
              <FormField
                label="Certificate authority bundle"
                description="Choose the location where your certificate authority (CA) PEM formatted file is currently stored. The ELB service will get the file once. This URI isn't saved in the trust store configuration."
                stretch
              >
                <SpaceBetween size="l">
                  <CreateS3BucketLink />
                  <PemObjectFields
                    value={caBundle}
                    onChange={setCaBundle}
                    errors={
                      hasSubmitted
                        ? pemObjectErrors(caBundle, { error: create.error, sent: create.variables })
                        : {}
                    }
                  />
                </SpaceBetween>
              </FormField>
            </SpaceBetween>
          </Container>
          <RevocationsSection
            revocations={revocations}
            onChange={setRevocations}
            errors={
              hasSubmitted
                ? revocations.map((revocation, index) =>
                    pemObjectErrors(revocation, {
                      error: create.error,
                      sent: create.variables?.revocations[index],
                      path: `revocations.${index}.`,
                    }),
                  )
                : []
            }
          />
          <LoadBalancerTagsSection
            title="Trust store tags"
            description="Tags can help you manage, identify, organize, search for and filter resources."
            empty="No tags associated with this resource."
            tags={tags}
            onChange={setTags}
            showErrors={hasSubmitted}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}
