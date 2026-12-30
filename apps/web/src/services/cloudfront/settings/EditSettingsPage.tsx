import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CertificateActions } from '../../../components/CertificateActions';
import { CertificateSelect } from '../../../components/CertificateSelect';
import { InfoLink } from '../../../components/InfoLink';
import { cloudFrontApi } from '../cloudfront-api';
import { HTTP_VERSION_LABELS, PRICE_CLASS_LABELS } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { DistributionDetail, DistributionSettings } from '../cloudfront-types';
import { FormPage } from '../distribution/FormPage';
import { LoadedDistribution } from '../distribution/LoadedDistribution';
import { usePartForm } from '../distribution/use-part-form';
import {
  DEFAULT_SECURITY_POLICY,
  fromSettingsValues,
  reapplySettings,
  SECURITY_POLICIES,
  type SettingsErrors,
  type SettingsValues,
  toSettingsValues,
  validateSettings,
} from './settings-form';

const ON = 'on';
const OFF = 'off';

interface FieldsProps {
  values: SettingsValues;
  errors: SettingsErrors;
  onChange: (changes: Partial<SettingsValues>) => void;
}

function DomainFields({ values, errors, onChange }: FieldsProps) {
  const { aliases, certificateArn } = values;
  return (
    <SpaceBetween size="l">
      <FormField
        label={
          <span>
            Alternate domain name (CNAME) - <i>optional</i>
          </span>
        }
        info={<InfoLink topic="Alternate domain name (CNAME)" />}
        description="Add the custom domain names that you use in URLs for the files served by this distribution."
        stretch
      >
        <AttributeEditor
          items={aliases}
          addButtonText="Add item"
          removeButtonText="Remove"
          empty="No alternate domain names."
          onAddButtonClick={() => onChange({ aliases: [...aliases, ''] })}
          onRemoveButtonClick={({ detail }) =>
            onChange({ aliases: aliases.filter((_alias, index) => index !== detail.itemIndex) })
          }
          definition={[
            {
              label: 'Domain name',
              control: (alias, index) => (
                <Input
                  value={alias}
                  placeholder="www.example.com"
                  ariaLabel={`Alternate domain name ${index + 1}`}
                  onChange={({ detail }) =>
                    onChange({
                      aliases: aliases.map((other, position) =>
                        position === index ? detail.value : other,
                      ),
                    })
                  }
                />
              ),
              errorText: (_alias, index) => errors.aliases?.[index],
            },
          ]}
        />
      </FormField>
      <FormField
        label={
          <span>
            Custom SSL certificate - <i>optional</i>
          </span>
        }
        info={<InfoLink topic="Custom SSL certificate" />}
        description="Associate a certificate from AWS Certificate Manager."
        errorText={errors.certificateArn}
        secondaryControl={<CertificateActions />}
        stretch
      >
        <CertificateSelect
          ariaLabel="Custom SSL certificate"
          certificateArn={certificateArn}
          notIssuedReason="CloudFront takes only an issued certificate."
          onChange={(arn) => onChange({ certificateArn: arn })}
        />
      </FormField>
      {certificateArn !== null && (
        <Button formAction="none" onClick={() => onChange({ certificateArn: null })}>
          Remove certificate
        </Button>
      )}
    </SpaceBetween>
  );
}

function EditSettingsForm({ distribution }: { distribution: DistributionDetail }) {
  const { values, change, errors, pageProps } = usePartForm<
    DistributionSettings,
    SettingsValues,
    SettingsErrors
  >({
    distribution,
    findPart: (state) => state.settings,
    toValues: (settings) => toSettingsValues(settings ?? distribution.settings),
    toSettings: fromSettingsValues,
    validate: validateSettings,
    save: (settings, loaded) =>
      cloudFrontApi.updateSettings(distribution.id, { ...settings, loaded: loaded ?? settings }),
    label: 'distribution',
    nameOf: () => distribution.id,
    backPath: cloudFrontPaths.distribution(distribution.id),
    reapply: reapplySettings,
    describe: (shown) => ({
      Description: shown.description,
      'Default root object': shown.defaultRootObject,
      'Price class': PRICE_CLASS_LABELS[shown.priceClass] ?? shown.priceClass,
      'Supported HTTP versions': HTTP_VERSION_LABELS[fromSettingsValues(shown).httpVersion] ?? '',
      'Custom SSL certificate': shown.certificateArn ?? '',
      'Security policy': fromSettingsValues(shown).minimumProtocolVersion ?? '',
    }),
  });

  return (
    <FormPage
      title="Edit settings"
      info={<InfoLink topic="Edit settings" />}
      submitLabel="Save changes"
      {...pageProps}
    >
      <Container header={<Header variant="h2">General</Header>}>
        <SpaceBetween size="l">
          <FormField
            label={
              <span>
                Description - <i>optional</i>
              </span>
            }
            errorText={errors.description}
          >
            <Input
              value={values.description}
              onChange={({ detail }) => change({ description: detail.value })}
            />
          </FormField>
          <DomainFields values={values} errors={errors} onChange={change} />
          {values.certificateArn !== null && (
            <FormField
              label="Security policy"
              info={<InfoLink topic="Security policy" />}
              description="The oldest TLS version and the ciphers that viewers can use."
            >
              <Select
                selectedOption={{ value: values.minimumProtocolVersion ?? DEFAULT_SECURITY_POLICY }}
                options={SECURITY_POLICIES.map((value) => ({ value }))}
                onChange={({ detail }) =>
                  change({ minimumProtocolVersion: detail.selectedOption.value ?? null })
                }
              />
            </FormField>
          )}
          <FormField
            label="Supported HTTP versions"
            info={<InfoLink topic="Supported HTTP versions" />}
            description="Add support for additional HTTP versions. HTTP/1.0 and HTTP/1.1 are supported by default."
          >
            <SpaceBetween size="xs">
              <Checkbox
                checked={values.isHttp2Enabled}
                onChange={({ detail }) => change({ isHttp2Enabled: detail.checked })}
              >
                HTTP/2
              </Checkbox>
              <Checkbox
                checked={values.isHttp3Enabled}
                onChange={({ detail }) => change({ isHttp3Enabled: detail.checked })}
              >
                HTTP/3
              </Checkbox>
            </SpaceBetween>
          </FormField>
          <FormField
            label={
              <span>
                Default root object - <i>optional</i>
              </span>
            }
            description="The object (file name) to return when a viewer requests the root URL (/) instead of a specific object."
            errorText={errors.defaultRootObject}
          >
            <Input
              value={values.defaultRootObject}
              onChange={({ detail }) => change({ defaultRootObject: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Connectivity</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Price class"
            info={<InfoLink topic="Price class" />}
            description="Choose the price class associated with the maximum price that you want to pay."
          >
            <RadioGroup
              value={values.priceClass}
              items={Object.entries(PRICE_CLASS_LABELS).map(([value, label]) => ({ value, label }))}
              onChange={({ detail }) => change({ priceClass: detail.value })}
            />
          </FormField>
          <FormField label="IPv6" info={<InfoLink topic="IPv6" />}>
            <RadioGroup
              value={values.isIpv6Enabled ? ON : OFF}
              items={[
                { value: OFF, label: 'Off' },
                { value: ON, label: 'On' },
              ]}
              onChange={({ detail }) => change({ isIpv6Enabled: detail.value === ON })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
    </FormPage>
  );
}

export function EditSettingsPage() {
  return (
    <LoadedDistribution isForm>
      {(distribution) => <EditSettingsForm distribution={distribution} />}
    </LoadedDistribution>
  );
}
