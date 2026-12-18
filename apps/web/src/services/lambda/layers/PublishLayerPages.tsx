import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  EMPTY_PACKAGE,
  toPackageSource,
  validatePackage,
  type PackageOrigin,
} from '../components/package-source';
import { PackageField } from '../components/PackageField';
import { RUNTIME_OPTIONS } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { usePublishLayer } from './layers-api';

const LAYER_NAME_PATTERN = /^[A-Za-z0-9_-]{1,140}$/;
const MAX_COMPATIBLE_RUNTIMES = 15;
const ARCHITECTURES = ['x86_64', 'arm64'];

function OptionalLabel({ children }: { children: ReactNode }) {
  return (
    <span>
      {children} - <i>optional</i>
    </span>
  );
}

/** Create layer, or Create version when the layer is given. */
function PublishLayerForm({ existingLayer }: { existingLayer?: string }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const isNewLayer = existingLayer === undefined;
  const publishLayer = usePublishLayer(isNewLayer);
  const [layerName, setLayerName] = useState(existingLayer ?? '');
  const [description, setDescription] = useState('');
  const [licenseInfo, setLicenseInfo] = useState('');
  const [draft, setDraft] = useState(EMPTY_PACKAGE);
  const [runtimes, setRuntimes] = useState<readonly MultiselectProps.Option[]>([]);
  const [architectures, setArchitectures] = useState<string[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const packageError = validatePackage(draft);
  const isNameValid = LAYER_NAME_PATTERN.test(layerName);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setIsSubmitted(true);
    if (packageError || !isNameValid) return;
    const content = await toPackageSource(draft);
    publishLayer.mutate(
      {
        layerName,
        description,
        licenseInfo,
        compatibleRuntimes: runtimes.map((option) => option.value ?? ''),
        compatibleArchitectures: architectures,
        content,
      },
      {
        onSuccess: ({ version }) => {
          notify({
            type: 'success',
            content: `Successfully created layer ${layerName} version ${version}.`,
          });
          navigate(lambdaPaths.layerVersion(layerName, version));
        },
        onError: (error) => reportError(error, `Failed to create layer ${layerName}`),
      },
    );
  }

  return (
    <form onSubmit={(event) => void submit(event)}>
      <Form
        header={<Header variant="h1">{isNewLayer ? 'Create layer' : 'Create version'}</Header>}
        actions={
          <FormActions
            submitLabel="Create"
            isSubmitting={publishLayer.isPending}
            onCancel={() =>
              navigate(existingLayer ? lambdaPaths.layer(existingLayer) : lambdaPaths.layers)
            }
          />
        }
      >
        <Container
          header={
            <Header variant="h2">
              {isNewLayer ? 'Layer configuration' : 'Layer version configuration'}
            </Header>
          }
        >
          <SpaceBetween size="l">
            {isNewLayer && (
              <FormField
                label="Name"
                errorText={
                  isSubmitted && !isNameValid
                    ? 'Enter a name of up to 140 letters, numbers, hyphens and underscores.'
                    : undefined
                }
              >
                <Input
                  value={layerName}
                  ariaLabel="Name"
                  onChange={({ detail }) => setLayerName(detail.value)}
                />
              </FormField>
            )}
            <FormField label={<OptionalLabel>Description</OptionalLabel>}>
              <Input
                value={description}
                ariaLabel="Description"
                onChange={({ detail }) => setDescription(detail.value)}
              />
            </FormField>
            <RadioGroup
              ariaLabel="Layer code"
              value={draft.origin}
              onChange={({ detail }) =>
                setDraft({ ...draft, origin: detail.value as PackageOrigin })
              }
              items={[
                { value: 'zip', label: 'Upload a .zip file' },
                { value: 's3', label: 'Upload a file from Amazon S3' },
              ]}
            />
            <PackageField
              value={draft}
              onChange={setDraft}
              errorText={isSubmitted ? packageError : undefined}
            />
            <Alert type="info">
              Lambda unpacks the layer under /opt. Put Node.js packages in nodejs/node_modules and
              Python packages in python, so that your function finds them.
            </Alert>
            <FormField
              label={<OptionalLabel>Compatible architectures</OptionalLabel>}
              description="Choose the compatible instruction set architectures for your layer."
            >
              <SpaceBetween direction="horizontal" size="l">
                {ARCHITECTURES.map((architecture) => (
                  <Checkbox
                    key={architecture}
                    checked={architectures.includes(architecture)}
                    onChange={({ detail }) =>
                      setArchitectures((current) =>
                        detail.checked
                          ? [...current, architecture]
                          : current.filter((item) => item !== architecture),
                      )
                    }
                  >
                    {architecture}
                  </Checkbox>
                ))}
              </SpaceBetween>
            </FormField>
            <FormField
              label={<OptionalLabel>Compatible runtimes</OptionalLabel>}
              description={`Choose up to ${MAX_COMPATIBLE_RUNTIMES} runtimes.`}
            >
              <Multiselect
                selectedOptions={runtimes}
                options={RUNTIME_OPTIONS}
                placeholder="Runtimes"
                ariaLabel="Compatible runtimes"
                deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
                onChange={({ detail }) =>
                  setRuntimes(detail.selectedOptions.slice(0, MAX_COMPATIBLE_RUNTIMES))
                }
              />
            </FormField>
            <FormField label={<OptionalLabel>License</OptionalLabel>}>
              <Input
                value={licenseInfo}
                ariaLabel="License"
                onChange={({ detail }) => setLicenseInfo(detail.value)}
              />
            </FormField>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

export function CreateLayerPage() {
  return <PublishLayerForm />;
}

export function CreateLayerVersionPage() {
  const { layer = '' } = useParams();
  return <PublishLayerForm existingLayer={layer} />;
}
