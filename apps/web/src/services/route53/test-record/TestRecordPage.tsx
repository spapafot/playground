import Alert from '@cloudscape-design/components/alert';
import Autosuggest from '@cloudscape-design/components/autosuggest';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../config';
import { LoadedZone } from '../components/LoadedZone';
import { toFullName, toSubdomain } from '../records/record-names';
import { RECORD_TYPE_DESCRIPTIONS, recordTypeLabel } from '../records/record-types';
import '../records/records-table.css';
import { route53Paths } from '../route53-paths';
import { useRecords, useTestRecord } from '../route53-queries';
import type { HostedZoneDetail, TestAnswer, TestQuery } from '../route53-types';
import {
  EMPTY_TEST,
  type TestFormErrors,
  type TestFormValues,
  toTestQuery,
  validateTest,
} from './test-record-form';

const TITLE = 'Test record';
const PRIVATE_ZONE_MESSAGE =
  'Route 53 cannot test the records of a private hosted zone. Only a VPC that is associated with it gets an answer.';
/** What the console calls the codes of an answer. */
const RESPONSE_CODES: Record<string, string> = {
  NOERROR: 'No Error',
  NXDOMAIN: 'NXDOMAIN - The name does not exist',
};
const TYPE_OPTIONS = RECORD_TYPE_DESCRIPTIONS.map(([type]) => ({
  value: type,
  label: recordTypeLabel(type),
}));

interface TestedRecord {
  subdomain: string;
  query: TestQuery;
  answer: TestAnswer;
}

function ResponseContainer({ zone, tested }: { zone: HostedZoneDetail; tested: TestedRecord }) {
  const { subdomain, query, answer } = tested;
  const isAnswered = answer.responseCode === 'NOERROR';
  return (
    <Container
      header={
        <Header variant="h2" description="Response from Route 53 based on the following options.">
          Response returned by Route 53
        </Header>
      }
      footer={
        <KeyValuePairs
          columns={1}
          items={[
            {
              label: 'DNS response code',
              value: (
                <StatusIndicator type={isAnswered ? 'success' : 'error'}>
                  {RESPONSE_CODES[answer.responseCode] ?? answer.responseCode}
                </StatusIndicator>
              ),
            },
            { label: 'Protocol', value: answer.protocol || EMPTY_VALUE },
            {
              label: 'Response returned by Route 53',
              value: (
                <div className="pg-r53-record-value">{answer.values.join('\n') || EMPTY_VALUE}</div>
              ),
            },
          ]}
        />
      }
    >
      <KeyValuePairs
        columns={1}
        items={[
          { label: 'Hosted zone', value: zone.name },
          { label: 'Record name', value: subdomain || EMPTY_VALUE },
          { label: 'Record type', value: query.recordType },
          ...(query.resolverIp ? [{ label: 'Resolver IP address', value: query.resolverIp }] : []),
          ...(query.clientSubnetIp
            ? [
                {
                  label: 'EDNS0 client subnet IP',
                  value: `${query.clientSubnetIp}${query.clientSubnetMask ? `/${query.clientSubnetMask}` : ''}`,
                },
              ]
            : []),
        ]}
      />
    </Container>
  );
}

interface FieldProps {
  values: TestFormValues;
  errors: TestFormErrors;
  onChange: (changes: Partial<TestFormValues>) => void;
}

function RecordFields({ zone, values, errors, onChange }: FieldProps & { zone: HostedZoneDetail }) {
  const { data: records = [] } = useRecords(zone.id);
  const subdomains = [...new Set(records.map(({ name }) => toSubdomain(name, zone)))]
    .filter((subdomain) => subdomain !== '')
    .sort();
  return (
    <Container header={<Header variant="h2">Record to test</Header>}>
      <SpaceBetween size="l">
        <KeyValuePairs columns={1} items={[{ label: 'Hosted zone', value: zone.name }]} />
        <FormField
          label={
            <>
              Record name - <i>optional</i>
            </>
          }
          info={<InfoLink topic="Record name - optional" />}
          description={`To check a record that has the same name as the hosted zone ${zone.name}, leave this field blank. To check the record for a subdomain, enter the subdomain name excluding the domain name.`}
          errorText={errors.subdomain}
          stretch
        >
          <Autosuggest
            value={values.subdomain}
            placeholder="www"
            options={subdomains.map((value) => ({ value }))}
            enteredTextLabel={(text) => `Use: "${text}"`}
            empty="No records found"
            onChange={({ detail }) => onChange({ subdomain: detail.value })}
          />
        </FormField>
        <FormField
          label="Record type"
          info={<InfoLink topic="Record type" />}
          description="The DNS type of the record determines the format of the value that Route 53 returns in response to DNS queries."
          stretch
        >
          <Select
            filteringType="auto"
            options={TYPE_OPTIONS}
            selectedOption={{ value: values.type, label: recordTypeLabel(values.type) }}
            onChange={({ detail }) =>
              onChange({ type: detail.selectedOption.value as TestFormValues['type'] })
            }
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

function QuerySettings({ values, errors, onChange }: FieldProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Simulate the response that Route 53 returns to a specific IP address. This is useful for testing geolocation and IP-based records. The emulator doesn't choose by the latency, distance or Availability Zone of the client."
        >
          Settings to simulate DNS queries - <i>optional</i>
        </Header>
      }
      footer={
        <ExpandableSection headerText="Additional configuration" variant="footer" defaultExpanded>
          <SpaceBetween size="l">
            <Box color="text-body-secondary" fontSize="body-s">
              If the resolver supports EDNS0, specify an IP address and subnet mask for the client.
            </Box>
            <FormField
              label="EDNS0 client subnet IP"
              info={<InfoLink topic="EDNS0 client subnet IP" />}
              description="The client subnet IP for an IP address in the applicable location. For example, 192.0.2.0."
              errorText={errors.clientSubnetIp}
              stretch
            >
              <Input
                value={values.clientSubnetIp}
                placeholder="192.0.2.0"
                onChange={({ detail }) => onChange({ clientSubnetIp: detail.value })}
              />
            </FormField>
            <FormField
              label={
                <>
                  Subnet mask - <i>optional</i>
                </>
              }
              info={<InfoLink topic="Subnet mask - optional" />}
              description={
                <>
                  If you specified a value for <b>EDNS0 client subnet IP</b>, optionally enter the
                  number of bits in the IP address that you want to include in the DNS requests. For
                  example, if you specify 192.0.2.44 for <b>EDNS0 client subnet IP</b> and 24 for{' '}
                  <b>Subnet mask</b>, this tool will simulate a request from 192.0.2.0/24. The
                  default value is 24 bits for IPv4 addresses and 64 bits for IPv6 addresses.
                </>
              }
              errorText={errors.clientSubnetMask}
              stretch
            >
              <Input
                type="number"
                inputMode="numeric"
                value={values.clientSubnetMask}
                placeholder="24"
                onChange={({ detail }) => onChange({ clientSubnetMask: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        </ExpandableSection>
      }
    >
      <FormField
        label="Resolver IP address"
        info={<InfoLink topic="Resolver IP address" />}
        description="The IP address that the tool uses to simulate the location of the DNS resolver that a client uses to make requests. If you omit this value and the client subnet IP, geolocation records answer with the default record."
        errorText={errors.resolverIp}
        stretch
      >
        <Input
          value={values.resolverIp}
          placeholder="192.0.2.25"
          onChange={({ detail }) => onChange({ resolverIp: detail.value })}
        />
      </FormField>
    </Container>
  );
}

function TestRecordForm({ zone }: { zone: HostedZoneDetail }) {
  const navigate = useNavigate();
  const testRecord = useTestRecord(zone.id);
  const [values, setValues] = useState<TestFormValues>(EMPTY_TEST);
  const [tested, setTested] = useState<TestedRecord | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const currentErrors = validateTest(values);
  const errors = hasSubmitted ? currentErrors : {};
  const failure = dialogFailure(testRecord.error, 'Failed to get a response');

  function change(changes: Partial<TestFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    // The old answer or its error would stand below a question that it doesn't belong to
    setTested(null);
    testRecord.reset();
    if (Object.keys(currentErrors).length > 0) return;
    const query = toTestQuery(values, toFullName(values.subdomain, zone));
    testRecord.mutate(query, {
      onSuccess: (answer) => setTested({ subdomain: values.subdomain.trim(), query, answer }),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        actions={
          <FormActions
            submitLabel="Get response"
            isSubmitting={testRecord.isPending}
            onCancel={() => navigate(route53Paths.hostedZone(zone.id))}
          />
        }
      >
        <SpaceBetween size="l">
          <RecordFields zone={zone} values={values} errors={errors} onChange={change} />
          <QuerySettings values={values} errors={errors} onChange={change} />
          {tested && <ResponseContainer zone={zone} tested={tested} />}
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function TestRecordPage() {
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic={TITLE} />}
          description="Test records to simulate the values that Route 53 returns in response to DNS queries. This tool displays the standard values that Route 53 provides based on the settings in the hosted zone. The tool doesn't send actual DNS queries."
        >
          {TITLE}
        </Header>
      }
    >
      <LoadedZone>
        {(zone) =>
          zone.isPrivate ? (
            <Alert type="info">{PRIVATE_ZONE_MESSAGE}</Alert>
          ) : (
            <TestRecordForm zone={zone} />
          )
        }
      </LoadedZone>
    </ContentLayout>
  );
}
