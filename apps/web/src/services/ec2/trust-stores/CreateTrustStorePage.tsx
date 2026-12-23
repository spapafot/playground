import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { validateTags, type TagDraft } from '../../../utils/tags';
import { ec2Paths } from '../ec2-paths';
import { fromTagDrafts } from '../load-balancers/ElbTags';
import {
  LoadBalancerTagsSection,
  MAX_NAME_LENGTH,
  validateElbName,
} from '../load-balancers/LoadBalancerFormSections';
import {
  CreateS3BucketLink,
  EMPTY_PEM_OBJECT,
  type PemObjectDraft,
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
  const s3UriError = validateS3Uri(caBundle.s3Uri);
  const hasRevocationError = revocations.some(({ s3Uri }) => validateS3Uri(s3Uri));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (nameError || s3UriError || hasRevocationError || validateTags(tags).some(Boolean)) return;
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
        onError: (error) => reportError(error, 'Failed to create trust store'),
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
              <FormField
                label="Trust store name"
                controlId="trust-store-name"
                description="Name must be unique within each region and can't be changed after the trust store is created."
                constraintText={`A maximum of 32 alphanumeric characters including hyphens are allowed. The name must not begin or end with a hyphen. Count: ${name.length}/${MAX_NAME_LENGTH}`}
                errorText={hasSubmitted ? nameError : undefined}
              >
                <Input
                  controlId="trust-store-name"
                  placeholder="Enter trust store name"
                  value={name}
                  onChange={({ detail }) => setName(detail.value)}
                />
              </FormField>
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
                    s3UriError={hasSubmitted ? s3UriError : undefined}
                  />
                </SpaceBetween>
              </FormField>
            </SpaceBetween>
          </Container>
          <RevocationsSection
            revocations={revocations}
            onChange={setRevocations}
            showErrors={hasSubmitted}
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
