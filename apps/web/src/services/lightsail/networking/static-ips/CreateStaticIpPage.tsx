import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { InfoLink } from '../../../../components/InfoLink';
import { useFormFlash } from '../../../../shell/use-form-flash';
import { firstFreeName } from '../../../../utils/first-free-name';
import { InstanceSelect } from '../../components/InstanceSelect';
import { canTakeStaticIp } from '../../instances/instances-format';
import { LocationSection } from '../../components/LocationSection';
import { resourceNameError } from '../../instances/create/create-instance-model';
import {
  useAllocateStaticIp,
  useAttachStaticIp,
  useStaticIps,
} from '../../instances/instances-queries';
import { lightsailPaths } from '../../lightsail-paths';
import { DEFAULT_STATIC_IP_PREFIX } from '../networking-format';
import { useSubmitOnce } from '../../components/use-submit-once';

const TITLE = 'Create a static IP';
const ATTACH_TITLE = 'Attach to an instance';

/**
 * "Create a static IP" (built without a capture): the Region-wide location, an optional
 * instance to attach it to, and the name. The console's form was not opened.
 */
export function CreateStaticIpPage() {
  const navigate = useNavigate();
  const flash = useFormFlash('lightsail-create-static-ip');
  const staticIps = useStaticIps();
  const allocate = useAllocateStaticIp();
  const submitOnce = useSubmitOnce(allocate);
  const attach = useAttachStaticIp();
  const [editedName, setEditedName] = useState<string | null>(null);
  const [shouldAttach, setShouldAttach] = useState(false);
  const [instanceName, setInstanceName] = useState<string | null>(null);
  const [isSubmitted, setSubmitted] = useState(false);

  const existingNames = (staticIps.data ?? []).map((staticIp) => staticIp.name);
  const staticIpName = editedName ?? firstFreeName(DEFAULT_STATIC_IP_PREFIX, existingNames);
  const trimmedName = staticIpName.trim();
  const nameError =
    resourceNameError(staticIpName, 'Enter a static IP name.') ??
    (existingNames.includes(trimmedName)
      ? `A static IP named ${trimmedName} already exists.`
      : null);
  const instanceError = shouldAttach && !instanceName ? 'Choose an instance.' : null;
  const isPending = allocate.isPending || attach.isPending;

  function openStaticIp(name: string, message: string): void {
    flash.reportSuccess(message);
    navigate(lightsailPaths.staticIp(name));
  }

  function submit(): void {
    setSubmitted(true);
    if (nameError || instanceError) return;
    submitOnce(trimmedName, {
      onSuccess: (staticIp) => {
        if (!shouldAttach || !instanceName) {
          openStaticIp(staticIp.name, `Created the static IP ${staticIp.name}.`);
          return;
        }
        attach.mutate(
          { staticIpName: staticIp.name, instanceName },
          {
            onSuccess: () =>
              openStaticIp(
                staticIp.name,
                `Created the static IP ${staticIp.name} and attached it to ${instanceName}.`,
              ),
            onError: (error) => {
              flash.reportFailure(error, `Created ${staticIp.name}, but failed to attach it`);
              navigate(lightsailPaths.staticIp(staticIp.name));
            },
          },
        );
      },
      onError: (error) =>
        flash.reportFailure(error, `Failed to create the static IP ${trimmedName}`),
    });
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="A static IP is a fixed, public IP address that you can attach to an instance. It stays the same when the instance stops and starts."
        >
          {TITLE}
        </Header>
      }
    >
      <Form
        actions={
          <DoubleClickGuard>
            <Button variant="primary" loading={isPending} onClick={submit}>
              Create
            </Button>
          </DoubleClickGuard>
        }
      >
        <SpaceBetween size="l">
          <LocationSection title="Static IP location" resourceLabel="static IP" />
          <Container
            header={
              <Header
                variant="h2"
                info={<InfoLink topic={ATTACH_TITLE} />}
                description="Once it is attached, the static IP replaces the instance's public IPv4 address. You can also attach it later."
              >
                {ATTACH_TITLE}
              </Header>
            }
          >
            <SpaceBetween size="m">
              <Checkbox
                checked={shouldAttach}
                onChange={({ detail }) => setShouldAttach(detail.checked)}
              >
                Attach this static IP to an instance
              </Checkbox>
              {shouldAttach && (
                <FormField label="Instance" errorText={isSubmitted ? instanceError : null}>
                  <InstanceSelect
                    value={instanceName}
                    onChange={setInstanceName}
                    filter={canTakeStaticIp}
                    invalid={isSubmitted && Boolean(instanceError)}
                  />
                </FormField>
              )}
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2" description="Your Lightsail resources must have unique names.">
                Identify your static IP
              </Header>
            }
          >
            <FormField
              label="Static IP name"
              constraintText="2 to 255 characters: letters, numbers, underscores and hyphens, starting and ending with a letter or number."
              errorText={isSubmitted ? nameError : null}
            >
              <Input
                value={staticIpName}
                onChange={({ detail }) => setEditedName(detail.value)}
                ariaLabel="Static IP name"
              />
            </FormField>
          </Container>
        </SpaceBetween>
      </Form>
    </ContentLayout>
  );
}
