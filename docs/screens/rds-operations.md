# Aurora and RDS operations screen specs

Dashboard, Events, Event subscriptions, Recommendations and Certificate update of the Amazon RDS console (Wave 4, area `operations`). Labels are verbatim from the real console unless marked "(convention)". The shared chrome, side nav, scope and routes are in `rds.md`; `docs/service-coverage/rds.md` records what is built.

## Captures

Git-ignored (account ids, ARNs, names). Extracted with small Node scripts kept outside the repo; never read whole. The account had no databases, so every captured list is empty.

| File                                         | Screen                                              |
| -------------------------------------------- | --------------------------------------------------- |
| `2026-11-20/rds/01-dashboard.html`           | Dashboard (the same layout as `2026-11-14/rds/01`)  |
| `2026-11-20/rds/16-event-list.html`          | Events, empty                                       |
| `2026-11-20/rds/15-event-subscriptions.html` | Event subscriptions, empty                          |
| `2026-11-20/rds/17-recommendations.html`     | Recommendations, empty, with the split panel closed |

Built without a capture (from console conventions and the AWS documentation's description of the console):

- Create event subscription and Edit event subscription, and the Delete dialog.
- The Recommendations split panel with a recommendation selected, and the Status options.
- The Certificate update page and its dialogs.
- The Service quotas dialog of the dashboard.
- Every list with rows.

## Playground routes

| Path                                  | Page                      |
| ------------------------------------- | ------------------------- |
| `/rds/dashboard`                      | Dashboard (service home)  |
| `/rds/events`                         | Events                    |
| `/rds/event-subscriptions`            | Event subscriptions       |
| `/rds/event-subscriptions/create`     | Create event subscription |
| `/rds/event-subscriptions/:name/edit` | Edit event subscription   |
| `/rds/recommendations`                | Recommendations           |
| `/rds/certificate-update`             | Certificate update        |

## API

| Route                                                 | Emulator                                                                                                                                       | Answers                |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `GET /dashboard`                                      | DescribeDBClusters, DescribeDBInstances, DescribeDBSnapshots, DescribeDBClusterSnapshots, DescribeEvents (24 hours), DescribeAccountAttributes | `{ dashboard }`        |
| `GET /events`                                         | DescribeEvents, every source, the last 24 hours, newest first; whether each source still exists                                                | `{ events }`           |
| `GET /event-subscriptions`                            | DescribeEventSubscriptions                                                                                                                     | `{ subscriptions }`    |
| `POST /event-subscriptions`                           | CreateEventSubscription                                                                                                                        | 201 `{ subscription }` |
| `GET /event-subscriptions/options/sns-topics`         | SNS ListTopics                                                                                                                                 | `{ topics }`           |
| `GET /event-subscriptions/options/source-types`       | DescribeEventCategories, the source types Playground offers                                                                                    | `{ sourceTypes }`      |
| `GET /event-subscriptions/options/sources?sourceType` | The identifiers of that type the emulator accepts as sources                                                                                   | `{ sources }`          |
| `GET /event-subscriptions/:name`                      | DescribeEventSubscriptions by name                                                                                                             | `{ subscription }`     |
| `PATCH /event-subscriptions/:name`                    | ModifyEventSubscription, then RemoveSourceIdentifierFromSubscription and AddSourceIdentifierToSubscription                                     | `{ subscription }`     |
| `DELETE /event-subscriptions/:name`                   | DeleteEventSubscription                                                                                                                        | 204                    |
| `GET /recommendations`                                | DescribeDBRecommendations                                                                                                                      | `{ recommendations }`  |
| `GET /certificates`                                   | DescribeCertificates                                                                                                                           | `{ certificates }`     |
| `PUT /certificates/default`                           | ModifyCertificates `CertificateIdentifier`                                                                                                     | 204                    |
| `DELETE /certificates/default`                        | ModifyCertificates `RemoveCustomerOverride`                                                                                                    | 204                    |
| `POST /certificates/db-instances/:id`                 | ModifyDBInstance `CACertificateIdentifier`, `ApplyImmediately`                                                                                 | 204                    |

The picker routes sit under `options/` so that no subscription name can collide with them.

## Shared chrome

- **Document titles:** "Dashboard", "Event List", "Event Subscriptions", "Recommendations" as captured (`<page> | Aurora and RDS | us-east-1`). Not captured: "Create event subscription", "Edit event subscription", "Certificate update" (convention).
- **Breadcrumbs:** "Aurora and RDS" > "Dashboard", > "Events", > "Event subscriptions", > "Recommendations" as captured. Create and edit add "Create event subscription" / "Edit event subscription"; the certificate page reads "Certificate update" (convention).
- **Lists:** Events, Event subscriptions and Recommendations are tables in a container whose title is an `h1` with the `h2` look (`headingTagOverride`), with a counter, a refresh icon button first in the actions (none on Recommendations), a filter, pagination and the preferences cog.

## Dashboard

Captured layout: a full-width "Welcome" container, then an 8 + 4 column grid. Playground builds the containers the emulator backs.

### Welcome to Aurora and RDS

- Container h2 "Welcome to Aurora and RDS" with "Info", description "Amazon Relational Database Service (Amazon RDS) and Amazon Aurora are fully managed database services that simplify setup, operation, and scaling of relational databases in the cloud."
- Two cards side by side (a 2-column text grid, each card an illustration, a key-label title, a description and a button):
  - "Create with express configuration in seconds": left out (Express configuration is out of scope, `rds.md`).
  - "Create with full configuration", "Create a database with custom configurations and enable features you want across a variety of engines including Aurora (compatible with MySQL & PostgreSQL), MySQL, PostgreSQL, MariaDB, Oracle, Microsoft SQL Server, and IBM Db2. Or use an existing database using restore from S3." with the normal button "Create" (to Create database). Playground names only the engines it serves ("... including Aurora (compatible with MySQL & PostgreSQL), MySQL, PostgreSQL and MariaDB.") and drops the restore sentence and the "Restore from S3" link (out of scope). The illustrations are left out (console artwork).

### Service overview

- Container h2 "Service overview", description "Viewing data from `<region name>` (`<region>`) Region." (Playground: "Viewing data from US East (N. Virginia) (us-east-1) Region.").
- Header action "View service quota" (an external link to the Service Quotas console). Playground has no Service Quotas page, so the button opens a dialog "Service quotas" with DescribeAccountAttributes' quotas: table "Quota name" (the API's name, for example "DBInstances"), "Used", "Quota" (convention); "Close".
- A 4-column text grid of counters (vertical dividers), each a bold label over a large (`display-l`) link: "DB clusters" (to Databases), "DB instances" (to Databases), "Snapshots" (to Snapshots: instance plus cluster snapshots), "Recent events" (to Events: the last 24 hours, as the Events page).

### Left out

| Container                                                                                                        | Why                                                                       |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| "Service health" ("Current status", "Details", "Service is operating normally", "View service health dashboard") | No AWS Health behind the emulator; the EC2 dashboard leaves it out too    |
| "Recommended services", "Recommended for you", "Explore Aurora & RDS"                                            | AWS marketing, videos and a guided tutorial                               |
| "RDS costs"                                                                                                      | Cost Explorer is out of scope (the capture shows "Unable to load")        |
| "Additional information", "Database Preview Environment"                                                         | Links to AWS documentation and marketing pages Playground has no page for |

## Events

- Table header `h1` "Events" with the counter "(0)", no "Info". Action: the refresh icon button.
- Filter placeholder "Filter by event"; pagination; preferences.
- Columns, all sortable, sorted by "Time" descending as captured: "Source", "Type", "Time", "Message".
- Empty state: "No event found".
- No source type or time range filter on the captured page. Playground lists every source's events of the last 24 hours, the console's window (AWS documentation: the console shows the past 24 hours; DescribeEvents keeps 14 days).
- Values (convention): "Source" the identifier, a link to its Playground page while the resource still exists (DB instance, DB cluster, DB snapshot, DB cluster snapshot, DB parameter group, proxy), plain text otherwise (a deleted database's events stay listed); "Type" the source type as the subscription form names it ("Instances", "Clusters", "Snapshots", "Cluster snapshots", "Parameter groups", "Proxies", "Zero-ETL integrations", the API value for any other); "Time" `formatDateTime`.

## Event subscriptions

### List

- Table header `h1` "Event subscriptions" with the counter "(0)", no "Info".
- Actions in order: refresh, "Edit", "Delete", "Create event subscription" (primary). Multi selection (checkboxes, "0 items selected"); "Edit" needs one subscription, "Delete" one or more.
- Filter placeholder "Filter by event subscription".
- Columns, all sortable, sorted by "Name" ascending: "Name", "Status", "Source Type", "Enabled".
- Empty state: "No event subscription found".
- Values (convention): "Name" plain text (there is no details page; "Edit" opens the form), "Status" with a status icon ("Active"), "Source Type" as the Events "Type" column, "-" for a subscription to every source type, "Enabled" "Yes" / "No".

### Delete (convention)

- A modal "Delete event subscription?" ("Delete `<n>` event subscriptions?"), "This event subscription is deleted permanently:" with the names, "Cancel" / "Delete". Success: "Successfully deleted event subscription `<name>`."

### Create event subscription (built without a capture)

From the AWS documentation's walk-through of the console ("Subscribing to Amazon RDS event notification") and console conventions:

- h1 "Create event subscription".
- Container "Details":
  - "Name", description "Name of the Subscription.", constraint "The name must be less than 255 characters." (the API's constraint); Playground also accepts only letters, digits, hyphens and underscores (convention).
  - "Enabled": checkbox "Enable subscription", checked (convention; the list's "Enabled" column).
- Container "Target":
  - "Send notifications to": the console's choice "New email topic" / "Amazon Resource Name (ARN)". Playground offers the ARN only, so the radio is left out (see "Left out").
  - "ARN", description "Choose an existing Amazon SNS topic." (convention): a select of the SNS topics (label the ARN), placeholder "Choose an ARN". No topics: "No topics" with a "Create topic" link to the SNS console page (convention).
- Container "Source":
  - "Source type", description "Source type of resource this subscription will consume events from." (convention): "Instances", "Clusters", "Snapshots", "Cluster snapshots", "Parameter groups", "Proxies", "Zero-ETL integrations" (the source types DescribeEventCategories answers that Playground has pages for).
  - "`<Instances>` to include": radios "All `<instances>`" / "Select specific `<instances>`"; specific shows the multiselect "Specific `<instances>`" with the matching resources (placeholder "Select `<instances>`").
  - "Event categories to include": radios "All event categories" / "Select specific event categories"; specific shows the multiselect "Specific event categories" with the source type's categories (placeholder "Select event categories").
- Footer "Cancel", "Create" (primary). Validation (convention): "Enter a name.", the name rules, "Choose an SNS topic.", "Choose a source type.", "Select at least one `<instance>`." and "Select at least one event category." for the specific choices.
- Success opens the list with "Successfully created event subscription `<name>`." (convention).

### Edit event subscription (built without a capture)

- h1 "Edit event subscription"; the create form with the subscription's values and the name read-only. A subscription without a source type (created through the API) asks for one only when its sources or categories are changed.
- The AWS documentation names the save button "Edit"; Playground uses it as the primary button ("Cancel", "Edit").
- It sends only the changed settings; without a change it sends nothing. Another source type replaces the sources and the categories. The save is refused with a warning ("The event subscription changed since you opened this page.") when the source type changed elsewhere, or when one change chose all sources (or categories) and the other a list. The choice stays, the settings that were left alone show their new values, and the warning names what a second save replaces.
- When one of the calls fails, the subscription is put back as it was.
- It sends ModifyEventSubscription with the topic, the source type (always: see "Emulator behaviour"), the categories (an empty list for all) and Enabled, then removes the source identifiers that are gone and adds the new ones.
- Success returns to the list with "Successfully modified event subscription `<name>`."; a missing subscription shows "Event subscription not found", "The event subscription `<name>` does not exist.", "Go to Event subscriptions".

## Recommendations

### List

- Table header `h1` "Recommendations" with the counter "(0)" and "Info", description "The list of recommendations which include best practices for resource configuration, threshold-based insights when collecting detailed per-query and database counter metrics with retention longer than 7 days, and anomalous DB load detection when DevOps Guru for RDS is turned on."
- Actions: "View details" (primary, disabled until one recommendation is selected), "Apply" (button dropdown), "Dismiss". Playground keeps "View details" (it opens the split panel) and leaves out "Apply" and "Dismiss" (see "Left out").
- Filter row: a property filter "Filter by text or property (example: Severity)" (4 of 12 columns), a select "Status" with "Active" (2 columns), "Last modified" with a date range picker "Last 3 months" (6 columns).
  - Properties (convention): "Severity", "Category", "Resource identifier", "Detection", "Recommendation"; free text matches them all.
  - Status options (convention, the API's statuses): "Active", "Pending", "Resolved", "Dismissed", "All".
  - Date ranges (convention): "Last 1 week", "Last 1 month", "Last 3 months", "Last 6 months", or an absolute range; it filters on "Last modified".
- Multi selection (checkboxes). Columns: "Severity" (sorted ascending: High, Medium, Low, Informational), "Detection", "Recommendation", "Impact", "Category", "Start time", "Last modified", "Resource identifier". "Detection" and "Recommendation" are not sortable, as captured.
- Empty state: "No active recommendations", "There are no active recommendations for the given time range.", button "View all recommendations" (sets Status to "All" and clears the time range). With other filters it reads "No matches" (convention).
- Values (convention): severity with a status icon ("High" red, "Medium" amber, "Low" and "Informational" blue), "Detection" and "Recommendation" the recommendation type's short texts, "Impact", "Category" capitalised ("Reliability"), times `formatDateTime`, "Resource identifier" a link to the DB instance or cluster.

### Split panel (built without a capture)

- Captured closed, header "0 recommendations selected". Several selected: "`<n>` recommendations selected". One selected: header the detection, then "Details" key-value pairs: "Severity", "Status", "Category", "Resource identifier", "Start time", "Last modified", "Detection" (the full text), "Reason", "Recommendation", "Description", "Impact", "Recommended actions" (each action's title and description).

## Certificate update (built without a capture)

From the AWS documentation ("Rotating your SSL/TLS certificate": "choose Certificate update ... Choose the DB instance that you want to update. You can schedule the certificate rotation for your next maintenance window by choosing Schedule. Apply the rotation immediately by choosing Apply now.") and console conventions:

- h1 "Certificate update", description "Rotate the certificate authority (CA) of your DB instances, and choose the CA that new DB instances use." (convention).
- Table "Databases (`<n>`)" (the console lists "Databases requiring certificate update"; the emulator's CAs are valid until 2061 or later, so Playground lists every DB instance). Single selection. Actions: refresh, "Schedule", "Apply now" (primary). Filter "Filter databases". Columns: "DB identifier" (link), "Status", "Engine", "Certificate authority", "Certificate authority date" (the CA's expiry), "DB instance certificate expiration date", "Scheduled certificate authority" (a rotation waiting for the maintenance window, "-" for none). Empty: "No databases", "You don't have any DB instances."
- "Schedule" and "Apply now" open a dialog "Rotate certificate for `<id>`": "Certificate authority" select (each CA with "Expiry: `<date>`", the default for new DB instances marked "(default)" and listed first and preselected; the current CA is not offered, and the description reads "Current certificate authority: `<ca>`"), and the text "The new certificate authority is applied during the next scheduled maintenance window (`<window>`)." or "The new certificate authority is applied immediately. When your CA certificate is rotated, the operation restarts your DB instance."; "Cancel" / "Schedule" or "Apply now". Success: "Rotating the certificate of `<id>` to `<ca>`." / "Scheduled the certificate rotation of `<id>` to `<ca>`.".
- Table "Certificate authorities (`<n>`)": single selection; actions "Remove override" (enabled while an override is set) and "Set as default" (primary, for new DB instances). Columns: "Certificate authority", "Type", "Valid from", "Certificate authority date", "Default for new DB instances" ("Yes" / "-"), "Override" ("Yes" when set by ModifyCertificates, "-" otherwise). Success: "`<ca>` is now the default certificate authority for new DB instances." / "Removed the override; new DB instances use `<ca>`."

## Left out

| Item                                                                                                                                   | Why                                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard "Create with express configuration", "Restore from S3"                                                                       | Out of scope (`rds.md`)                                                                                                                                                                                               |
| Dashboard Service health, recommended services and articles, tutorial, RDS costs, Additional information, Database Preview Environment | See "Dashboard"; no data behind them                                                                                                                                                                                  |
| Recommendations "Apply" and "Dismiss"                                                                                                  | ModifyDBRecommendation is a stub (501)                                                                                                                                                                                |
| "New email topic" (event subscription target)                                                                                          | It creates an SNS topic with email subscriptions; the emulator sends no email, and its event subscriptions publish nothing to their topic (see "Emulator behaviour"), so the topic would never receive a notification |
| Source types "Security groups", "Custom engine versions", "Blue/Green deployments", "Shard groups"                                     | DB security groups are EC2-Classic (the emulator does not even check the identifiers); custom engine versions, Blue/Green deployments and Limitless shard groups are out of scope                                     |
| Default parameter groups as event sources                                                                                              | The emulator refuses identifiers with a period (`default.postgres16`); see "Emulator behaviour"                                                                                                                       |

## Emulator behaviour

Probed on release 1.0.553 (2026-11-21, `lc-rds-operations-probe-*`, deleted afterwards), beyond `rds.md`:

- **Event subscriptions publish nothing.** With an SNS topic whose SQS subscriber has a policy that allows SNS (a direct Publish to the topic arrives), a subscription to every DB instance event, and a create, stop, start and CA change of an instance, the queue received no message within 6 seconds of each, whether the subscription named the instance or not. Playground keeps event subscriptions (they are stored and listed) and says nothing about delivery.
- **CreateEventSubscription:** answers `Status` `active` at once. A duplicate name answers `SubscriptionAlreadyExistFault` (400, "Subscription already exists"; the name lacks the "s" of the `AlreadyExistsFault` pattern, so `errors.ts` maps it by name to 409); a missing topic `SNSTopicArnNotFoundFault` (404); an unknown category `SubscriptionCategoryNotFoundFault` (404, "Category : nope not found for source type db-instance."); source ids without a source type `InvalidParameterCombination` "If SourceIds are supplied, SourceType must also be provided."; a missing source `SourceNotFoundFault` (404, "Could not find source :`<id>`"); an unknown source type `InvalidParameterValue` listing the eleven valid types. Names keep their case and may hold underscores. No source type subscribes to every source.
- **Source identifiers:** validated per type for db-instance, db-cluster, db-snapshot, db-cluster-snapshot, db-parameter-group (DB parameter groups only; a DB cluster parameter group is not found), db-proxy and zero-etl (the integration's name; its ARN is refused). Every identifier must pass the identifier rule ("Identifiers must begin with a letter; must contain only ASCII letters, digits, and hyphens; and must not end with a hyphen or contain two consecutive hyphens."), so `default.postgres16` cannot be a source. db-security-group accepts any identifier.
- **ModifyEventSubscription:** categories without `SourceType` answer `InvalidParameterCombination` "If SourceType is null, Categories must also be null."; an empty `EventCategories` list stores "all categories"; changing `SourceType` keeps the old source ids (Playground removes them). AddSourceIdentifierToSubscription of an id already there succeeds; RemoveSourceIdentifierFromSubscription of one that is not answers `SourceNotFoundFault` "Source id `<id>` is not subscribed to event subscription `<name>`." DeleteEventSubscription answers the subscription with `Status` `deleting`; it is gone from the next describe.
- **Events:** DescribeEvents without a source answers every source's events oldest first, 100 per page with a `Marker`; `Duration`, `StartTime`/`EndTime` and `EventCategories` filter. Recorded on this release: "DB instance created" (creation), "DB instance restarted" (availability), "DB instance stopped", "DB instance started" (notification), "DB instance deleted" (deletion), "DB cluster created" / "DB cluster deleted", "Creating manual snapshot" / "Manual snapshot deleted" (db-snapshot). A CA change, a proxy or an integration records nothing.
- **Recommendations:** each has `TypeId`, `Severity` (high, medium, low, informational), `Category` (reliability, security, operational excellence, performance efficiency), `Status` `active`, `Source` "RDS", short `TypeDetection` and `TypeRecommendation` texts, a longer `Detection` and `Reason` naming the resource's ARN, `Description`, `Impact`, `CreatedTime`, `UpdatedTime` and one `RecommendedActions` entry (the API operation and parameters that would fix it). An instance gets six: deletion-protection-turned-off (low), enhanced-monitoring-turned-off (low), performance-insights-turned-off (informational), publicly-accessible (high), single-az-deployment (medium), storage-not-encrypted (high). They disappear with their resource.
- **Certificates:** each CA has `ValidFrom` 2021-05-24 and `ValidTill` 2061 (rsa2048) or 2121 (rsa4096, ecc384). `CertificateDetails.ValidTill` of an instance is its create time plus one year and does not change with the CA (`rds.md` "updates ... ValidTill" did not reproduce). ModifyDBInstance with an unknown `CACertificateIdentifier` is accepted (Playground offers only DescribeCertificates' CAs). Without `ApplyImmediately` the CA waits in `PendingModifiedValues.CACertificateIdentifier`, which no maintenance window ever applies. With it the instance goes `modifying` for about 330 ms and lists the new CA in `PendingModifiedValues` meanwhile, so the "Scheduled certificate authority" column shows it briefly.
- **ModifyCertificates works:** `CertificateIdentifier` makes that CA `DefaultCertificateForNewLaunches` (with `CustomerOverride` true and `CustomerOverrideValidTill`), and a new instance gets it; `RemoveCustomerOverride` restores `rds-ca-rsa2048-g1`. Neither parameter: `InvalidParameterCombination`; an unknown CA: `CertificateNotFoundFault` (404).
- **Account attributes:** DescribeAccountAttributes counts only custom parameter groups (`DBParameterGroups` 0 with 68 default groups); Playground counts the dashboard's resources with the describe calls instead.
