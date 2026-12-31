# Route 53 screen specs

Route 53: hosted zones with their records, health checks and CIDR collections. Labels are verbatim from the real console unless marked "(convention)". `docs/service-coverage/route53.md` records what is built and what is left out.

## Captures

Saved console pages of 2026-12-29: the list of hosted zones, the page of a public and of a private hosted zone with its tabs, "Create hosted zone", "Edit hosted zone", "Create record" with every record type, alias target and routing policy, the record wizard with simple routing, the edit panel, the delete dialogs, "Import zone file", "Test record", the health checks with their forms, and the dashboard. They are private: they hold domain names, an account and the user. Never copy a value from them.

Built without a capture (from console conventions):

- The dialogs "Upgrade to advanced" and "Change to standard tier".
- The dialogs that add and remove a record protection, and "Manage tags".
- Every message after a save, and every message about an input that is not valid.
- The warning about a change that was made elsewhere, in the edit panel and on "Edit hosted zone".
- What the side panel shows for an alias, and for more than one selected record.
- "Edit health check", the dialogs that enable a health check and stop inverting it, and everything about health check sources.
- The page of a calculated health check and of one that follows an alarm.
- Everything about CIDR collections.
- The list and the dialog of the record wizard for every policy but simple routing.

## Shared chrome

- **Browser title:** "Route 53 dashboard", "Hosted zones", "Create hosted zone", "`<zone>` - details", "`<zone>` - edit", "Create record", "Import zone file" and "Test record", each followed by "| Route 53 | `<region>`". Playground has the ID of the hosted zone where the console has its name.
- **Breadcrumbs:** "Route 53" > "Hosted zones" > `<zone name>` > "Edit", "Create record", "Import zone file" or "Test record".
- **Side nav:** "Dashboard", "Hosted zones", "Health checks", and "CIDR collections" in the group "IP-based routing". The forms open with the nav closed.
- **Missing values** are "-".

## Playground routes

| Path                                      | Page                                          |
| ----------------------------------------- | --------------------------------------------- |
| `/route53`                                | Redirects to the list                         |
| `/route53/dashboard`                      | Dashboard                                     |
| `/route53/hosted-zones`                   | Hosted zones                                  |
| `/route53/hosted-zones/create`            | Create hosted zone                            |
| `/route53/hosted-zones/:id`               | Page of a hosted zone                         |
| `/route53/hosted-zones/:id/edit`          | Edit hosted zone                              |
| `/route53/hosted-zones/:id/create-record` | Create record                                 |
| `/route53/hosted-zones/:id/import`        | Import zone file                              |
| `/route53/hosted-zones/:id/test-record`   | Test record                                   |
| `/route53/health-checks`                  | Health checks, `?tab=sources` for the sources |
| `/route53/health-checks/create`           | Create health check                           |
| `/route53/health-checks/:id`              | Page of a health check                        |
| `/route53/health-checks/:id/edit`         | Edit health check                             |
| `/route53/cidr-collections`               | CIDR collections                              |
| `/route53/cidr-collections/create`        | Create CIDR collection                        |
| `/route53/cidr-collections/:id`           | Page of a CIDR collection                     |

The API is mounted at `/api/route53`.

## Dashboard

"Route 53 Dashboard": "DNS management" with the number of hosted zones, "Availability monitoring" with the number of health checks, both links to their list, and "More resources" with Documentation, API reference and FAQs. The console also has traffic management, domain registration, its notifications and the service health, which have nothing to show here. `/route53` opens the hosted zones and not the dashboard.

## Hosted zones

- Buttons: Refresh, "View details", "Edit", "Manage tier" ("Upgrade to advanced", "Change to standard tier"), "Delete", "Create hosted zone".
- Filter "Filter records by property or value".
- Columns: Hosted zone name, Tier (Standard, Advanced), Type (Public, Private), Created by, Record count, Description, Hosted zone ID.
- Empty: "No hosted zones", "There are no hosted zones created for this account." and the button "Create hosted zone".
- The side panel of the selected hosted zone has its details with the name servers, or the VPCs of a private one.

### Delete

"Delete hosted zone `<name>`?", "Delete the hosted zone permanently? This action cannot be undone. Your domain might become unavailable on the internet.", a warning with what has to be done first, and a field for the word "delete". The console lists only the steps that the hosted zone still needs. Playground lists the records. "Go to hosted zone details" closes the dialog, also on the page of the hosted zone itself.

## Create hosted zone

- "Hosted zone configuration": Domain name, Description - optional, Type (Public hosted zone, Private hosted zone), the tier, and for a private hosted zone of the advanced tier "Public DNS fallback".
- "VPCs to associate with the hosted zone" for a private hosted zone: rows with Region and VPC ID, "Add VPC", "Remove VPC".
- "Tags".
- A new hosted zone opens its page.

## Edit hosted zone

The description, the tags, and for a private hosted zone its VPCs and "Public DNS fallback". Only what the user changed is saved. If the same setting changed elsewhere meanwhile, the form takes over the new state, puts the change of the user on top, and says what it would replace.

## Page of a hosted zone

- Title with the badges Standard or Advanced and Public or Private. Buttons "Upgrade to advanced" (standard tier only), "Delete zone" and "Test record", which is disabled for a private hosted zone.
- "Hosted zone details", closed at first, with the button "Edit hosted zone". A public hosted zone: Hosted zone name, Hosted zone ID, Description, Type, Record count, Tier, Change history, Name servers. A private one has Public DNS fallback and Associated VPCs ("`<vpc id>` | `<region>`") in place of the name servers.
- Tabs: "Records (n)", "Hosted zone tags (n)".

### Records

- Buttons: Refresh, "Manage record protection" ("Add record protection", "Remove record protection"), "Delete record", "Import zone file", "Create record".
- Filter "Filter records by property or value", and the selects Type, Routing policy and Alias.
- Columns: Record name, Type, Routing policy, Differentiator, Alias (Yes, No), Value/Route traffic to (one value on each line), TTL (seconds) with thousands separators, Health check ID, Evaluate target health (Yes, No, "-" without an alias), Record ID, Record protection (Protected, Not protected).
- The rows stand in the order of Route 53, with the records of the domain itself first, until the user sorts. A value of more than five lines is cut (convention), and the side panel shows all of it.
- Differentiator: the weight, the Region, "Primary" or "Secondary", the location, or the CIDR location.
- **Identity:** name, type and record ID together. Two records with the same name and type are two rows, and selecting, editing and deleting one leaves the other alone.
- The NS and SOA records of the hosted zone itself can't be deleted, so "Delete record" is disabled while one is selected.
- The side panel is open from the start: "0 records selected", "Select a record to see its details". For one record it has "Record details" with "Edit record" and "Add record protection".
- While an edit has input that is not saved, another record can't be selected. A message says so, and a closed panel opens. Another tab of the hosted zone asks first: "Leave the record without saving?" with "Leave" (convention).

### Edit record

"Edit record" in the side panel has the fields of "Create record" below each other, with "Cancel" and "Save".

- What the user leaves alone is sent exactly as it is stored: values with their quoting, TTL, weight, health check, alias settings.
- A new TTL of a weighted record goes to all weighted records of the same name and type in the same change, as AWS does. The field says so when there are others. The change is refused (409) when one of them was changed, added or removed since the form was opened.
- A stored value that the form would refuse, such as a CAA value without quotation marks, doesn't block a change of the others. A value that is there twice is refused.
- The API compares the record with what the form was opened with, and refuses the change with the current state if it differs (409). The form then puts the change of the user on top of that state.
- Another name, type or record ID replaces the record: the old one is deleted and the new one is created in one change, so a refused change leaves the old record.
- The NS and SOA records of the hosted zone itself keep their name, type and routing.
- **Alias to CloudFront distribution** (for A and AAAA): the Region is fixed, with the note "An alias to a CloudFront distribution and another record in the same hosted zone are global and available only in US East (N. Virginia).", then "Choose distribution" (domain name, with the ID and the alternate domain names below). "Evaluate target health" is off and can't be turned on. Under the field (convention): "A distribution answers only for its alternate domain names, so the name of the record has to be one of them. The emulator doesn't match a wildcard name, such as *.example.com." The choice of another kind of target brings back what "Evaluate target health" was. It isn't offered for HTTPS records, because the emulator answers nothing for one.
- An alias to a target that Playground has no list for, such as an Elastic Beanstalk environment, shows as "Alias to another target" (convention) and stays as it is.

### Delete record

"Delete selected record?", "Delete the record permanently? This action cannot be undone. Your domain might become unavailable on the internet.", a search field, and a table with Record name, Type and Value/Route traffic to. Playground adds the column Record ID when a record has one, because the records of a routing policy are the same otherwise. All records are deleted in one change: all or none.

### Accelerated recovery

- Only for a public hosted zone. Container "Accelerated recovery" with "Enable the accelerated recovery option to ensure that you can continue to make changes to your public DNS records after an impairment to US East (N. Virginia).", "Status" and the button "Enable" or "Disable".
- The button is off while the status is changing, and the page follows the status until it is done. The dialog is built without a capture.

### DNSSEC signing

- Only for a public hosted zone. Container "DNSSEC signing" with "DNSSEC signing status" and "Enable DNSSEC signing". While it is off, the note "You have not enabled DNSSEC signing for this hosted zone".
- Table "Key-signing keys (KSKs)": Name, Status, Creation date, "View details" and "Switch to advanced view". Empty: "No key-signing keys created."
- **Built without a capture:** everything after signing is enabled. The container then has "View information to create DS record" and "Disable DNSSEC signing". The advanced view adds "Create KSK" and "Actions" (Activate KSK, Deactivate KSK, Delete KSK).
- **Enable:** a hosted zone with an active KSK is signed with it. Otherwise the dialog creates one: its name, and a customer managed key that exists (`ECC_NIST_P256`, signs, not used by another KSK of the hosted zone) or a new one with an alias and the key policy of the Route 53 guide. If a step fails, the finished ones are taken back, also the new customer managed key. The error says what stayed when that fails.
- **Order of the way back:** disable signing, deactivate the KSK, delete it. The page switches off an action until its turn comes and says why. The customer managed key stays in KMS, and the dialog says so.

### Change guardrails

- "Name server integrity checks" and "Deletion checks", each with a badge ("Disabled", "Partially enabled (1 of 3)", "Enabled"), "Edit" and a table with Check, Status and What it validates.
- The first two checks have no switch: Route 53 manages them. The console says that they are always on. In the emulator they are off, so the page shows the status of the API and says which checks the emulator doesn't run.
- "Deletion checks" of a standard hosted zone has "Upgrade to advanced", and its "Edit" is disabled with the reason.
- The edit dialogs are built without a capture. They send only the checks that were switched.

### Change history

- Standard: "Change history is an advanced feature" with "Upgrade to advanced".
- Advanced, built without a capture: a table with Date, Operation, Record changes, Changed by, Comment, Change ID and Request ID, the newest first. The records of the selected change stand below it, with the columns of the Records tab and Action.

### Record protections

- "Record protections" with "Remove record protections", "Add record protection", the search field, Record name, Record type and Comment. Empty: "No record protections", "No record protections have been added to records in this hosted zone."
- The dialogs are built without a capture. "Add record protection" takes a name with or without a record.

## Create record

"Record creation method" at the top names both ways: "Quick create (recommended for expert users)" and "Wizard (recommended for new users)". "Switch to wizard" and "Switch to quick create" change between them, and each keeps its input.

### Quick create

- "Quick create record" with "Record 1" and its button "Delete", "Add another record", "Cancel" and "Create records". All records are created in one change: all or none.
- Fields: Record name (placeholder "subdomain", "Keep blank to create a record for the root domain."), Record type, Alias, Value ("Enter multiple values on separate lines.") or "Route traffic to", TTL (seconds) with 1m, 1h and 1d ("Recommended values: 60 to 172800 (two days)"), Routing policy, Record protection ("Enable record protection").
- Record types: A, AAAA, CNAME, MX, TXT, PTR, SRV, SPF, NAPTR, CAA, NS, DS, TLSA, SSHFP, HTTPS, SVCB.
- "Route traffic to": another record of the hosted zone, an API of API Gateway, an Application or Classic Load Balancer, a Network Load Balancer, an S3 website endpoint, a VPC endpoint. Most record types have only the first one.
- Routing policies: Simple, Weighted, Geolocation, Latency, Failover, Multivalue answer, IP-based, Geoproximity, Availability Zone affinity. Every policy but the simple one has "Health check ID" and "Record ID".
- The locations of a geolocation record: Default, the continents, then the countries with their subdivisions, by name (convention).
- A record that is added after a failed "Create records" shows no errors until the next one.
- "View existing records" has the table of the hosted zone.

### Wizard

- **Step 1, "Choose routing policy":** one tile for each policy with the text of the console. The pictures of the console are left out.
- **Step 2, "Configure records":** the table "Simple routing records to add to `<zone>`" (Record name, Type, Value/Route traffic to, TTL (seconds)) with "Edit", "Delete" and "Define simple record". Empty: "Define simple records to this list, then choose **Create records**." Below it "Existing records", closed at first.
- The dialog "Define simple record" has Record name, Record type, "Value/Route traffic to" and TTL (seconds), each with its explanation. "Value/Route traffic to" starts with "IP address or another value depending on the record type". Any other choice makes the record an alias, which has "Evaluate target health" in place of the TTL.
- Below the record type the console names AWS resources, also those that Playground has no pages for. Playground shows an example value there.
- **Other policies:** the table also has Differentiator, Health check ID and Record ID, and the dialog the fields of the policy. The next record starts with the name, type and TTL of the one before it, because the records of a policy share them.
- A record with the name, type and record ID of another one in the list is refused in the dialog.
- "Previous" and another policy keep the records of the first policy, but only those of the chosen one are created, in one change: all or none.

## Import zone file

- "Zone file", "Paste the contents of your zone file below.", a text field, and "If the hosted zone already contains records that appear in the zone file, the import process fails, and no records are created. Enter multiple records on separate lines."
- "Record preview for `<zone>` (n)" with Record name, Type, Value/Route traffic to and TTL (seconds), which follows the text. Empty: "This table displays records based on the contents of your zone file."
- "Cancel", "Import". All records are created in one change, which takes up to 1000 values and 32,000 characters.
- **What is read** (convention): names relative to the hosted zone or to `$ORIGIN`, `@`, a line without a name, `$TTL`, TTLs with units ("1h30m"), the class IN before or after the TTL, comments, parentheses over several lines, and quoted strings. Lines with the same name and type become one record, and a line that is there twice counts once.
- **What is changed:** a name in a value gets its origin and a dot at the end. Text without quotation marks gets them. A special character written as a decimal number, as zone files do, becomes the octal number of Route 53. In a string, a backslash stays only before a quotation mark, a backslash and a number: `\;` becomes `;`.
- **What is skipped:** the NS and SOA records of the hosted zone itself, also when they have no TTL.
- **What is refused,** with the number of the line: `$INCLUDE`, `$GENERATE`, another class, a type that Route 53 doesn't have, a name outside of the hosted zone, two TTLs for one name and type, a record without a TTL, and a value that doesn't fit its type.

## Test record

- "Record to test": Hosted zone, Record name - optional (with the names of the hosted zone as suggestions), Record type.
- "Settings to simulate DNS queries - optional": Resolver IP address, and under "Additional configuration" EDNS0 client subnet IP and Subnet mask - optional. The console calls the settings useful for latency records and says that a resolver in US East (N. Virginia) stands in for a missing address. Neither is true in the emulator, so the page names IP-based records and the default record instead, and says that the emulator doesn't choose by the latency, distance or Availability Zone of the client.
- "Cancel", "Get response". Then "Response returned by Route 53" with the question, DNS response code ("No Error"), Protocol and the values, one on each line.
- A private hosted zone can't be tested. The button on its page is disabled, and the page says why.

## Health checks

List with the tabs "Health checks" and "Health check sources".

- "Health checks (n)" with refresh and "Create health check": "Route 53 health checks monitor the health and performance of your application's servers and endpoints." Search field "Filter health checks".
- Columns: ID (link), Name, State (Enabled, Disabled), Resource, Health check source, Details, Status in last 24 hours, Current status (Healthy, Unhealthy, Unknown), Alarm ("None, Create alarm") and Actions, a menu that stays at the right edge: Edit, Invert, Disable, Delete.
- Details is the URL of an endpoint, "2 of 3 health checks" of a calculated health check (convention), or the name of the alarm.
- Status in last 24 hours has one bar for each half hour (convention). A bar is green when every minute was healthy.
- The panel "Select a health check" or "1 health check selected" shows the metrics. It has no gear and stays at the bottom. The console's tab "Latency" is left out: the emulator measures no latency.
- The list, the statuses and the health checkers are read again every 10 seconds.

### Health check

- Title: the name, or the ID without one. Buttons Delete, Invert, Disable, Edit. An inverted health check has "Stop inverting" and a disabled one "Enable" (convention).
- "Configuration": ID, State, Status, URL, Specified endpoint by, Endpoint visibility, Inverted. "Advanced configuration" has Request interval, Failure threshold, Search string, Protocol, IP address, Domain name or Host name, Port, Path, SNI, Latency graphs and Health checker Regions, or the health check source of a private endpoint.
- Tab "Metrics" with "View metrics in CloudWatch". One chart: the status, 1 for healthy, with an axis from 0 to 1.
- Tab "Alarms": "CloudWatch alarms that are triggered when the health check is not healthy.", with "Create a CloudWatch alarm", Name and State. Empty: "No alarms to display." The button opens the form of CloudWatch with the metric `HealthCheckStatus` of the health check chosen, and so does "Create alarm" in the list. The help of the tab names the metric and its dimension.
- Tab "Health checkers": "View current status" or "View last failed check", then Region, IP, Last checked and Status. A calculated health check and one of an alarm have none, and the tab says so.
- Tab "Tags" as in a hosted zone.
- **Dialogs:** "Delete health check" asks for the word "confirm". "Disable health check X?" and "Invert health check status for X?" ask once.

### Create health check

- "Create a new health check to monitor the health of a specified resource.", with "Restore defaults", which is disabled until something changed. No resource is chosen at first, and the form then shows only the name, the resources and the tags.
- "Configuration": Name, and Resource with the tiles "Public endpoint", "Private endpoint", "Calculated health check" and "CloudWatch alarm".
- **Endpoint:** Specify endpoint by (IP address, which is chosen at first, or Domain name), the protocol (HTTP, HTTPS, TCP) next to one text for the address with port and path, and Request interval (Standard, Fast). Without a port, HTTP takes 80 and HTTPS 443.
- **Additional configurations of an endpoint:** Failure threshold, String matching with Search string, Latency graphs, Invert health check status, Disable health check, Server Name Indication (SNI) for HTTPS, Host name for an IP address, and Health checker Regions, where none means all.
- **Private endpoint:** Health check source with "Create health check source". It has no latency graphs and no Regions.
- **Calculated health check:** Health checks to monitor, and Report healthy when (all, or a minimum number).
- **CloudWatch alarm:** CloudWatch Region, CloudWatch alarm, and the status for the INSUFFICIENT state. The emulator has one Region. Only alarms on one metric can be chosen.
- "Tags - optional", "Cancel", "Create health check".

### Edit health check

- The same fields. What can't be changed is disabled: protocol, how the endpoint is specified, request interval, String matching and Latency graphs. The resource isn't shown.
- Calculated health checks and those of an alarm get the two switches here, because they are not on the form that creates them.
- The form sends the stored settings with what the user changed. The endpoint is one text, but its parts stay as they are stored when the text stays.

### Health check sources

- Table: ID, Name, Status (Creating, Available, Deleting and the failures with their reason), VPC, Subnets, Security groups. "Delete" and "Create health check source".
- The dialog asks for a name, a VPC, two subnets or more, and security groups, which count for all of the subnets.
- The table is read every 3 seconds while a source is created or deleted.
- A source that a health check uses can't be deleted. The dialog says so.

## CIDR collections

In the side nav under "IP-based routing". Built without a capture.

- **List:** Collection name (link), Collection ID, CIDR locations and CIDR blocks (numbers). "Delete", "Create CIDR collection".
- **Create CIDR collection:** Collection name, and one container for each CIDR location with CIDR location name and CIDR blocks, one on each line. "Add CIDR location", "Remove". A collection can start without a location.
- **CIDR collection:** Collection ID, ARN, and the table "CIDR locations" with "Create CIDR location", "Edit" and "Delete". An edit changes the CIDR blocks. The name of a location stays, because records use it.
- A save adds and removes only the CIDR blocks that the user changed, in one call.
- A delete of a collection removes its CIDR locations first, and puts them back when Route 53 refuses it. The dialogs say what happens to records.
- **In a record:** the policy "IP-based" has the field "IP-based" ("Locations that hold IP address ranges in CIDR notation.", placeholder "Choose CIDR location"). Its choices are the locations of each collection and "Default".

## Left out

- "Automatic mode" of the search field.
- "Configure query logging": the emulator keeps the setting but never writes a log.
- Alias targets that Playground has no pages for: Elastic Beanstalk, Global Accelerator, App Runner, AppSync, OpenSearch Service, VPC Lattice, Lambda function URLs and others.
- The chart and the setting of latency on the pages of a health check: the setting is kept, but nothing is measured.
- Registered domains, traffic policies, profiles, the resolver and its DNS firewall.

## Emulator behaviour

- **No DNS server.** A name resolves only inside of the emulator and with `TestDNSAnswer`.
- **Names** come back in lower case, and every character but letters, digits, `-`, `_` and `.` as `\ooo`. Playground shows them readable and sends them readable.
- **A delete isn't compared with the stored values.** In AWS a wrong value is refused. The API of Playground compares them itself.
- **One change** takes up to 1000 values (`Number of records limit of 1000 exceeded`) and 32,000 characters in them (`RDATA character limit of 32000 exceeded`).
- **Values:** the emulator accepts a CAA record without quotation marks and an HTTPS record without a priority, so the form checks them. It checks the values of the other types and its reason is shown as it is. The same value twice is accepted.
- **TXT:** each string needs quotation marks and can have up to 255 characters. Quoting, several strings and blanks come back as they were sent.
- **Policies:** the records of one name and type need the same policy, and weighted ones the same TTL. In AWS a record with another TTL changes that of all; the emulator refuses it. A weighted alias next to a weighted record with values is refused too, with the same reason, although an alias has no TTL. The primary record of a failover needs a health check, or an alias that evaluates its target.
- **Answers:** weighted, failover, multivalue and IP-based records are answered as in AWS. Geolocation knows the place of only a few addresses (`8.8.8.8` is in the United States, `1.1.1.1` in Australia) and gives every other client the default record. For latency, geoproximity and Availability Zone affinity the place of the client doesn't count. Without a resolver IP, latency gives the record of `us-east-1` if there is one, otherwise the one whose record ID comes first, and geoproximity gives the record that is nearest to `us-east-1`, with its bias. With any resolver IP, both give the record whose record ID comes first. The fields of these policies say so in one line.
- **Test record:** the client subnet IP counts more than the resolver IP. IP-based records look only at the client subnet IP. A name without a record answers `NXDOMAIN`, and a name without a record of the type answers `NOERROR` without values.
- **Alias targets** are checked only inside of the hosted zone. A load balancer, a distribution and a custom domain name of API Gateway answer with `127.0.0.1` (their DNS names are `127.0.0.1:<port>`); an S3 website endpoint and a VPC endpoint answer with their name. A distribution answers 421 for a host name that isn't one of its alternate domain names; `*.example.com` doesn't match `www.example.com` there. An alias of type HTTPS to a distribution is accepted, but its answer is empty.
- **Coordinates** can have two decimals, but 90 and 180 none (`90.00` is refused). The emulator answers a wrong one with an XML error, so the form checks them.
- **A hosted zone with records** can't be deleted (`HostedZoneNotEmpty`), with the reason of Route 53.
- **Public DNS fallback** needs a private hosted zone of the advanced tier. Going back to the standard tier is refused while it is on. It has no effect: a Lambda function in the VPC gets the answer of a public hosted zone of the emulator for a name that the private one doesn't have, with the setting on and off. The form says so.
- **Accelerated recovery** goes to `ENABLING` and is `ENABLED` after less than a second. A private hosted zone can't have it.
- **DNSSEC:** a KSK needs a key of KMS with the key spec `ECC_NIST_P256`. Its key policy isn't checked. Its name can have only letters, digits and `_`. The same key can't be used twice in a hosted zone. The last active KSK can't be deactivated while the hosted zone is signed, and an active one can't be deleted. A signed hosted zone can be deleted, which AWS refuses. Answers carry no signatures.
- **Guardrails:** `NS_OCCLUSION_CHECK` and `ALIAS_TARGET_CHECK` refuse a change, with a reason that names the records. `ALIAS_TARGET_CHECK` guards a record that an alias of the same hosted zone points to: it can't be deleted alone. An alias to a target that doesn't exist, such as a load balancer, is not refused. `ACTIVE_RECORD_CHECK` and `ACTIVE_DELEGATION_CHECK` can be switched on but refuse nothing. `NS_FORMAT_CHECK` and `NS_DELEGATION_AUTHORITY_CHECK` can't be switched, read as `DISABLED` and refuse nothing. The three deletion checks need the advanced tier.
- **Tier:** going back to standard is refused while a deletion check is on. The change history is lost then.
- **Change history:** `ListResourceRecordSetChanges` answers with the records of all changes, so Playground picks those of one change itself.
- **Record protections** can exist before their record, and then also refuse to create it.
- **Health checks** ask only what the emulator serves: a load balancer at `localhost` with the port of its listener, and an API at `<api id>.execute-api.us-east-1.amazonaws.com` over HTTPS. Every other endpoint answers "Failure: Connection timed out". A public endpoint with a private IP address is refused.
- **Status:** the metric `HealthCheckStatus` in `AWS/Route53` has a datapoint a minute for every kind of health check, also for a disabled one (1, or 0 when it is inverted). `GetHealthCheckStatus` answers nothing for a disabled health check and for one of an alarm, and refuses a calculated one. So Playground takes the status from the metric. There is no metric for latency or for the share of healthy checkers.
- **Edit of a health check:** the domain name of an endpoint that is specified by it can't be reset. A search string is refused for a health check without string matching. The version makes the emulator refuse a save over a newer state.
- **A health check that a record or a calculated health check uses** can be deleted.
- **Health check sources** go from `CREATE_PENDING` to `CREATE_COMPLETED` in up to 45 seconds. They take tags with the resource type `healthchecksource`.
- **CIDR collections:** the first address of a range is needed (`Invalid CIDR Prefix`). The emulator takes blocks smaller than /24 and /48, which AWS refuses. A block that is in another location of the collection is refused without a reason, so the form checks it. A collection has to be empty before it is deleted. Records don't protect a collection or a location that they use: they stay, and their clients get the answer of the next bigger block or of the default record.
