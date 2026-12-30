import Alert from '@cloudscape-design/components/alert';
import AttributeEditor, {
  type AttributeEditorProps,
} from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { type FormEvent, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { useFormFlash } from '../../../shell/use-form-flash';
import { type TagDraft, toTagMap, validateTags } from '../../../utils/tags';
import { acmPaths } from '../acm-paths';
import { useRequestCertificate } from '../acm-queries';
import type { RequestKeyAlgorithm } from '../acm-types';
import { TagsContainer } from '../TagsContainer';
import { MAX_DOMAIN_NAMES, validateDomainNames } from './domain-names';

const EXPORT_ITEMS = [
  {
    value: 'DISABLED',
    label: 'Disable export',
    description:
      'Use this certificate only with integrated AWS services. The private key for this certificate will be disallowed for exporting from AWS.',
  },
  {
    value: 'ENABLED',
    label: 'Enable export',
    description:
      'Export this certificate and private key for use with any TLS workflow. Playground has no export action: once the certificate is issued, run "aws acm export-certificate" against the emulator.',
  },
];

const VALIDATION_ITEMS = [
  {
    value: 'DNS',
    label: 'DNS validation',
    description:
      'Choose this option if you are authorized to modify the DNS configuration for the domains in your certificate request.',
  },
];

const KEY_ALGORITHM_ITEMS: Array<{
  value: RequestKeyAlgorithm;
  label: string;
  description: string;
}> = [
  {
    value: 'RSA_2048',
    label: 'RSA 2048',
    description: 'RSA is the most widely used key type.',
  },
  {
    value: 'EC_prime256v1',
    label: 'ECDSA P 256',
    description: 'Equivalent in cryptographic strength to RSA 3072.',
  },
  {
    value: 'EC_secp384r1',
    label: 'ECDSA P 384',
    description: 'Equivalent in cryptographic strength to RSA 7680.',
  },
];

interface DomainNameRow {
  name: string;
}

export function RequestCertificatePage() {
  const navigate = useNavigate();
  const flash = useFormFlash('acm-request-certificate-page');
  const requestCertificate = useRequestCertificate();
  const formRef = useRef<HTMLFormElement>(null);
  const namesRef = useRef<AttributeEditorProps.Ref>(null);
  const [rows, setRows] = useState<DomainNameRow[]>([{ name: '' }]);
  const [exportOption, setExportOption] = useState('DISABLED');
  const [keyAlgorithm, setKeyAlgorithm] = useState<RequestKeyAlgorithm>('RSA_2048');
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const nameErrors = validateDomainNames(rows.map(({ name }) => name));
  const tagErrors = validateTags(tags);

  function removeName(removedIndex: number): void {
    const remaining = rows.filter((_row, index) => index !== removedIndex);
    setRows(remaining);
    // The focused button is gone when it was in the last row, or when one name is left
    if (remaining.length === 1) namesRef.current?.focusAddButton();
    else if (removedIndex === remaining.length) {
      namesRef.current?.focusRemoveButton(removedIndex - 1);
    }
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if ([...nameErrors, ...tagErrors].some(Boolean)) {
      if (formRef.current) focusInvalidField(formRef.current);
      return;
    }
    requestCertificate.mutate(
      {
        domainNames: rows.map(({ name }) => name.trim()),
        keyAlgorithm,
        allowsExport: exportOption === 'ENABLED',
        tags: toTagMap(tags),
      },
      {
        onSuccess: ({ id }) => {
          flash.reportSuccess(`Successfully requested certificate with ID ${id}.`);
          navigate(acmPaths.certificate(id));
        },
        onError: (error) => flash.reportFailure(error, 'Failed to request the certificate'),
      },
    );
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Request public certificate</Header>}
        actions={
          <FormActions
            submitLabel="Request"
            isSubmitting={requestCertificate.isPending}
            onCancel={() => navigate(acmPaths.certificates)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                description="Provide one or more domain names for your certificate."
              >
                Domain names
              </Header>
            }
          >
            <AttributeEditor
              ref={namesRef}
              items={rows}
              addButtonText="Add another name to this certificate"
              removeButtonText="Remove"
              removeButtonAriaLabel={({ name }) => `Remove ${name.trim() || 'the empty name'}`}
              isItemRemovable={() => rows.length > 1}
              disableAddButton={rows.length >= MAX_DOMAIN_NAMES}
              additionalInfo={`You can add additional names to this certificate. For example, if you're requesting a certificate for "www.example.com", you might want to add the name "example.com" so that customers can reach your site by either name.`}
              definition={[
                {
                  label: 'Fully qualified domain name',
                  info: <InfoLink topic="Fully qualified domain name" />,
                  control: ({ name }, index) => (
                    <Input
                      value={name}
                      spellcheck={false}
                      disableBrowserAutocorrect
                      onChange={({ detail }) =>
                        setRows(
                          rows.map((row, rowIndex) =>
                            rowIndex === index ? { name: detail.value } : row,
                          ),
                        )
                      }
                    />
                  ),
                  errorText: (_row, index) => (hasSubmitted ? nameErrors[index] : undefined),
                },
              ]}
              onAddButtonClick={() => setRows([...rows, { name: '' }])}
              onRemoveButtonClick={({ detail }) => removeName(detail.itemIndex)}
            />
          </Container>
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Allow export" />}>
                Allow export
              </Header>
            }
          >
            <Tiles
              ariaLabel="Allow export"
              columns={2}
              value={exportOption}
              items={EXPORT_ITEMS}
              onChange={({ detail }) => setExportOption(detail.value)}
            />
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic="Validation method" />}
                description="Select a method for validating domain ownership."
              >
                Validation method
              </Header>
            }
          >
            <SpaceBetween size="m">
              <RadioGroup ariaLabel="Validation method" value="DNS" items={VALIDATION_ITEMS} />
              <Alert type="info" header="The emulator looks only at its own DNS">
                It issues the certificate once the domain is registered in its Route 53 Domains and
                the CNAME records are in the public hosted zone that answers for the domain.
                Playground creates the records, but it can&apos;t register a domain: use the AWS CLI
                for that. The DNS of the internet plays no part. For a certificate that works at
                once,{' '}
                <RouterLink href={acmPaths.importCertificate}>import a self-signed one</RouterLink>.
              </Alert>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic="Key algorithm" />}
                description="Select an encryption algorithm. Some algorithms may not be supported by all AWS services."
              >
                Key algorithm
              </Header>
            }
          >
            <RadioGroup
              ariaLabel="Key algorithm"
              value={keyAlgorithm}
              items={KEY_ALGORITHM_ITEMS}
              onChange={({ detail }) => setKeyAlgorithm(detail.value as RequestKeyAlgorithm)}
            />
          </Container>
          <TagsContainer tags={tags} keyErrors={hasSubmitted ? tagErrors : []} onChange={setTags} />
        </SpaceBetween>
      </Form>
    </form>
  );
}
