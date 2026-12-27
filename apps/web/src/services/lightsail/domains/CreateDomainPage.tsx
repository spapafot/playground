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
import { useFormFlash } from '../../../shell/use-form-flash';
import { type TagDraft, validateTags } from '../../../utils/tags';
import { toTagInputs } from '../components/lightsail-tags';
import { LightsailTagsField, OLDER_FORM_TAGS_DESCRIPTION } from '../components/LightsailTagsField';
import { lightsailPaths } from '../lightsail-paths';
import { domainNameError } from './domains-format';
import { useCreateDomain, useDomains } from './domains-queries';
import { useSubmitOnce } from '../components/use-submit-once';

const DOMAIN_TITLE = 'Specify a domain';

/**
 * "Create a DNS zone" (built without a capture, in the older forms' layout): the domain, tags
 * and one primary button. Registering a domain is left out.
 */
export function CreateDomainPage() {
  const navigate = useNavigate();
  const flash = useFormFlash('lightsail-create-domain');
  const domains = useDomains();
  const createDomain = useCreateDomain();
  const submitOnce = useSubmitOnce(createDomain);
  const [domainName, setDomainName] = useState('');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setSubmitted] = useState(false);

  const name = domainName.trim().toLowerCase();
  const isTaken = (domains.data ?? []).some((domain) => domain.name === name);
  const nameError =
    domainNameError(name) ?? (isTaken ? `A DNS zone for ${name} already exists.` : null);
  const tagErrors = validateTags(tags);

  function submit(): void {
    setSubmitted(true);
    if (nameError || tagErrors.some(Boolean)) return;
    submitOnce(
      { domainName: name, tags: toTagInputs(tags) },
      {
        onSuccess: (domain) => {
          flash.reportSuccess(`Created the DNS zone ${domain.name}.`);
          navigate(lightsailPaths.domain(domain.name));
        },
        onError: (error) => flash.reportFailure(error, `Failed to create the DNS zone ${name}`),
      },
    );
  }

  return (
    <ContentLayout header={<Header variant="h1">Create a DNS zone</Header>}>
      <Form
        actions={
          <DoubleClickGuard>
            <Button variant="primary" loading={createDomain.isPending} onClick={submit}>
              Create DNS zone
            </Button>
          </DoubleClickGuard>
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic={DOMAIN_TITLE} />}
                description="Enter a domain you registered elsewhere. Lightsail then holds the DNS records of the domain and its subdomains."
              >
                {DOMAIN_TITLE}
              </Header>
            }
          >
            <FormField
              label="Domain name"
              constraintText="For example example.com, without a subdomain. A DNS zone can be created once per domain."
              errorText={isSubmitted ? nameError : null}
            >
              <Input
                value={domainName}
                placeholder="example.com"
                onChange={({ detail }) => setDomainName(detail.value)}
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
    </ContentLayout>
  );
}
