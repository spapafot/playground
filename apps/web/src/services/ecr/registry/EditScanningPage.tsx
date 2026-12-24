import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ecrPaths } from '../ecr-paths';
import { MATCH_ALL_FILTER, toFilterList, type FilterList } from './filter-list';
import { FilterListField } from './FilterListField';
import {
  registryKeys,
  useRegistryScanning,
  useSaveRegistryScanning,
  type RegistryScanning,
  type ScanType,
} from './registry-queries';
import {
  matchesAll,
  rebaseScanningForm,
  SCAN_FILTER_RULES,
  toScanning,
  toScanningFormValues,
  validateScanningForm,
} from './scanning-form-model';

interface ScanFrequencyFieldsProps {
  /** "Continuous scan" or "Scan on push". */
  title: string;
  allLabel: string;
  description: string;
  value: FilterList;
  error: string | null;
  onChange: (value: FilterList) => void;
}

function ScanFrequencyFields({
  title,
  allLabel,
  description,
  value,
  error,
  onChange,
}: ScanFrequencyFieldsProps) {
  const isAll = matchesAll(value);
  return (
    <Container
      header={
        <Header variant="h2" description={description}>
          {title}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Checkbox
          checked={isAll}
          onChange={({ detail }) =>
            onChange(toFilterList(detail.checked ? [MATCH_ALL_FILTER] : []))
          }
        >
          {allLabel}
        </Checkbox>
        {!isAll && (
          <FilterListField
            label={`${title} filters`}
            description="Only repositories whose name matches a filter are scanned this way."
            constraintText="Use * for zero or more characters, such as prod/* or *web*. The emulator matches a filter without a wildcard only to that exact name, where AWS matches every name that contains it."
            value={value}
            rules={SCAN_FILTER_RULES}
            submitError={error}
            onChange={onChange}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

function ManualScanAlert({ filters, isKept }: { filters: readonly string[]; isKept: boolean }) {
  const list = filters.join(', ');
  return isKept ? (
    <Alert type="info">
      The registry also has filters for manual scans: {list}. This form cannot change them, and
      saving keeps them.
    </Alert>
  ) : (
    <Alert type="warning">
      The registry also has filters for manual scans: {list}. Enhanced scanning has no manual scans,
      so saving removes them.
    </Alert>
  );
}

function EditScanningForm({ scanning }: { scanning: RegistryScanning }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const saveScanning = useSaveRegistryScanning();
  const {
    state: loaded,
    hasChanged,
    reloadAfter,
  } = useLoadedState(registryKeys.scanning, scanning);
  const [values, setValues] = useState(() => toScanningFormValues(scanning));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateScanningForm(values);
  const isEnhanced = values.scanType === 'ENHANCED';

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (errors.continuous || errors.onPush) return;
    const input = { ...toScanning(values), loaded };
    saveScanning.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: 'Successfully updated the scanning configuration.' });
        navigate(ecrPaths.featuresSettings);
      },
      onError: (error) => {
        const isReloaded = reloadAfter(error, (newScanning) =>
          setValues((current) => rebaseScanningForm(current, loaded, newScanning)),
        );
        if (!isReloaded) reportError(error, 'Failed to update scanning configuration');
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit scanning configuration</Header>}
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={saveScanning.isPending}
            onCancel={() => navigate(ecrPaths.featuresSettings)}
          />
        }
      >
        <SpaceBetween size="l">
          <Alert type="info">
            The emulator has no vulnerability data, so a scan of either type never finds anything.
          </Alert>
          {loaded.manualScanFilters.length > 0 && (
            <ManualScanAlert filters={loaded.manualScanFilters} isKept={!isEnhanced} />
          )}
          <Container header={<Header variant="h2">Scan type</Header>}>
            <RadioGroup
              ariaLabel="Scan type"
              value={values.scanType}
              onChange={({ detail }) =>
                setValues((current) => ({ ...current, scanType: detail.value as ScanType }))
              }
              items={[
                {
                  value: 'BASIC',
                  label: 'Basic scanning',
                  description:
                    'Scans the operating system packages of an image on push or when you start a scan.',
                },
                {
                  value: 'ENHANCED',
                  label: 'Enhanced scanning',
                  description:
                    'Also covers programming language packages, on push or continuously. On AWS this uses Amazon Inspector, which is charged separately.',
                },
              ]}
            />
          </Container>
          {isEnhanced && (
            <ScanFrequencyFields
              title="Continuous scan"
              allLabel="Continuously scan all repositories"
              description="Scans images on push and again when new vulnerabilities become known."
              value={values.continuous}
              error={hasSubmitted ? errors.continuous : null}
              onChange={(continuous) => setValues((current) => ({ ...current, continuous }))}
            />
          )}
          <ScanFrequencyFields
            title="Scan on push"
            allLabel="Scan on push all repositories"
            description={
              isEnhanced
                ? 'Scans images on push. Other repositories are not scanned.'
                : 'Scans images on push. In other repositories each scan is started by hand.'
            }
            value={values.onPush}
            error={hasSubmitted ? errors.onPush : null}
            onChange={(onPush) => setValues((current) => ({ ...current, onPush }))}
          />
          {hasChanged && (
            <ChangedElsewhereAlert setting="The scanning configuration">
              The form now holds your changes on top of the new configuration. Check them and save
              again.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Edit scanning configuration, built without a capture. */
export function EditScanningPage() {
  const { data: scanning, error, refetch, isFetchedAfterMount } = useRegistryScanning();
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="scanning configuration"
        onRetry={() => void refetch()}
      />
    );
  }
  // The page before can have loaded it a while ago, and the form keeps what it starts with
  if (!scanning || !isFetchedAfterMount)
    return <LoadingState text="Loading scanning configuration" />;
  return <EditScanningForm scanning={scanning} />;
}
