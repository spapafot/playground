import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Textarea from '@cloudscape-design/components/textarea';
import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { useNotifications } from '../../../shell/notifications';
import { useEc2Collection } from '../../ec2/components/use-ec2-collection';
import { LoadedZone } from '../components/LoadedZone';
import { compareRows, type RecordRow, toRecordRows } from '../records/record-rows';
import '../records/records-table.css';
import { route53Paths } from '../route53-paths';
import { useCreateRecords } from '../route53-queries';
import type { HostedZoneDetail, NewRecord } from '../route53-types';
import { parseZoneFile, type ZoneFileProblem } from './zone-file';

const TITLE = 'Import zone file';
const PLACEHOLDER = 'subdomain1 0s A 10.0.0.0\nsubdomain2 0s CNAME example.com.';
const TEXTAREA_ROWS = 10;
const MAX_SHOWN_PROBLEMS = 10;

const FILTERING_PROPERTIES = [
  { key: 'name', propertyLabel: 'Record name', groupValuesLabel: 'Record names' },
  { key: 'type', propertyLabel: 'Type', groupValuesLabel: 'Types' },
  { key: 'target', propertyLabel: 'Value/Route traffic to', groupValuesLabel: 'Values' },
];
const NAME_COLUMN: TableProps.ColumnDefinition<RecordRow> = {
  id: 'name',
  header: 'Record name',
  cell: (row) => row.name,
  sortingComparator: compareRows,
  isRowHeader: true,
};
const COLUMNS: TableProps.ColumnDefinition<RecordRow>[] = [
  NAME_COLUMN,
  { id: 'type', header: 'Type', cell: (row) => row.type, sortingField: 'type' },
  {
    id: 'target',
    header: 'Value/Route traffic to',
    cell: (row) => <div className="pg-r53-record-value">{row.target}</div>,
    sortingField: 'target',
  },
  { id: 'ttl', header: 'TTL (seconds)', cell: (row) => row.ttl },
];

function PreviewTable({ zone, records }: { zone: HostedZoneDetail; records: NewRecord[] }) {
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const rows = useMemo(
    () =>
      toRecordRows(
        records.map((record) => ({ ...record, trafficPolicyInstanceId: null })),
        [],
      ),
    [records],
  );
  const { items, collectionProps, propertyFilterProps, paginationProps } = useEc2Collection(rows, {
    filteringProperties: FILTERING_PROPERTIES,
    filteringPlaceholder: 'Filter records by property or value',
    empty: (
      <Box textAlign="center" color="inherit" padding={{ vertical: 'm' }}>
        This table displays records based on the contents of your zone file.
      </Box>
    ),
    trackBy: 'key',
    pageSize,
    defaultSorting: { sortingColumn: NAME_COLUMN },
  });
  const title = `Record preview for ${zone.name}`;

  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={COLUMNS}
      selectedItems={undefined}
      onSelectionChange={undefined}
      trackBy="key"
      ariaLabels={{ tableLabel: title }}
      header={
        <Header
          counter={`(${records.length})`}
          description="Route 53 creates the following records when you choose Import zone file. If you edit the contents of the zone file above, the table reflects your changes."
        >
          {title}
        </Header>
      }
      filter={<PropertyFilter {...propertyFilterProps} />}
      pagination={<Pagination {...paginationProps} />}
      preferences={
        <TablePreferences
          pageSize={pageSize}
          resourceLabel="records"
          onPageSizeChange={setPageSize}
        />
      }
    />
  );
}

function ProblemList({ problems }: { problems: readonly ZoneFileProblem[] }) {
  const hiddenCount = problems.length - MAX_SHOWN_PROBLEMS;
  return (
    <>
      {problems.slice(0, MAX_SHOWN_PROBLEMS).map(({ line, message }) => (
        <div key={`${line} ${message}`}>
          Line {line}: {message}
        </div>
      ))}
      {hiddenCount > 0 && <div>And {hiddenCount} more.</div>}
    </>
  );
}

function ImportForm({ zone }: { zone: HostedZoneDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createRecords = useCreateRecords(zone.id);
  const [zoneFile, setZoneFile] = useState('');
  // A line is not finished while the user types it, so its problem waits until the field is left
  const [showsProblems, setShowsProblems] = useState(false);
  const { records, problems, skippedCount } = useMemo(
    () => parseZoneFile(zoneFile, zone.name),
    [zoneFile, zone.name],
  );
  const zonePath = route53Paths.hostedZone(zone.id);
  const failure = dialogFailure(createRecords.error, 'Failed to import zone file');
  const allProblems =
    problems.length === 0 && records.length === 0
      ? [{ line: 1, message: 'The zone file has no records to import.' }]
      : problems;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setShowsProblems(true);
    if (allProblems.length > 0) return;
    createRecords.mutate(records, {
      onSuccess: () => {
        notify({
          type: 'success',
          content:
            records.length === 1
              ? `1 record was imported to ${zone.name}.`
              : `${records.length} records were imported to ${zone.name}.`,
        });
        navigate(zonePath);
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        actions={
          <FormActions
            submitLabel="Import"
            isSubmitting={createRecords.isPending}
            onCancel={() => navigate(zonePath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header variant="h2" description="Paste the contents of your zone file below.">
                Zone file
              </Header>
            }
          >
            <FormField
              constraintText={
                <>
                  If the hosted zone already contains records that appear in the zone file, the
                  import process fails, and no records are created. Enter multiple records on
                  separate lines.
                  {skippedCount > 0 &&
                    ' The NS and SOA records of the hosted zone itself are skipped.'}
                </>
              }
              errorText={
                showsProblems && allProblems.length > 0 && <ProblemList problems={allProblems} />
              }
              stretch
            >
              <Textarea
                ariaLabel="Zone file"
                value={zoneFile}
                rows={TEXTAREA_ROWS}
                placeholder={PLACEHOLDER}
                spellcheck={false}
                onChange={({ detail }) => setZoneFile(detail.value)}
                onBlur={() => setShowsProblems(zoneFile.trim() !== '')}
              />
            </FormField>
          </Container>
          <PreviewTable zone={zone} records={records} />
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function ImportZoneFilePage() {
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic={TITLE} />}
          description="You can create records for a Route 53 hosted zone by importing a zone file."
        >
          {TITLE}
        </Header>
      }
    >
      <LoadedZone>{(zone) => <ImportForm zone={zone} />}</LoadedZone>
    </ContentLayout>
  );
}
