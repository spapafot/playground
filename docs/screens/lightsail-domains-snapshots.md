# Amazon Lightsail domains, certificates, snapshots and monitoring (area spec)

The last areas of the Lightsail console: Domains & DNS, SSL/TLS certificates, Snapshots, Exports, Alarm notifications with the instance Metrics tab, and Getting started. `lightsail.md` holds the shared chrome, the captured pages (Domains & DNS landing, Snapshots empty, SSL/TLS certificates empty, Exports empty, Alarm notifications with nothing pending, Getting started) and the emulator behaviour of the whole service; this file adds what was built without a capture and what the build found. Labels marked "(convention)" were not captured.

## Routes

| Route                                    | Page                                                                                         |
| ---------------------------------------- | -------------------------------------------------------------------------------------------- |
| `/lightsail/getting-started`             | Getting started (captured)                                                                   |
| `/lightsail/domains`                     | Domains & DNS (captured landing; zone list built without a capture)                          |
| `/lightsail/domains/create`              | Create a DNS zone (built without a capture)                                                  |
| `/lightsail/domains/:name`               | DNS zone page, tab in `?tab=` (default `records`; `tags`, `delete`), built without a capture |
| `/lightsail/certificates`                | SSL/TLS certificates (captured; Actions column built without a capture)                      |
| `/lightsail/certificates/create`         | Create a certificate (built without a capture)                                               |
| `/lightsail/snapshots`                   | Snapshots (captured empty state; sections built without a capture)                           |
| `/lightsail/exports`                     | Exports (captured; completed exports built without a capture)                                |
| `/lightsail/notifications`               | Alarm notifications (captured; lists built without a capture)                                |
| `/lightsail/instances/:name?tab=metrics` | Instance page, Metrics tab (built without a capture), between Connect and Networking         |

## API routes (`/api/lightsail`)

| Method and path                               | Emulator operations                                                   | Answer                                                                                                  |
| --------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `GET /domains`                                | GetDomains (every page)                                               | `{ domains }` (DomainSummary with its entries)                                                          |
| `POST /domains`                               | CreateDomain, GetDomain                                               | 201 `{ domain }`; body `{ domainName, tags? }`; a taken name is 409                                     |
| `GET /domains/alias-targets`                  | GetLoadBalancers, GetDistributions (every page), GetContainerServices | `{ aliasTargets: [{ resourceType: LoadBalancer \| Distribution \| ContainerService, name, dnsName }] }` |
| `GET /domains/:name`, `DELETE /domains/:name` | GetDomain, DeleteDomain                                               | `{ domain }`, 204; 404 when missing                                                                     |
| `POST /domains/:name/entries`                 | CreateDomainEntry, GetDomain                                          | 201 `{ entry }` (read back with its id); body `{ name, type, target, isAlias? }`                        |
| `PUT /domains/:name/entries/:id`              | UpdateDomainEntry with the whole record and the id                    | 204; body as POST with `loaded?`, the record that the form was opened with; an unknown id is 404        |
| `DELETE /domains/:name/entries/:id`           | GetDomain, then DeleteDomainEntry with the stored record              | 204; an id the zone does not hold is 404                                                                |
| `GET /certificates`                           | GetCertificates `includeCertificateDetails` (seeded by the lead)      | `{ certificates }` (CertificateSummary)                                                                 |
| `POST /certificates`                          | CreateCertificate                                                     | 201 `{ certificate }`; body `{ certificateName, domainName, subjectAlternativeNames? (≤ 9), tags? }`    |
| `DELETE /certificates/:name`                  | DeleteCertificate                                                     | 204; 404 when missing                                                                                   |
| `POST /snapshots/:name/export`                | ExportSnapshot, GetExportSnapshotRecords                              | 201 `{ exportRecord }` (the newest record of that snapshot, or null); 404 for a missing snapshot        |
| `GET /exports`                                | GetExportSnapshotRecords (every page)                                 | `{ exportRecords }`, newest first                                                                       |
| `GET /instances/:name/metrics?metric=&range=` | GetInstanceMetricData with the metric's unit and statistic            | `{ metrics: [MetricSeries], startTime, endTime }`; range as DESIGN.md "Metric graphs" (default `1d`)    |
| `GET /alarms?resource=`                       | GetAlarms (`monitoredResourceName` when given, every page)            | `{ alarms }` (AlarmSummary)                                                                             |
| `POST /alarms`                                | PutAlarm, GetAlarms `alarmName`                                       | 201 `{ alarm }`; a taken name is 409                                                                    |
| `DELETE /alarms/:name`                        | DeleteAlarm                                                           | 204; 404 when missing                                                                                   |
| `POST /alarms/:name/test`                     | TestAlarm                                                             | 204; body `{ state: OK \| ALARM \| INSUFFICIENT_DATA }`                                                 |
| `GET /contact-methods`                        | GetContactMethods                                                     | `{ contactMethods }`                                                                                    |
| `POST /contact-methods`                       | CreateContactMethod, GetContactMethods `protocols`                    | 201 `{ contactMethod }`; body `{ protocol: Email \| SMS, contactEndpoint }`                             |
| `POST /contact-methods/verify`                | SendContactMethodVerification `Email`                                 | 204                                                                                                     |
| `DELETE /contact-methods/:protocol`           | DeleteContactMethod                                                   | 204; 404 when missing; a protocol other than Email or SMS is 400                                        |

Tags of a DNS zone use the shared `PUT /tags/:resourceName`. The Snapshots page reads the other areas' routes: `/instance-snapshots`, `/disk-snapshots`, `/database-snapshots` (lists and deletes).

- **DomainSummary:** name, ARN, created, `entries` (`{ id, name, type, target, isAlias }`, the name is the full domain name), tags.
- **CertificateSummary:** as seeded: name, ARN, domain, alternative names, status, `inUseResourceCount`, created / issued / expiry, `domainValidationRecords` (`{ domainName, recordName, recordType, recordValue, validationStatus }`), tags.
- **ExportRecordSummary:** name, ARN, created, location, state (`Started`, `Succeeded`, `Failed`), source type (`InstanceSnapshot`, `DiskSnapshot`), source name, ARN and creation time, `fromResourceName`, size in GB (the disk snapshot's, or the instance's system disk), source bundle and blueprint, `destinationId` (`ami-...` or `vol-...`) and `destinationService` (`ec2`).
- **AlarmSummary:** name, ARN, created, metric, monitored resource name and type, comparison operator, threshold, evaluation periods, datapoints to alarm, period, statistic, unit, treat missing data, state, contact protocols, notification triggers, notifications on.
- **ContactMethodSummary:** name (`Email-<id>`), ARN, protocol, endpoint, status (`PendingVerification`, `Valid`), created.
- **Validation** (zod, before the emulator): zone and certificate domains are lower-cased, at least two labels of letters, digits and hyphens, 253 characters at most (no `*`: Lightsail does not support wildcards in a certificate). Record names are the zone or a name under it (`*` allowed as the first label, `_` in service labels). Targets per type: A an IPv4 address, AAAA an IPv6 address, CNAME and NS a domain name, MX `<priority> <host>`, SRV `<priority> <weight> <port> <host>` (numbers up to 65,535), TXT up to 4,000 characters; an alias is an A or AAAA record whose target is a DNS name or the address of a container service. Certificates: name as `resourceNameSchema`, up to 9 alternative names, no domain listed twice. Alarms: name and resource as `resourceNameSchema`, metric from the SDK's MetricName list, 1 to 288 evaluation periods, datapoints to alarm at most the periods, unique protocols and triggers. Contacts: an email address, or an E.164 number for SMS. Metrics: the nine instance metrics below.

## Domains & DNS (built without a capture, except the landing)

- Header as captured: greeting h1 and the filter ("1 match" / "`<n>` matches" while filtering).
- No zones: the captured section only: Container h2 "Create a DNS Zone" with the captured text and the button "Create DNS zone". "Register a domain" is left out.
- With zones: table "DNS zones (`<n>`)" with the captured text as its description and primary "Create DNS zone"; columns Domain name (link to the zone page), DNS records ("2 records"), Created. The filter matches the name, "DNS zone", "domain" and the tags; no match: "No matches" / "No DNS zone matches the filter." with "Clear filter".
- Loading "Loading DNS zones"; error "Failed to load DNS zones" with "Retry".

## Create a DNS zone (built without a capture)

h1 "Create a DNS zone". Containers in the older forms' layout:

1. **"Specify a domain"** (Info): "Enter a domain you registered elsewhere. Lightsail then holds the DNS records of the domain and its subdomains."; field "Domain name" (placeholder "example.com", "For example example.com, without a subdomain. A DNS zone can be created once per domain."). Errors: "Enter a domain name.", "Enter a domain name such as example.com: lower-case letters, numbers and hyphens, with dots between the parts.", "A DNS zone for `<name>` already exists.".
2. **"Tagging options"**: the shared tags field with the older forms' text.
3. Primary "Create DNS zone" (no Cancel, as on the captured forms). Flash "Created the DNS zone `<name>`." and the zone page opens.

## DNS zone page (built without a capture)

- Header: h1 the zone name, description "DNS zone · `<n>` records".
- **DNS records** (default tab): table "DNS records (`<n>`)", "Records map names in this zone to IP addresses, domain names and Lightsail resources.", primary "Add record". Columns Record type ("A record"), Record name (full name), Resolves to (an alias reads "`<dns name>` (alias)"), Actions: icon buttons "Edit `<type> record` `<name>`" and "Delete `<type> record` `<name>`". Empty: "No records" / "Add a record to map a name in this zone." with "Add record".
- **Name servers** (container under the table): the targets of the zone's own NS records, "Point your domain to these name servers at the registrar where you registered it.". The zone's own NS and SOA records are not in the table or its count, because Lightsail manages them.
- **Add record / Edit record** modal: "Record type" select ("A record", "AAAA record", "CNAME record", "MX record", "NS record", "SRV record", "TXT record", each with a description; disabled while editing: "The type of a record cannot change."); "Record name" ("Leave it empty for the zone itself. Use * as the first part for a wildcard.", the zone shown after the field, "Full name: `<name>`"); then per type: A and AAAA "Resolves to" (an IPv4 or IPv6 address) or, when the account has load balancers, distributions or container services, a "Resolves to" radio ("An IP address" / "A Lightsail resource": "An alias of a load balancer, distribution or container service, by its address.") with "IP address" or "Resource" (those resources with their addresses); CNAME "Maps to"; NS "Name server"; MX "Priority" ("Lower values are tried first.", default 10) and "Mail server"; SRV "Priority", "Weight", "Port" and "Target"; TXT "Value". Buttons "Cancel" and "Add record" / "Save". Field errors as the API's checks ("Enter an IPv4 address such as 192.0.2.10.", "Enter a priority from 0 to 65,535.", "Choose a load balancer, distribution or container service." ...). Flashes "Added the `<type> record` `<name>`." / "Saved the ...". A refused save stays in the modal. UpdateDomainEntry replaces the whole record, so a record that changed elsewhere is refused with 409: the modal shows "The record changed since you opened this page" with the stored name and target, and saving again writes the record as the modal shows it.
- **Delete record?** modal: "Delete the `<type> record` `<name>` that resolves to `<target>`? This cannot be undone."; flash "Deleted the ...".
- **Tags:** the shared ResourceTagsTab. **Delete:** the shared DeleteResourceTab ("Delete DNS zone", "Deleting the DNS zone removes it and all of its records. Names in the domain stop resolving through Lightsail."); flash "Deleted the DNS zone `<name>`." and back to Domains & DNS.
- Loading "Loading DNS zone"; "DNS zone not found" with "Go to Domains & DNS".

## SSL/TLS certificates (captured; differences)

Everything in `lightsail.md` "SSL/TLS certificates" is built (header with "(n)", Info and "Create certificate", description, info alert, "Find certificates", the five columns, the empty state). Built without a capture:

- **Name** shows the certificate name with its primary domain under it; **AWS Region** "Virginia (us-east-1)"; **Status** "Pending validation" / "Issued" (the list polls while a certificate is pending); **Attached resource** "-" or "`<n>` resources" (the summary has only the count).
- **Actions** menu (three dots, "Actions for `<name>`"): "View validation records" opens "Validation records of `<name>`" ("Lightsail validates each domain of a certificate through a CNAME record in the DNS of the domain. The emulator validates certificates on its own within a second and answers no record to add, so the record columns stay empty."; columns Domain, Record name, Record type, Value, Status ("Success", "Pending validation"); "Close"). "Delete" is disabled while the certificate is in use with "You can't delete a certificate while it's in use by a resource. Detach it from the resource first."; otherwise "Delete `<name>`?" / "Deleting the certificate `<name>` is permanent and cannot be undone." and flash "Deleted the certificate `<name>`.".
- Sorting by Name (default), AWS Region and Status; the search matches name, domains and status.

## Create a certificate (built without a capture)

h1 "Create a certificate":

1. **"Primary domain"** (Info): "The domain the certificate secures, such as www.example.com."; field "Domain name" (placeholder "www.example.com", "Lower-case letters, numbers and hyphens, with dots between the parts. Lightsail does not support wildcard domains in a certificate.").
2. **"Alternative domain names - optional"**: "Other domains the same certificate secures, such as example.com next to www.example.com."; rows "Domain name" with "Add domain name" / "Remove", "No alternative domain names.", "You can add up to 9 alternative domain names."; error "This domain is already listed.".
3. **"Identify your certificate"**: "Certificate names must be unique in the Region."; field "Certificate name", default "Certificate-1" (or the first free number).
4. **"Tagging options"**, then primary "Create certificate". Flash "Created the certificate `<name>`. It is issued once its domains are validated." and back to the list.

## Snapshots (built without a capture, except the empty state)

- Header as captured. No snapshots of any kind: the captured empty state (h2 "You have no snapshots" and its two lines).
- Otherwise one container per type with snapshots, in this order: "Instance snapshots (`<n>`)", "Disk snapshots (`<n>`)", "Database snapshots (`<n>`)". Inside, one group per source resource: an h3 with the resource name (a link to its page; a disk snapshot of an instance's system disk is grouped under the instance), then a table Name, State, Size, Created, Actions. Groups and snapshots are newest first; the three lists poll while a snapshot is pending.
- **Actions** menu ("Actions for `<snapshot>`"): "Create new instance" / "Create new disk" / "Create new database" (to the create form with `?snapshot=`), "Export to Amazon EC2" (instance and disk snapshots), "Delete". The first two are disabled with "The snapshot is still being created." until the snapshot is available (completed for disks).
- **Export** modal "Export `<name>` to Amazon EC2?": "Lightsail copies the `<instance|disk> snapshot` to Amazon EC2 as an Amazon Machine Image (AMI) / an EBS volume. You can follow the task on the Exports page." and a warning "The export record cannot be deleted: Lightsail has no API that removes one, so it stays in the emulator until the emulator is recreated."; "Cancel" / "Export". Flash "Exporting `<name>` to Amazon EC2." with "View exports".
- **Delete** modal "Delete `<name>`?": "Deleting the snapshot `<name>` is permanent. Resources created from it are kept."; flash "Deleted the snapshot `<name>`.".
- The filter matches name, source resource, type ("instance snapshot" ...), location and tags; no match: "No matches" with "Clear filter". Loading "Loading snapshots"; errors "Failed to load instance snapshots" (or disk, database) with "Retry".

## Exports (captured; differences)

- As captured: h1 "Exports" with Info and the description; container "Current tasks" with "There are no tasks currently in progress." and "View snapshots".
- Running tasks (built without a capture): a table in "Current tasks" with Snapshot, Type ("Instance snapshot", "Disk snapshot"), Source resource, Size, Status, Start time. The page polls while a task is Started.
- **"Completed exports (`<n>`)"** (built without a capture): "Export records stay for good: Lightsail has no API that deletes one."; columns Snapshot, Type, Source resource, Size, Status, Amazon EC2 resource (`ami-...`, `vol-...`), Exported. Empty: "No exports" / "Export an instance or disk snapshot from the Snapshots page.".

## Alarm notifications (captured; differences)

- As captured: h1 "Alarm notifications" with its description, then "You don't have any alarms with the In alarm state."; h2 "Contacts pending verification" with its description and "You don't have any email contacts that are pending verification.". No buttons.
- With alarms in the ALARM state (built without a capture): a table Alarm, Resource (link: an instance opens its Metrics tab; databases and load balancers their pages), Metric, Condition, Created. The console's "since" is not available: GetAlarms has no time of the last state change, so the alarm's creation time stands in.
- With email contacts PendingVerification: a table Email address, Added.

## Instance Metrics tab (built without a capture)

- Container "Metrics": "The emulator answers one data point with the value 0 for each read, so the graphs stay flat."; the range control (1h to 1w, default 1d) and refresh; select "Metric" with the metric's description: CPU utilization, Network in, Network out, Status check failures (any), Status check failures (instance), Status check failures (system), Burst capacity minutes, Burst capacity percentage, Instance metadata service no token. The graph shows the metric (bytes for network, minutes for burst capacity) with a dashed threshold line per alarm on it; "Times are in UTC.".
- Table **"Alarms (`<n>`)"** for the instance and the selected metric: "Alarms on `<metric>` of this instance. The emulator never evaluates alarms: they stay Insufficient data until you test them." (for Instance metadata service no token: "The emulator's alarms cannot watch ..." and "Add alarm" disabled). Columns Name, Condition ("CPU utilization >= 80 percent for 1 out of 2 datapoints (5 minutes each)"), Notifications ("Email on In alarm", "Off", "-"), State ("In alarm", "OK", "Insufficient data"), Actions: group "Test alarm" with "Test alarm: In alarm" and "Test alarm: OK" (flash "Set the alarm `<name>` to In alarm."), and "Delete alarm" ("Delete `<name>`?", "Deleting the alarm `<name>` stops its notifications. This cannot be undone."). Empty "No alarms".
- **Add alarm** modal: "An alarm on `<metric>` of `<instance>`. The emulator does not evaluate alarms: a new alarm stays Insufficient data until you test it."; "Alarm name" (default `<instance>-<metric>-1`); "Condition" ("Alarm when `<metric>` is:", select Greater than or equal to / Greater than / Less than / Less than or equal to, and the threshold in the graph's unit); "Datapoints to alarm" ("How many of the last evaluation periods (5 minutes each) must breach the threshold.", "`<n>` out of `<n>`", "Up to 288 periods (24 hours)."); "If data is missing" (Treat missing data as missing / as breaching the threshold / as within the threshold / Ignore missing data (keep the current state)); "Notifications": toggle "Notifications are on", checkboxes "Email" and "SMS text message" with the contact and its status (disabled without one: "No email contact yet."), buttons "Add email contact" and "Add SMS contact" (the alarm dialog hides while the contact dialog is open and keeps what was typed), "Notify when the alarm changes to:" In alarm (default), OK, Insufficient data. "Cancel" / "Create alarm"; flash "Created the alarm `<name>`.".
- Table **"Notification contacts (`<n>`)"**: "Alarm notifications go to one email address and one mobile number in the Region."; "Add email contact", "Add SMS contact"; columns Protocol, Contact, Status ("Pending verification", "Valid"), Added, Actions "Resend verification" (pending email; flash says the emulator sends nothing) and "Delete".
- **Add email contact / Add SMS contact** modal: "Email address" (placeholder "name@example.com") or "Mobile phone number" (placeholder "+15555550100"), a note ("Lightsail sends a verification email to the address. The emulator sends nothing, so the contact stays pending verification." / "SMS contacts can be used for notifications at once."), and when one exists "A Region holds one email contact, so this replaces `<current>`."; "Cancel" / "Add contact"; flash "Added the email contact `<address>`.".

## Getting started (captured)

h1 "Welcome to Amazon Lightsail" with the first sentence of the description; a container with h3 "Begin your Lightsail journey", primary "Create an instance" (to the create form) and the captured text.

## Left out

- "Register a domain" (Domains & DNS and Getting started), domain registration and the other Getting started sections (web addresses, static website, free credits): out of scope or no emulator operations.
- Alias records for instances: an instance is reached with a plain A record to its static IP, as in the console.
- Wildcard certificates: AWS does not support them in Lightsail ("Wildcard domain entries (`*.example.com`) are not supported" in the reference of CreateCertificate). The emulator issues them.
- "Create Amazon EC2 instance" from an export (CreateCloudFormationStack creates no EC2 instance) and "Copy snapshot" (one Region).
- Automatic snapshots are not listed apart on the Snapshots page (the instance page's Snapshots tab has them).
- Alarms on databases, load balancers and disks, and alarms on the emulator's Disk* instance metrics: not part of this area; the Alarm notifications page lists every alarm in ALARM whatever its resource.
- The "since" of an alarm on Alarm notifications (see above), and the "Learn more" links.

## Emulator behaviour found while building (2026-11-21, release 1.0.553)

Changed by release 1.0.1299 (probed 2026-12-17), where the items below say otherwise:

- **CreateDomain** takes only a registrable name: one label before the public suffix. A subdomain is InvalidInputException "Input error: The format of this domain name is invalid. ...". The new zone holds four NS records and a SOA record. A taken name is "Some names are already in use: `<name>`" (409).
- **Certificates** become ISSUED only when DNS zones in the account cover all their domains, otherwise FAILED.
- **DeleteInstance** refuses an instance with automatic snapshots on unless `forceDeleteAddOns` is set; Playground always sets it. A disabled add-on stays in `addOns` with status "Disabled".
- **GetContainerServiceDeployments** answers a missing service with InvalidInputException; Playground maps it to 404.

- **CreateDomain** answers only its operation; the zone (ARN in Region `global`) has no records. A name without a dot is refused: "domainName '`<x>`' is not a domain name: it must carry at least two dot-separated labels (example.com)". A taken name is "domainName '`<name>`' already names a domain recordset of this account" (409). **DeleteDomain** deletes a zone that still holds records.
- **CreateDomainEntry** answers only an `UpdateDomainEntry` operation (no entry id); Playground reads the zone back. The name must be a full domain name inside the zone ("is not a domain name: it must carry at least two dot-separated labels (www.example.com)", "is not inside the domain '`<zone>`': an entry names either the domain itself or a name under it"); types are A, AAAA, CNAME, MX, NS, SOA, SRV, TXT ("domainEntry.type 'PTR' is not a domain entry type"); an empty target is refused ("domainEntry.target is required to create a domain entry"). An exact duplicate (name, type, target) is refused with InvalidInputException "domainEntry '`<name>`' of type 'A' with target '`<target>`' is already an entry of domain '`<zone>`'" (400; Playground maps it to 409), while the same name with another target is accepted. A CNAME at the zone apex is accepted (AWS refuses it), as are wildcards and upper-case names (kept as typed). Targets are not validated (an A record of "not-an-ip" is accepted).
- **UpdateDomainEntry** needs the name ("domainEntry.name is required to update a domain entry") and answers `operations` (a list); an unknown id is NotFoundException "The domain entry does not exist: `<id>` is not an entry of the Domain `<zone>`".
- **DeleteDomainEntry** deletes by id whenever one is given, even with a wrong target; a stale record (deleted before) is OperationFailureException "Input error: No such domain record found in this domain for this name/type/target combination." (409). Playground reads the zone first and answers 404 for an unknown id.
- **Certificates:** CreateCertificate answers the certificate at once (PENDING_VALIDATION, `keyAlgorithm` RSA_2048, a serial number, `inUseResourceCount` 0). Its `domainValidationRecords` carry only `domainName` and `validationStatus` (PENDING_VALIDATION, then SUCCESS): **no CNAME resource record**, so `lightsail.md`'s "with CNAME validation records" does not hold for these certificates (load balancer TLS certificates differ). About 500 ms later it is ISSUED with `issuedAt`, `notBefore`, `notAfter` (13 months later) and `issuerCA` "Amazon". More than 9 alternative names: "subjectAlternativeNames names 10 alternative domains, more than the 9 a certificate may have in addition to its primary domain". A wildcard as the first label (`*.example.com`) is accepted and issued, which AWS does not do; anywhere else it is refused. GetCertificates without `includeCertificateDetails` answers name, ARN, domain and tags only. Deleting a missing certificate is NotFoundException (404). Deleting a certificate in use was not probed (no distribution was attached); the page disables Delete while `inUseResourceCount` is above 0.
- **Exports:** Playground sorts the records newest first; `location` is the source's zone; instance snapshot records carry `fromBundleId`, `fromBlueprintId` and `fromDiskInfo` (system disk flagged), disk snapshot records `sizeInGb`. ExportSnapshot of a missing snapshot is NotFoundException "The snapshot does not exist: `<name>`".
- **GetInstanceMetricData:** the single datapoint is stamped at the start of the current period; every statistic asked for is answered (`sampleCount` 1); the unit must be the metric's own ("unit 'Bytes' is not a valid unit for the instance metric CPUUtilization: its published unit is Percent"); a missing instance is NotFoundException.
- **PutAlarm** on an instance accepts BurstCapacityPercentage, BurstCapacityTime, CPUUtilization, NetworkIn, NetworkOut, StatusCheckFailed (and _Instance, _System) and the Disk* metrics (DiskReadOps, DiskWriteBytes ...), and **refuses MetadataNoToken** ("metricName 'MetadataNoToken' is not published by a Instance ..."), although GetInstanceMetricData answers it. The alarm gets `period` 300, the statistic of its metric (Average for CPU and burst capacity, Sum for network and status checks) and the metric's unit. `datapointsToAlarm` above `evaluationPeriods` is refused; a missing resource is NotFoundException "... within types [Instance, LoadBalancer, RelationalDatabase]". PutAlarm on an existing name replaces every setting (omitted ones fall back: `treatMissingData` missing, no contacts, no triggers) and keeps the ARN and creation time, so `POST /alarms` reads the name first and answers 409 when it is taken, also by an alarm of another resource. GetAlarms answers NotFoundException for a missing `alarmName` and an empty list for a missing resource. An alarm may name the Email protocol without an email contact. TestAlarm sets the state and it stays (ALARM, OK and INSUFFICIENT_DATA are accepted). GetAlarms has no state-change time.
- **Contact methods:** a Region holds one per protocol: creating a second email contact replaces the first (new name `Email-<id>`). SMS numbers must be E.164 ("contactEndpoint '5555550100' is not a mobile phone number in E.164 format ..."). SendContactMethodVerification takes Email only (SMS is a ValidationException). Deleting a missing contact is NotFoundException "The specified resource Email does not exist within types [ContactMethod]" (404).
