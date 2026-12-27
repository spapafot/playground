import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFormFlash } from '../../../shell/use-form-flash';
import { type TagDraft, validateTags } from '../../../utils/tags';
import { toTagInputs } from '../components/lightsail-tags';
import { LightsailTagsField, OLDER_FORM_TAGS_DESCRIPTION } from '../components/LightsailTagsField';
import { lightsailPaths } from '../lightsail-paths';
import { useCertificates } from '../lightsail-queries';
import {
  certificateNameError,
  domainNameError,
  MAX_ALTERNATIVE_NAMES,
  nextCertificateName,
} from './domains-format';
import { useCreateCertificate } from './domains-queries';
import { useSubmitOnce } from '../components/use-submit-once';

const PRIMARY_TITLE = 'Primary domain';

interface AlternativeName {
  value: string;
}

function normalise(value: string): string {
  return value.trim().toLowerCase();
}

/** The errors of the alternative names, by row: invalid, or a repeat of an earlier domain. */
function alternativeNameErrors(primary: string, names: readonly string[]): (string | null)[] {
  return names.map((name, index) => {
    const domain = normalise(name);
    const error = domainNameError(domain);
    if (error) return error;
    const earlier = [primary, ...names.slice(0, index).map(normalise)];
    return earlier.includes(domain) ? 'This domain is already listed.' : null;
  });
}

function CreateCertificateForm({ existingNames }: { existingNames: readonly string[] }) {
  const navigate = useNavigate();
  const flash = useFormFlash('lightsail-create-certificate-form');
  const createCertificate = useCreateCertificate();
  const submitOnce = useSubmitOnce(createCertificate);
  const [primaryDomain, setPrimaryDomain] = useState('');
  const [alternatives, setAlternatives] = useState<AlternativeName[]>([]);
  const [certificateName, setCertificateName] = useState(() => nextCertificateName(existingNames));
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setSubmitted] = useState(false);

  const primary = normalise(primaryDomain);
  const primaryError = domainNameError(primary);
  const alternativeErrors = alternativeNameErrors(
    primary,
    alternatives.map((alternative) => alternative.value),
  );
  const nameError = certificateNameError(certificateName.trim(), existingNames);
  const tagErrors = validateTags(tags);

  function submit(): void {
    setSubmitted(true);
    if (primaryError || nameError || alternativeErrors.some(Boolean) || tagErrors.some(Boolean)) {
      return;
    }
    const name = certificateName.trim();
    submitOnce(
      {
        certificateName: name,
        domainName: primary,
        subjectAlternativeNames: alternatives.map((alternative) => normalise(alternative.value)),
        tags: toTagInputs(tags),
      },
      {
        onSuccess: () => {
          flash.reportSuccess(
            `Created the certificate ${name}. It is issued once its domains are validated.`,
          );
          navigate(lightsailPaths.certificates);
        },
        onError: (error) => flash.reportFailure(error, `Failed to create the certificate ${name}`),
      },
    );
  }

  return (
    <Form
      actions={
        <DoubleClickGuard>
          <Button variant="primary" loading={createCertificate.isPending} onClick={submit}>
            Create certificate
          </Button>
        </DoubleClickGuard>
      }
    >
      <SpaceBetween size="l">
        <Container
          header={
            <Header
              variant="h2"
              info={<InfoLink topic={PRIMARY_TITLE} />}
              description="The domain the certificate secures, such as www.example.com."
            >
              {PRIMARY_TITLE}
            </Header>
          }
        >
          <FormField
            label="Domain name"
            constraintText="Lower-case letters, numbers and hyphens, with dots between the parts. Lightsail does not support wildcard domains in a certificate."
            errorText={isSubmitted ? primaryError : null}
          >
            <Input
              value={primaryDomain}
              placeholder="www.example.com"
              onChange={({ detail }) => setPrimaryDomain(detail.value)}
            />
          </FormField>
        </Container>
        <Container
          header={
            <Header
              variant="h2"
              description="Other domains the same certificate secures, such as example.com next to www.example.com."
            >
              Alternative domain names - optional
            </Header>
          }
        >
          <AttributeEditor<AlternativeName>
            items={alternatives}
            addButtonText="Add domain name"
            removeButtonText="Remove"
            empty="No alternative domain names."
            additionalInfo={`You can add up to ${MAX_ALTERNATIVE_NAMES} alternative domain names.`}
            disableAddButton={alternatives.length >= MAX_ALTERNATIVE_NAMES}
            onAddButtonClick={() => setAlternatives((current) => [...current, { value: '' }])}
            onRemoveButtonClick={({ detail }) =>
              setAlternatives((current) =>
                current.filter((_alternative, index) => index !== detail.itemIndex),
              )
            }
            definition={[
              {
                label: 'Domain name',
                errorText: (_item, index) => (isSubmitted ? alternativeErrors[index] : null),
                control: (item, index) => (
                  <Input
                    value={item.value}
                    placeholder="example.com"
                    ariaLabel={`Alternative domain name ${index + 1}`}
                    onChange={({ detail }) =>
                      setAlternatives((current) =>
                        current.map((alternative, position) =>
                          position === index ? { value: detail.value } : alternative,
                        ),
                      )
                    }
                  />
                ),
              },
            ]}
          />
        </Container>
        <Container
          header={
            <Header variant="h2" description="Certificate names must be unique in the Region.">
              Identify your certificate
            </Header>
          }
        >
          <FormField
            label="Certificate name"
            constraintText="2 to 255 characters: letters, numbers, underscores and hyphens, starting and ending with a letter or number."
            errorText={isSubmitted ? nameError : null}
          >
            <Input
              value={certificateName}
              onChange={({ detail }) => setCertificateName(detail.value)}
            />
          </FormField>
        </Container>
        <LightsailTagsField
          title="Tagging options"
          description={OLDER_FORM_TAGS_DESCRIPTION}
          tags={tags}
          onChange={setTags}
          keyErrors={
            isSubmitted ? Object.fromEntries(tagErrors.map((error, index) => [index, error])) : {}
          }
        />
      </SpaceBetween>
    </Form>
  );
}

/**
 * "Create a certificate" (built without a capture): the primary domain, up to 9 alternative
 * domain names, the certificate name and tags, then one primary button.
 */
export function CreateCertificatePage() {
  const certificates = useCertificates();

  function renderContent() {
    if (certificates.error) {
      return (
        <ResourceErrorAlert
          error={certificates.error}
          resourceLabel="certificates"
          onRetry={() => void certificates.refetch()}
        />
      );
    }
    if (!certificates.data) return <LoadingState text="Loading certificates" />;
    return (
      <CreateCertificateForm
        existingNames={certificates.data.map((certificate) => certificate.name)}
      />
    );
  }

  return (
    <ContentLayout header={<Header variant="h1">Create a certificate</Header>}>
      {renderContent()}
    </ContentLayout>
  );
}
