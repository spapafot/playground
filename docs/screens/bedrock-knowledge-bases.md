# Amazon Bedrock: Knowledge Bases (KB)

The knowledge-bases area of the Bedrock console (see `bedrock.md` for the shared chrome, side navigation, scope and the service-wide emulator behaviour). Labels are verbatim from the real console unless marked "(convention)".

## Captures

Saved console pages of 2026-11-20:

- `25-knowledge-bases.html`: the Knowledge Bases (KB) list with the "How it works" panel, empty.
- `26-create-managed-knowledge-base.html`: the "Create Managed Knowledge Base (KB)" form, nothing expanded.

`agentcore/05-knowledge-bases.html` shows the same list from AgentCore; that page belongs to the AgentCore spec.

## Routes

| Route                                                     | Page                                 | Capture |
| --------------------------------------------------------- | ------------------------------------ | ------- |
| `/bedrock/knowledge-bases`                                | Knowledge Bases (KB)                 | 25      |
| `/bedrock/knowledge-bases/create-knowledge-base-managed`  | Create Managed Knowledge Base (KB)   | 26      |
| `/bedrock/knowledge-bases/:id`                            | Knowledge Base details               | none    |
| `/bedrock/knowledge-bases/:id/edit`                       | Edit Knowledge Base                  | none    |
| `/bedrock/knowledge-bases/:id/data-sources/create`        | Add data source                      | none    |
| `/bedrock/knowledge-bases/:id/data-sources/:dataSourceId` | Data source details and sync history | none    |

The create path copies the console's hash route (`#/knowledge-bases/create-knowledge-base-managed`).

API (`/api/bedrock`): `GET`/`POST /knowledge-bases`, `GET`/`PATCH`/`DELETE /knowledge-bases/:id`, `GET`/`PUT /knowledge-bases/:id/tags`, `GET`/`POST /knowledge-bases/:id/data-sources`, `GET`/`DELETE /knowledge-bases/:id/data-sources/:dataSourceId`, `GET`/`POST .../data-sources/:dataSourceId/ingestion-jobs`, `POST .../ingestion-jobs/:jobId/stop`. `GET /knowledge-bases` answers `{ knowledgeBases: [{ id, name, description, status, type, updatedAt, createdAt, arn, dataSourceCount, lastSyncedAt, lastSyncWarningCount }] }`; the AgentCore console reads it too, so keep those fields.

## Knowledge Bases (KB) list

- **Document title:** `Knowledge Base | AmazonBedrock | <region>` (sic); Playground: `Knowledge Base | Amazon Bedrock | us-east-1`.
- **Breadcrumbs:** "Amazon Bedrock" > "Knowledge Bases (KB)".
- **Header:** h1 "Knowledge Bases (KB)".
- **"How it works"** (an expandable container, expanded, with "Info"), three columns, each with an illustration:
  1. "1. Create a KB": "Create a KB using either a Managed KB with native connectors, parsing, vector storage, and embeddings, or bring your own vector store for greater control over indexing and retrieval. Connect data sources and keep them synchronized to ensure they are retrieval ready." Button "Create Managed KB" (normal split button with a dropdown).
  2. "2. Integrate with agents through Gateway": "Use your KB within any application or add it as an AgentCore Gateway target to make it available to your agents. Leverage strategies like Agentic Retrieval to access relevant information from your data and support complex, multi-step workflows." ("AgentCore Gateway" is a link.)
  3. "3. Assess performance": "Test your KB to validate retrieval quality pre-deployment, then monitor retrieval metrics, sessions, traces, and spans to understand the performance, latency, and reliability of your KB from development through production." Link "View observability".
- **Table:** h2 "Knowledge Bases (KB)", description "View and manage your KBs. Select up to 5 KBs to test retrieval strategies."
  - Actions in order: "Test", "Use with Amazon Quick" (disabled), "Create Managed KB" (primary split button with a dropdown), an icon-only "more actions" dropdown (items not captured).
  - Filter: placeholder "Find KB" (a property filter, aria "Filter by attributes or search by keyword"); pagination and preferences on the right.
  - Multi selection ("0 items selected").
  - Columns: Name, Status, Type, Data sources, Creation time, Last sync date, Last sync warnings (all sortable).
  - Empty state: "No Knowledge Base" / "No Knowledge Base to display", button "Create Managed KB".

## Create Managed Knowledge Base (KB)

- **Document title:** `Knowledge Base | AmazonBedrock | <region>`; Playground: `Create Managed Knowledge Base (KB) | Amazon Bedrock | us-east-1`.
- **Breadcrumbs:** "Amazon Bedrock" > "Knowledge Bases (KB)" > "Create Managed Knowledge Base (KB)". The side navigation is closed.
- **Header:** h1 "Create Managed Knowledge Base (KB)".
- **KB details** (container):
  - "KB name", placeholder "Enter name", default `knowledge-base-quick-start-<5 random lowercase letters and digits>`; constraint "Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen). Character count: <n>/100."
  - "Additional configurations" (expandable, collapsed; content not captured).
- **Data source** (container), description "Select the type of data source to connect to your KB. You may add additional data sources once your KB is created."
  - "Data source name", placeholder "Enter name", default `<KB name>-data-source`; constraint "Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen). The name can have up to 100 characters."
  - "Data source type" (tiles): Amazon S3, SharePoint Online, Confluence Cloud, Google Drive, Web Crawler, Box, ServiceNow, One Drive, Confluence Data Center, Zendesk, Salesforce, Dropbox, Custom.
  - "Data source location": "This AWS account", "Other AWS account".
  - "S3 URI": "Enter the S3 bucket location containing your source files. To enhance search relevance and filtering capabilities, you can include metadata by adding a .metadata.json file for each source file." An S3 resource selector with "View" and "Browse S3".
  - "Additional configurations - optional" (expandable), holding: "Access control list" ("Crawl Access Control Lists (ACLs)": "Identity crawlers crawl ACLs when enabled. ACL crawling configuration can't be updated after data source creation. To change ACL configuration, create a new data source with your desired settings." Enable / Disable); "Content parsing and chunking" ("Customize the content parsing and chunking workflow by defining your preferred parsing and chunking methods."); "Sync schedule" ("Set how often your data source syncs. You can track sync jobs from the data source details page."); "S3 prefix filter patterns - optional (0)" ("Add S3 key prefixes to include or exclude specific paths from the data source. You can add up to 25 prefixes. If there is a conflict, the excluded prefix takes precedence. If no prefixes are specified, all paths are crawled."); "Specific files - optional (0)" ("Add file extensions to include or exclude specific files from the S3 data source. You can add up to 25 patterns. ...").
- **Log deliveries - Application logs - optional**: "Configure log delivery to multiple destinations." "To Amazon CloudWatch Logs" with "Destination log group", "Add" ("You can configure up to 3 log deliveries.").
- **Advanced configurations - optional** (expandable, collapsed; content not captured).
- **Footer:** "Cancel", "Create Knowledge Base".

## Built without a capture

- **List:**
  - The capture's list is empty. Status and type labels are the API values in sentence case: "Active", "Creating", "Updating", "Deleting", "Failed"; types "Managed", "Vector store", "Kendra GenAI index", "Structured data store" (convention).
  - "Last sync date" is the latest start time among the data sources' last syncs; "Last sync warnings" adds up the warnings (failure reasons) of each data source's last sync, "-" when nothing was synced (convention).
  - The icon-only dropdown (aria "More actions") holds "Edit" (one KB selected) and "Delete" (one or more; convention).
  - Delete: "Delete Knowledge Base?" (or "Delete <n> Knowledge Bases?"), "To confirm deletion, type "delete" in the field.", button "Delete"; the list shows "Deleting" until the emulator drops the KB.
  - The list refreshes every 2 seconds while a KB is creating, updating or deleting.
  - The table title has the Playground counter ("(0)"); the capture's empty list shows none. "Create Managed KB" in the header and the empty state is a primary button (the console's split button without its dropdown); the "How it works" one is a normal button, as captured.
- **Create form:**
  - "Additional configurations" (the KB details container's footer, collapsed; it opens by itself when a field in it is wrong) holds "KB description - optional", "IAM permissions" (the shared service role field, "Create and use a new service role" with `AmazonBedrockExecutionRoleForKnowledgeBase_<4 random characters>` or "Use an existing service role") and "Tags - optional" (convention; the capture's section was collapsed).
  - "Data source type" offers only "Amazon S3". The S3 URI field is the shared one (placeholder "s3://bucket-name/prefix/object", "Browse S3"); the URI's path becomes the data source's single inclusion prefix (`s3://bucket/docs/` reads only `docs/`).
  - "Create Knowledge Base" creates the role (when new), the KB, then its data source, and opens the KB page with "Knowledge Base <name> created." A data source that fails is reported on the KB page ("Failed to create the data source"); the KB stays.
  - A role created by a submit that then failed is kept and chosen as the existing role, so a second submit does not create another.
- **Knowledge Base details** (`:id`): h1 the KB name; actions "Delete", "Edit" (primary).
  - "Knowledge Base overview" (key-value pairs): Knowledge Base name, Knowledge Base ID (copy), Status, Type, Knowledge Base ARN (copy), Service role (copy), Embedding model ("Managed" or the custom model ARN), Description, Creation time, Last updated time. A red alert lists the failure reasons of a FAILED KB.
  - "Data source (<n>)" table, single selection; actions "Delete", "Sync", "Add" (primary). Columns: Data source name (link), Status, Source link (the S3 URI), Last sync time, Last sync status, Last sync warnings. Empty state "No data source" / "Add a data source to sync content into this Knowledge Base." with "Add". Delete asks "Delete data source <name>?" with the typed "delete".
  - "Tags (<n>)" with "Manage tags" (the shared tags editor in a modal, "Save changes").
  - The page refreshes every 2 seconds while the KB, a data source or a sync is in a transitional status.
- **Edit Knowledge Base** (`:id/edit`): "KB details" with "KB name", "KB description - optional" and "IAM permissions" (the current role chosen); footer "Cancel", "Save changes". Only a changed field is sent; a failure shows above the buttons. Success: "Knowledge Base <name> updated." and back to the KB page, which shows "Updating" until the emulator answers "Active".
- **Add data source** (`:id/data-sources/create`): the create form's "Data source" container alone; footer "Cancel", "Add data source". Success: "Data source <name> added." and back to the KB page.
- **Data source details** (`:id/data-sources/:dataSourceId`): h1 the data source name; actions "Delete", "Sync" (primary).
  - "Data source overview": Data source name, Data source ID (copy), Status, Knowledge Base (link), Data source type ("Amazon S3"), Source link (copy), Data deletion policy ("Delete" / "Retain"), Description, Creation time, Last updated time.
  - "Sync history (<n>)" table, newest first, single selection; actions refresh and "Stop" (enabled for a "Starting" or "In progress" sync; it stops at once: "Stopping sync <id>."). Columns: Sync ID, Status, Start time, Last updated time, Source files, Metadata files, Added, Modified, Deleted, Failed, Warnings. Empty state "No sync history" / "Sync the data source to ingest its content.".
  - Sync: "Sync started for <name>." The table refreshes every 2 seconds until the sync ends.
- **Breadcrumbs** after "Knowledge Bases (KB)": the KB name (the id until it loads), then "Edit", "Add data source" or the data source name.

## Left out

| Console item                                               | Why                                                                                                                                                                                     |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Test" (list), the retrieval test, "Select up to 5 KBs..." | `Retrieve` on a managed KB answers 424 `DependencyFailedException` (no vector store). The table description keeps only its first sentence.                                              |
| "Use with Amazon Quick"                                    | Amazon Quick is not in the emulator (the button is disabled in the console too).                                                                                                        |
| "Create Managed KB" dropdown items                         | Not captured; they create vector store, Kendra and structured data KBs, which need stores Playground does not create. The button is a plain button.                                     |
| "AgentCore Gateway" link, "View observability"             | Playground has no Gateway target or observability page; the step text stays without the links.                                                                                          |
| "How it works" illustrations                               | Console artwork.                                                                                                                                                                        |
| Property filter                                            | A text filter with the same placeholder ("Find KB") matches name, status and type.                                                                                                      |
| Data source types other than Amazon S3                     | `CUSTOM` and `S3` data sources are refused on managed KBs; the SaaS connectors (SharePoint, Confluence, Google Drive, ...) need credentials and a service the emulator does not reach.  |
| "Data source location" ("Other AWS account")               | The emulator has one account.                                                                                                                                                           |
| S3 resource selector "View"                                | The shared S3 field has "Browse S3" only.                                                                                                                                               |
| Data source "Additional configurations - optional"         | ACL crawling, parsing and chunking, sync schedule, prefix and file filters were not probed on managed connectors; the emulator takes one inclusion prefix, which comes from the S3 URI. |
| "Log deliveries - Application logs"                        | Vended log delivery (CloudWatch Logs delivery sources) is not part of the Bedrock API.                                                                                                  |
| "Advanced configurations - optional"                       | Not captured.                                                                                                                                                                           |
| Edit data source                                           | Not built yet (`UpdateDataSource` works).                                                                                                                                               |

## Emulator behaviour

Probed 2026-11-20 on release 1.0.533 (see also `bedrock.md` "Write probe" and the probe a07 to a07c).

- `CreateKnowledgeBase` type `MANAGED` with `managedKnowledgeBaseConfiguration.embeddingModelType` `MANAGED`: `CREATING` > `ACTIVE` in about a second. Names follow `^([0-9a-zA-Z][_-]?){1,100}$`; a duplicate name is `ConflictException` (409). The role ARN is required but not checked against IAM (an unknown role works). An empty description is refused (length at least 1).
- `ListKnowledgeBases` returns id, name, description, status and updatedAt only; Playground reads the type and creation time from `GetKnowledgeBase` and the data source count and last syncs from `ListDataSources` and `ListIngestionJobs`. Ids follow `^[0-9a-zA-Z]{10}$` (another id answers 400).
- `UpdateKnowledgeBase` needs `knowledgeBaseConfiguration` (400 without it), so Playground sends back the one `GetKnowledgeBase` returns. It goes `UPDATING` > `ACTIVE` in about a second; leaving out the description clears it. A second update while `UPDATING` is accepted.
- `DeleteKnowledgeBase` answers `DELETING`; the KB stays listed as `DELETING` for 2 to 3 seconds, then answers 404. `ListKnowledgeBases` can drop it a moment before `GetKnowledgeBase` answers 404, so a check right after the list empties can still read it. Its data sources go with it. Deleting a missing KB succeeds.
- Tags: `TagResource`, `UntagResource` and `ListTagsForResource` work with the KB ARN; a missing KB is 404.
- Managed KBs accept only `MANAGED_KNOWLEDGE_BASE_CONNECTOR` data sources (`S3` and `CUSTOM` are "Unsupported data source type for MANAGED knowledge base type."). With `s3Configuration.bucketArn` (and at most one `inclusionPrefixes` entry) the data source is `AVAILABLE` at once and a sync really reads the bucket (documents scanned and indexed). With `connectorParameters` `{ type: "S3", ... }` the data source goes `CREATING` > `FAILED`, and a failed data source refuses a sync (409 `ConflictException`). The bucket is not checked: a missing bucket syncs `COMPLETE` with 0 documents. Two data sources may share a name. The data source can be created while the KB is still `CREATING`.
- `StartIngestionJob` runs `STARTING` > `COMPLETE` in under a second; a second sync while one runs is 409 `ConflictException` ("... is already in progress ..."). `StopIngestionJob` goes `STOPPING` > `STOPPED`; stopping a finished sync is 400 ("Ingestion job is already in a terminal state: COMPLETE."). `ListIngestionJobs` sorts by `STARTED_AT` (ascending by default), filters by `STATUS` and pages with `maxResults`.
- `DeleteDataSource` answers `DELETING`; the data source is listed as `DELETING` for about 2 seconds and then 404. A deleting data source refuses a sync (404). Deleting a missing data source is 404 (unlike KBs).
- `ListKnowledgeBaseDocuments` lists the indexed S3 objects after a sync (not shown; the console shows documents only on the data source page of a vector KB).
