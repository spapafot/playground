import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import type { WizardProps } from '@cloudscape-design/components/wizard';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { FormWizard } from '../../../components/FormWizard';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { iamPaths } from '../iam-paths';
import { POLICY_WIZARD_I18N } from '../policy-form/policy-form-model';
import { type MfaCodeValues, MfaCodeFields, validateMfaCodes } from './MfaCodeFields';
import { userCredentialsApi, type VirtualMfaDeviceSetup } from './user-credentials-api';
import { useCreateVirtualMfaDevice, useEnableMfaDevice } from './user-credentials-queries';

const STEP = { device: 0, setup: 1 } as const;
const SECURITY_CREDENTIALS_TAB = 'security-credentials';
const MAX_DEVICE_NAME_LENGTH = 64;
const DEVICE_NAME_PATTERN = /^[\w+=,.@-]+$/;
const HTTP_CONFLICT = 409;
const HTTP_FORBIDDEN = 403;
const AUTHENTICATOR_APP = 'authenticator-app';

export function validateDeviceName(deviceName: string): string | undefined {
  const name = deviceName.trim();
  if (!name) return 'Enter a device name.';
  if (name.length > MAX_DEVICE_NAME_LENGTH) {
    return `The device name can have up to ${MAX_DEVICE_NAME_LENGTH} characters.`;
  }
  if (!DEVICE_NAME_PATTERN.test(name)) return "Use alphanumeric and '+=,.@-_' characters.";
  return undefined;
}

function SetUpDevice({
  device,
  codes,
  codeErrors,
  onCodesChange,
}: {
  device: VirtualMfaDeviceSetup;
  codes: MfaCodeValues;
  codeErrors: { code1?: string; code2?: string };
  onCodesChange: (changes: Partial<MfaCodeValues>) => void;
}) {
  const [shown, setShown] = useState<'none' | 'qr' | 'secret'>('none');
  return (
    <Container header={<Header variant="h2">Authenticator app</Header>}>
      <SpaceBetween size="l">
        <Box>
          1. Install a compatible application such as Google Authenticator, Duo Mobile, or Authy app
          on your mobile device or computer.
        </Box>
        <SpaceBetween size="xs">
          <Box>
            2. Open your authenticator app, choose <b>Show QR code</b> on this page, then use the
            app to scan the code. Alternatively, you can type a secret key.
          </Box>
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="inline-link" onClick={() => setShown('qr')}>
              Show QR code
            </Button>
            <Button variant="inline-link" onClick={() => setShown('secret')}>
              Show secret key
            </Button>
          </SpaceBetween>
          {shown === 'qr' && (
            <img
              src={`data:image/png;base64,${device.qrCodePng}`}
              alt="QR code of the MFA device"
              width={200}
              height={200}
            />
          )}
          {shown === 'secret' && <CopyableValue label="Secret key" value={device.secretKey} />}
        </SpaceBetween>
        <SpaceBetween size="xs">
          <Box>3. Type two consecutive MFA codes below</Box>
          <MfaCodeFields values={codes} errors={codeErrors} onChange={onCodesChange} />
        </SpaceBetween>
      </SpaceBetween>
    </Container>
  );
}

/**
 * Assign MFA device (built without a capture): an authenticator app only. The device is created
 * when the user moves to step 2, and deleted again if the user leaves before it is assigned.
 */
export function AssignMfaDevicePage() {
  const { name: userName = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createDevice = useCreateVirtualMfaDevice();
  const enableDevice = useEnableMfaDevice(userName);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(STEP.device);
  const [deviceName, setDeviceName] = useState('');
  const [isNameSubmitted, setIsNameSubmitted] = useState(false);
  const [rejectedName, setRejectedName] = useState<{ name: string; message: string } | null>(null);
  const [device, setDevice] = useState<VirtualMfaDeviceSetup | null>(null);
  const [codes, setCodes] = useState<MfaCodeValues>({ code1: '', code2: '' });
  const [areCodesSubmitted, setAreCodesSubmitted] = useState(false);
  const [rejectedCodes, setRejectedCodes] = useState<string | null>(null);
  // An unassigned device would block its name, so it is deleted when the page is left
  const pendingSerial = useRef<string | null>(null);
  const userPath = iamPaths.user(userName, SECURITY_CREDENTIALS_TAB);

  useEffect(
    () => () => {
      if (pendingSerial.current) {
        void userCredentialsApi.deleteVirtualMfaDevice(pendingSerial.current).catch(() => {});
      }
    },
    [],
  );

  function discardDevice(): void {
    if (pendingSerial.current) {
      void userCredentialsApi.deleteVirtualMfaDevice(pendingSerial.current).catch(() => {});
      pendingSerial.current = null;
    }
    setDevice(null);
    setCodes({ code1: '', code2: '' });
    setAreCodesSubmitted(false);
  }

  const trimmedName = deviceName.trim();
  const nameError =
    rejectedName?.name === trimmedName
      ? rejectedName.message
      : isNameSubmitted
        ? validateDeviceName(deviceName)
        : undefined;
  const codeErrors = areCodesSubmitted ? validateMfaCodes(codes) : {};

  function goToSetup(): void {
    setIsNameSubmitted(true);
    if (validateDeviceName(deviceName) !== undefined) return;
    createDevice.mutate(trimmedName, {
      onSuccess: (created) => {
        pendingSerial.current = created.serialNumber;
        setDevice(created);
        setActiveStepIndex(STEP.setup);
      },
      onError: (error: ApiError) => {
        if (error.status === HTTP_CONFLICT) {
          setRejectedName({ name: trimmedName, message: error.message });
          return;
        }
        reportError(error, 'Failed to create the MFA device');
      },
    });
  }

  function navigateTo({ requestedStepIndex }: WizardProps.NavigateDetail): void {
    if (requestedStepIndex === STEP.setup) {
      goToSetup();
      return;
    }
    discardDevice();
    setActiveStepIndex(requestedStepIndex);
  }

  function submit(): void {
    if (!device) return;
    setAreCodesSubmitted(true);
    if (Object.keys(validateMfaCodes(codes)).length > 0) return;
    enableDevice.mutate(
      {
        serialNumber: device.serialNumber,
        authenticationCode1: codes.code1.trim(),
        authenticationCode2: codes.code2.trim(),
      },
      {
        onSuccess: () => {
          pendingSerial.current = null;
          notify({ type: 'success', content: `MFA device ${trimmedName} assigned.` });
          navigate(userPath);
        },
        onError: (error) => {
          if (error.status === HTTP_FORBIDDEN) {
            setRejectedCodes(error.message);
            return;
          }
          reportError(error, 'Failed to assign the MFA device');
        },
      },
    );
  }

  const steps: WizardProps.Step[] = [
    {
      title: 'Select MFA device',
      info: <InfoLink topic="Select MFA device" />,
      description: `Assign an MFA device to ${userName}.`,
      content: (
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">MFA device name</Header>}>
            <FormField
              label="Device name"
              description="Enter a meaningful name to identify this device."
              constraintText="Maximum 64 characters. Use alphanumeric and '+ = , . @ - _' characters."
              errorText={nameError}
            >
              <Input
                value={deviceName}
                ariaLabel="Device name"
                onChange={({ detail }) => setDeviceName(detail.value)}
              />
            </FormField>
          </Container>
          <Container header={<Header variant="h2">MFA device</Header>}>
            <Tiles
              value={AUTHENTICATOR_APP}
              ariaLabel="MFA device"
              items={[
                {
                  value: AUTHENTICATOR_APP,
                  label: 'Authenticator app',
                  description:
                    'Authenticate using a code generated by an app installed on your mobile device or computer.',
                },
              ]}
            />
          </Container>
        </SpaceBetween>
      ),
    },
    {
      title: 'Set up device',
      info: <InfoLink topic="Set up device" />,
      content: device && (
        <SetUpDevice
          device={device}
          codes={codes}
          codeErrors={{ ...codeErrors, code2: codeErrors.code2 ?? rejectedCodes ?? undefined }}
          onCodesChange={(changes) => {
            setRejectedCodes(null);
            setCodes((current) => ({ ...current, ...changes }));
          }}
        />
      ),
    },
  ];

  return (
    <FormWizard
      steps={steps}
      activeStepIndex={activeStepIndex}
      i18nStrings={POLICY_WIZARD_I18N}
      submitButtonText="Add MFA"
      firstSavingStepIndex={STEP.device}
      isLoadingNextStep={createDevice.isPending || enableDevice.isPending}
      onNavigate={({ detail }) => navigateTo(detail)}
      onCancel={() => {
        discardDevice();
        navigate(userPath);
      }}
      onSubmit={submit}
    />
  );
}
