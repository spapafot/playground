import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Multiselect from '@cloudscape-design/components/multiselect';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { toCountryOption } from '../../waf/rules/countries';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { DistributionDetail, GeoRestriction } from '../cloudfront-types';
import { LoadedDistribution } from '../distribution/LoadedDistribution';
import { usePartForm } from '../distribution/use-part-form';
import { FormPage } from '../forms/FormPage';
import {
  COUNTRY_OPTIONS,
  describeGeoRestriction,
  fromGeoValues,
  type GeoRestrictionErrors,
  reapplyGeoRestriction,
  RESTRICTION_LABELS,
  toGeoValues,
  validateGeoRestriction,
} from './geo-restriction-form';
import { updateGeoRestriction } from './security-queries';

function EditGeoRestrictionForm({ distribution }: { distribution: DistributionDetail }) {
  const { values, change, errors, pageProps } = usePartForm<
    GeoRestriction,
    GeoRestriction,
    GeoRestrictionErrors
  >({
    distribution,
    findPart: ({ geoRestriction }) => geoRestriction,
    toValues: toGeoValues,
    toSettings: fromGeoValues,
    validate: validateGeoRestriction,
    save: (settings, loaded) =>
      updateGeoRestriction(distribution.id, { ...settings, loaded: loaded ?? settings }),
    label: 'geographic restriction',
    nameOf: () => `of ${distribution.name ?? distribution.id}`,
    backPath: cloudFrontPaths.distribution(distribution.id, 'security'),
    reapply: reapplyGeoRestriction,
    describe: describeGeoRestriction,
  });
  return (
    <FormPage
      title="Edit geographic restrictions"
      info={<InfoLink topic="CloudFront geographic restrictions" />}
      submitLabel="Save changes"
      {...pageProps}
    >
      <Container>
        <SpaceBetween size="l">
          <FormField label="Restriction type">
            <RadioGroup
              value={values.type}
              items={[
                { value: 'none', label: RESTRICTION_LABELS.none },
                {
                  value: 'whitelist',
                  label: RESTRICTION_LABELS.whitelist,
                  description: 'Only viewers in the chosen countries get the content.',
                },
                {
                  value: 'blacklist',
                  label: RESTRICTION_LABELS.blacklist,
                  description: 'Viewers in the chosen countries get the answer 403.',
                },
              ]}
              onChange={({ detail }) => change({ type: detail.value as GeoRestriction['type'] })}
            />
          </FormField>
          {values.type !== 'none' && (
            <FormField
              label="Countries"
              description="The emulator counts requests from this computer as coming from the United States."
              errorText={errors.countries}
            >
              <Multiselect
                options={COUNTRY_OPTIONS}
                selectedOptions={values.countries.map(toCountryOption)}
                placeholder="Select countries"
                filteringType="auto"
                filteringAriaLabel="Find countries"
                deselectAriaLabel={({ label }) => `Remove ${label}`}
                empty="No matches"
                onChange={({ detail }) =>
                  change({ countries: detail.selectedOptions.map(({ value = '' }) => value) })
                }
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
    </FormPage>
  );
}

/** Built without a capture. */
export function EditGeoRestrictionPage() {
  return (
    <LoadedDistribution isForm>
      {(distribution) => <EditGeoRestrictionForm distribution={distribution} />}
    </LoadedDistribution>
  );
}
