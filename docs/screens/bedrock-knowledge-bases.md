# Amazon Bedrock: Knowledge Bases (KB)

The knowledge-bases area of the Bedrock console (see `bedrock.md` for the shared chrome, side navigation, scope and the service-wide emulator behaviour). Labels are verbatim from the real console unless marked "(convention)".

## Captures

Saved console pages of 2026-11-20:

- `25-knowledge-bases.html`: the Knowledge Bases (KB) list with the "How it works" panel, empty.
- `26-create-managed-knowledge-base.html`: the "Create Managed Knowledge Base (KB)" form, nothing expanded.

Saved console pages of 2026-12-24: the "Create Managed KB" menu and the four steps of "Create Knowledge Base (KB) with vector store" (each chunking strategy, the foundation model parser, the advanced settings, the embeddings model with its dimensions, a new store on Amazon S3 Vectors and the review).

Saved console pages of 2026-12-28:

- "Test Knowledge Base (KB)" for a KB on S3 Vectors, with each part of the configurations, the open details and the model dialog, without a question.
- "Test Knowledge Base (KB)" for a managed KB: the answers of both agentic APIs and of standard retrieval, the open details with source chunks and trace, and the dialog "Add Managed KB".
- The page of a managed KB with its "Delete Knowledge Base" dialog, the page of a custom data source (empty, with its menu, and with a document), "Add documents directly" (upload and inline), and the create form of a managed KB with everything open.

`agentcore/05-knowledge-bases.html` shows the same list from AgentCore; that page belongs to the AgentCore spec.

## Routes

| Route                                                                              | Page                                         | Capture    |
| ---------------------------------------------------------------------------------- | -------------------------------------------- | ---------- |
| `/bedrock/knowledge-bases`                                                         | Knowledge Bases (KB)                         | 25         |
| `/bedrock/knowledge-bases/create-knowledge-base-managed`                           | Create Managed Knowledge Base (KB)           | 2026-12-28 |
| `/bedrock/knowledge-bases/create-knowledge-base-vector-store`                      | Create Knowledge Base (KB) with vector store | 2026-12-24 |
| `/bedrock/knowledge-bases/:id`                                                     | Knowledge Base details                       | 2026-12-28 |
| `/bedrock/knowledge-bases/:id/edit`                                                | Edit Knowledge Base                          | none       |
| `/bedrock/knowledge-bases/:id/test`                                                | Test Knowledge Base (KB)                     | 2026-12-28 |
| `/bedrock/knowledge-bases/:id/data-sources/create`                                 | Add data source                              | none       |
| `/bedrock/knowledge-bases/:id/data-sources/:dataSourceId`                          | Data source details, documents, sync history | 2026-12-28 |
| `/bedrock/knowledge-bases/:id/data-sources/:dataSourceId/documents/create`         | Add documents directly                       | 2026-12-28 |
| `/bedrock/knowledge-bases/:id/data-sources/:dataSourceId/documents/create-from-s3` | Add S3 documents                             | none       |

The create path copies the console's hash route (`#/knowledge-bases/create-knowledge-base-managed`). The path of the vector store wizard is ours.

`POST /knowledge-bases` takes `type` `MANAGED` or `VECTOR`. A `VECTOR` request names the embeddings model and `vectorStore`: `{ method: "QUICK_CREATE", dimension, kmsKeyArn? }` or `{ method: "EXISTING", indexArn }`.

`POST .../data-sources` takes `type` `S3` (with `s3Uri`) or `CUSTOM`. `POST .../documents` takes up to 10 documents: `{ source: "TEXT", id, text }`, `{ source: "FILE", id, mimeType, contentBase64 }` or `{ source: "S3", id?, s3Uri }` (without `id` for an Amazon S3 data source). `POST .../documents/delete` takes `{ dataSourceType, ids }`.

API (`/api/bedrock`): `GET`/`POST /knowledge-bases`, `GET`/`PATCH`/`DELETE /knowledge-bases/:id`, `GET`/`PUT /knowledge-bases/:id/tags`, `POST /knowledge-bases/:id/retrieve`, `POST /knowledge-bases/:id/retrieve-and-generate`, `GET`/`POST /knowledge-bases/:id/data-sources`, `GET`/`DELETE /knowledge-bases/:id/data-sources/:dataSourceId`, `GET`/`POST .../data-sources/:dataSourceId/ingestion-jobs`, `POST .../ingestion-jobs/:jobId/stop`, `GET`/`POST .../data-sources/:dataSourceId/documents`, `POST .../documents/delete`. `GET /knowledge-bases` answers `{ knowledgeBases: [{ id, name, description, status, type, updatedAt, createdAt, arn, dataSourceCount, lastSyncedAt, lastSyncWarningCount }] }`; the AgentCore console reads it too, so keep those fields.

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
  - "Additional configurations" (expandable, collapsed): "KB description - optional" ("Character count: <n>/200."), "Embeddings model" ("Managed embeddings model - recommended" / "Bedrock embeddings model"), "IAM Permissions" ("Select the correct permissions to access other AWS services or perform actions needed for this resource."), "KMS key for managed vector store", "User identity for retrieval".
- **Data source** (container), description "Select the type of data source to connect to your KB. You may add additional data sources once your KB is created."
  - "Data source name", placeholder "Enter name", default `<KB name>-data-source`; constraint "Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen). The name can have up to 100 characters."
  - "Data source type" (tiles): Amazon S3, SharePoint Online, Confluence Cloud, Google Drive, Web Crawler, Box, ServiceNow, One Drive, Confluence Data Center, Zendesk, Salesforce, Dropbox, Custom.
  - "Data source location": "This AWS account", "Other AWS account".
  - "S3 URI": "Enter the S3 bucket location containing your source files. To enhance search relevance and filtering capabilities, you can include metadata by adding a .metadata.json file for each source file." An S3 resource selector with "View" and "Browse S3".
  - "Additional configurations - optional" (expandable), holding: "Data source description" ("Character count: <n>/200."); "Access control list" ("Crawl Access Control Lists (ACLs)": "Identity crawlers crawl ACLs when enabled. ACL crawling configuration can't be updated after data source creation. To change ACL configuration, create a new data source with your desired settings." Enable / Disable); "Content parsing and chunking" ("Customize the content parsing and chunking workflow by defining your preferred parsing and chunking methods."); "Sync schedule" ("Set how often your data source syncs. You can track sync jobs from the data source details page."); "S3 prefix filter patterns - optional (0)" ("Add S3 key prefixes to include or exclude specific paths from the data source. You can add up to 25 prefixes. If there is a conflict, the excluded prefix takes precedence. If no prefixes are specified, all paths are crawled."); "Specific files - optional (0)" ("Add file extensions to include or exclude specific files from the S3 data source. You can add up to 25 patterns. ...").
- **Log deliveries - Application logs - optional**: "Configure log delivery to multiple destinations." "To Amazon CloudWatch Logs" with "Destination log group", "Add" ("You can configure up to 3 log deliveries.").
- **Advanced configurations - optional** (expandable, collapsed): "Content indexing" with "Default indexing" and "Advanced indexing".
- **Footer:** "Cancel", "Create Knowledge Base".

## Create Knowledge Base (KB) with vector store

Opened from the menu of the "Create Managed KB" split button:

- "Bedrock-managed KB": "Managed KB - recommended" ("Build a managed vector store with agentic retrieval and data connectors while AWS handles the retrieval pipeline.").
- "Self-managed KB": "Unstructured Vector Store KB" ("Build your own vector retrieval pipeline for unstructured content with full control over indexing and ranking.").

A wizard with four steps; the submit button is "Create Knowledge Base".

1. **Provide Knowledge Base details**
   - "KB details": "KB name" (placeholder "Enter name", up to 100 characters), "KB description - optional" (placeholder "Enter description", up to 200 characters).
   - "IAM permissions": "Certain permissions are necessary to access other services or perform actions in order to create this resource."
   - "Choose data source type": "Select the data source type that you want to configure in the next step. You may add additional data sources once your Knowledge Base is created." "Amazon S3": "Object storage service that stores data as objects within general purpose buckets. Add up to 5 buckets as data sources."
   - "Tags": "A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs."
2. **Configure data source** ("Configure for the chosen data source"), container "Data source: <name>" ("Provide details to connect Amazon Bedrock to your S3 data source.")
   - "Data source name" and "S3 URI", as in the managed form.
   - "Parsing strategy": "The Amazon Bedrock Default parser handles common text formats, while specialized parsers are needed for other content types. Any remaining non-parseable content is processed according to the chosen embedding model's capabilities." Tiles "Amazon Bedrock default parser", "Amazon Bedrock Data Automation as parser" and "Foundation models as a parser", each with "Data parsed:" and "Parser output:".
   - With a foundation model: "Choose foundation model for parsing" ("Select model") and "Instructions for the parser - optional".
   - "Chunking strategy": "Chunking breaks down the text into smaller segments before embedding. The chunking strategy can't be modified after you create the data source."

     | Strategy              | Fields and defaults                                                                                                                                                           |
     | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
     | Default chunking      | None                                                                                                                                                                          |
     | Fixed-size chunking   | "Max tokens" 300 (20 to 8192), "Overlap percentage between chunks" 20 (1 to 99)                                                                                               |
     | Hierarchical chunking | "Max parent token size" 1500, "Max child token size" 300 (1 to 8192 each), "Overlap tokens between chunks" 60 (1 or more)                                                     |
     | Semantic chunking     | "Max buffer size for comparing sentence groups" 0 (0 or 1), "Max token size for a chunk" 300 (20 to 8192), "Breakpoint threshold for sentence group similarity" 95 (50 to 99) |
     | No chunking           | None                                                                                                                                                                          |

     An info box "Maximum tokens for chunking strategy" lists 8192 for Amazon Titan Text Embeddings and 512 for Cohere Embed models.

   - "Advanced settings - optional": "KMS Key for transient data storage" ("Use default KMS Key" / "Customize encryption settings (Advanced)") and "Data deletion policy" ("Delete" / "Retain").
3. **Configure data storage and processing**
   - "Embeddings model": "Select model"; then "Additional configurations" with "Vector dimensions" (Titan Text Embeddings V2: 256, 512, 1024, default 1024).
   - "Vector store": "Vector store creation method" ("Quick create a new vector store - Recommended" / "Use an existing vector store"), "Vector store type" ("Amazon S3 Vectors"), for an existing store on S3 Vectors the vector bucket and the vector index (convention; the index shows its dimension, and one that does not match the model is refused at the field), and for a new store "Additional configurations" with "Add AWS KMS key for your Amazon S3 vector bucket - optional".
4. **Review and create**: "Step 1: Provide details", "Step 2: Configure data source" and "Step 3: Configure data storage and processing", each with "Edit".

Playground's own rules:

- The numbers are checked against the ranges above, and a child chunk can't be larger than its parent chunk.
- An info box says that the emulator stores the parsing and chunking settings but indexes each file as one chunk.
- "Instructions for the parser" starts empty; Bedrock then uses its own prompt.
- A new store is the vector bucket `bedrock-knowledge-base-<8 characters>` with the index `bedrock-knowledge-base-default-index` (float32, cosine). When the KB is refused, Playground removes both again and names what it could not remove.
- An existing store (built without a capture): "Vector store type" offers "Amazon S3 Vectors" ("S3 vector bucket", then "S3 vector index") and "Amazon OpenSearch Serverless". With "Quick create" it offers S3 Vectors only and names the way to OpenSearch Serverless.
- Amazon OpenSearch Serverless: "Collection ARN", "Vector index name", "Vector field name", "Text field name" and "Bedrock-managed metadata field name", all required, with the descriptions of the AWS guide. The ARN ends with the ID of the collection. One that ends with a name is refused as far as the format tells it: only a name can have a hyphen.
  - An info box "What the collection needs first" names the encryption policy, the index with the vector dimensions of the model, and the data access policy for the service role of step 1. For an existing role it also names the permission `aoss:APIAccessAll`, which AWS checks and the emulator does not. It says that the emulator notices neither a missing collection or index nor an index with other field names or dimensions. "AWS CLI commands" (collapsed) has the commands for all of it, with the values of the form and the files of the emulator. The name of the data access policy comes from the collection and the role, so a second Knowledge Base on the collection can add its own.
  - A new service role gets the inline policy `AmazonBedrockOSSPolicyForKnowledgeBase_<collection id>` with `aoss:APIAccessAll` on exactly that collection, also in "Edit Knowledge Base".
  - A refusal with "Bad Authorization" also says to check that the collection is active and that its data access policy names the service role.
- A refused save shows above the buttons of the last step.

## Knowledge Base details

- h1 the KB name; actions "Delete", "Test" (AWS also has "Use with Amazon Quick" and "Use with AgentCore Gateway").
- "Knowledge Base (KB) overview" with "Edit", three columns:
  1. Knowledge Base name, Service role (a link to the role), Knowledge base type ("Managed vector store"), Knowledge Base description.
  2. Embeddings model ("Managed"), Vector dimensions. A KB with a vector store adds "Vector store" and "S3 vector index" (a link to the index in Amazon S3), or for OpenSearch Serverless the collection ARN, the index and its three field names.
  3. Status ("Available"), Created date, Knowledge Base ID (copy). Playground adds Knowledge Base ARN (copy) and Last updated time.
- "Data source (<n>)": "Data sources contain information returned when querying a KB." Actions "Sync" (one or more selected), "Add", and a menu (three dots) with "Edit" and "Delete" (one selected). Playground adds a refresh button before them. Filter "Find data source", pagination, preferences, multi selection.
  - Columns: Data source name (link), Status, Data source type, Last sync time, Last sync warnings, Text chunking strategy ("Default"), Parsing strategy ("Managed parser"). Playground adds "Last sync status" and "Source link" (the S3 URI).
- "Tags (<n>)" with "Manage tags". Columns Key, Value; empty "No tags".
- "Delete Knowledge Base": "Permanently delete <name>? You can't undo this action.", "If deleted, any resource using this Knowledge Base will experience runtime errors.", "To avoid accidental deletions, we ask you to provide additional written consent.", "To confirm this delete, type 'delete'.", "Cancel", "Delete". AWS asks to remove all resources from the KB first. The emulator deletes the data sources with it, so Playground says that instead. For a KB with a vector store the dialog says that the store is not deleted.

## Data source details

- h1 "Data source: <name>"; actions "Stop sync" (enabled while a sync runs), "Edit", "Delete". Playground adds "Sync" before them. A custom data source has neither "Sync" nor "Stop sync", because it has no syncs in the emulator; AWS shows "Stop sync" disabled.
- "Name and description", four columns: Data source type, Data source name, Description, Data source ID (copy). Playground adds Status, Source link, S3 bucket owner, Data deletion policy, Creation time and Last updated time.
- "Content parsing and chunking": Parsing strategy ("Managed parser", or the parser of the data source with its model), Text chunking strategy ("Default", or the strategy with its numbers). Playground adds "Instructions for the parser" and "KMS key for transient data storage" when they are set.
- "Documents (<n>)" of a custom data source: "Delete document", "Add documents" (primary menu: "Add document directly", "Add S3 documents"), filter "Find document", multi selection. Columns Document identifier, Status (the value of the API, such as "INDEXED"), Document source ("Custom"), Updated date. Playground adds "Status reason" and a refresh button. Empty: "No document".

## Add documents directly

- Breadcrumb "Add document directly", h1 "Add documents directly", "Configure the documents that you want to add to this data source."
- One expandable container for each document, named after its identifier, or "Document" while it has none.
  - "Document identifier": "Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen). The name can have up to 100 characters."
  - Tiles "Upload" ("Upload files to add to your data source.") and "Add document inline" ("Enter text content to add as a document to your data source.").
  - Upload: "Upload document" with "Choose file", "Limit: 1 file (5MB). Format: .pdf, .md, .txt, .doc, .docx, .html, .csv, .xls, .xlsx".
  - Inline: "Document format" with "Plain text" ("Include only textual data.") and "Base64 encoded string" ("Include multimodal data by encoding its byte value as a Base64-encoded string."), then the content under the name of the format. "MIME type" of a Base64-encoded string is built without a capture.
- "Add document" ("You can add up to 10 documents"), "Cancel", "Add".

## Test Knowledge Base (KB)

`:id/test`, for managed KBs and KBs with a vector store. "Test" opens it from the list (one KB selected) and from the KB page.

- Title "Test Knowledge Base (KB): <name>" with "Close", which leads to the KB. The last breadcrumb is "Test KBs".
- Two panes in one frame that fills the window, with a handle between them. The arrow of a pane hides it; the arrow of the pane that is left brings the other one back. A window with room for one pane starts with "Configurations", and the arrows switch.
- **"Configurations"**: icon buttons "Copy configurations" (as JSON), "Collapse all" or "Expand all", and "Reset configurations". The chat stays when another API is chosen. Another model and a reset clear it and keep the typed question.
  - "API", section "Retrieval and response generation":
    - "Agentic retrieval with answer generation - new": "Get synthesized answers from your data through intelligent multi-source retrieval and foundation model-powered response generation." Chosen at first for a managed KB.
    - "Agentic retrieval only - new": "Retrieve relevant passages from your data through intelligent, multi-source retrieval without generating a synthesized response."
    - "Standard retrieval only": "Retrieve relevant content directly from a single KB."
    - "Standard retrieval with answer generation". Chosen at first for a KB with a vector store. A managed KB has it disabled: "Not supported for Managed KBs. Use agentic retrieval with answer generation instead."
    - A KB with a vector store has both agentic options disabled, with the reason.
  - "Model" of agentic retrieval: "Choose a model for query planning and response generation. The default selection is a Managed model." (without an answer: "Choose a model for query planning. ..."). A card "Managed model" with a pencil opens "Select model". AWS says "Equivalent to Claude Sonnet 4.6 or better." there, which is not true in the emulator.
  - "Model" of standard retrieval with answer generation: "Choose a model for query planning and response generation." with "Select model".
  - "KBs (<n>)", a section for each KB with its name and "Managed embeddings model" or "Bedrock embeddings model". A KB that was added has a remove button.
    - "Source chunks" (5): "Enter a number between 1 and 10" for agentic retrieval, "Enter a number between 1 and 100" for standard retrieval.
    - "Search Type" on S3 Vectors: "Override default search" is disabled, with the box "Only semantic search is available for this vector store". For OpenSearch Serverless it can be turned on, with the two search types of the RAG evaluations (built without a capture). A managed KB has no "Search Type".
    - "Metadata filters" ("Metadata filters - optional" for agentic retrieval), Info: "Manual filters" shows one filter with "Key", "Operator" and "Value" (its fields are built without a capture). Numbers and true or false keep their type, text in quotes is always text, also in the lists of "in" and "notIn". A comma inside of quotes belongs to the value. A managed KB has no "startsWith" and "stringContains".
  - "Add Managed KB" with "You can add up to <n> more Managed KB." for both agentic APIs. For the others it is disabled: "Select Agentic retrieval only API to test multiple Knowledge Bases together."
    - Dialog "Add Managed KB (<selected>/<total>)": "Select a maximum of 5 managed Knowledge Bases from the provided list. The system uses agentic retrieval to enhance response accuracy and relevance.", filter "Find KB", a table with the columns of the KB list, "Cancel", "Add Managed KB". A KB that is searched already is selected and locked.
  - "Generation" and "Orchestration", only with standard answer generation. Each has a prompt (Info, "Edit") and inference parameters (Info, "Reset"): "Maximum output tokens" 512, "Stop sequences" (up to 4), "Temperature" 0, "Top P" 0.9. "Edit" opens an empty field for a prompt of your own ("Prompt type: Custom", built without a capture), and "Reset" goes back to "Prompt type: Prefilled (optimized)". The console shows the start of that prompt; Playground doesn't copy AWS's text.
- **"Test"**: the toggle "Details", then "Preview" with "Clear" and "Copy output". Empty: "Test your KB by running a query to generate responses.", and a box that says how the emulator answers.
  - Input "Write a prompt (Shift + ENTER to start a new line, and ENTER to generate a response)" with "Run". It is disabled until a model is chosen, when one is needed. A question has 1 to 20,000 characters. It stays in the input when the query fails. A wrong value in the configurations opens all sections and is shown at its field.
  - Each question is a card with a user icon, each answer a shaded card with a copy button. The answer whose details are open has a coloured border.
    - With answer generation: the response with footnotes ("[1]"). A footnote opens "Source <n>" with the passage and its source. The next question goes on with the session of the last response.
    - "Agentic retrieval only": "<n> chunks were retrieved.", then the numbered passages, each cut after three lines with "[Source chunk]".
    - "Standard retrieval only": the numbered passages, cut after 200 characters, each with a footnote.
    - Links: "View source chunks" and "Trace details" for agentic retrieval with an answer, "Trace details" for agentic retrieval only, "Details" for standard retrieval.
- **"Details"** beside the chat, or in its place when there is no room. Without a chosen response: "Select a response from the preview window to see the source details."
  - Standard retrieval: "Source chunks (<n>)". Agentic retrieval: the tabs "Source chunks" and "Trace details".
  - Source chunks: "Expand all" or "Collapse all", "Each container below shows a chunk that comes from a data source and that relates to your query.", then a container "Source chunk <n>" for each: the source (an S3 object links to its page), "Chunk text", "Copy chunk", and "Metadata associated with this chunk" (Key, Value, 5 on a page). Playground adds the score (standard retrieval only) and the KB of the chunk (agentic retrieval).
  - Trace details: "Expand all iterations" or "Collapse all iterations", then a container for each step with its message, each query ("Query 1: <query>") and the names of the KBs.
  - "Query configurations" (the settings of that query, for each KB) is Playground's own, because the settings can change while the answers stay.
- **"Test" on the KB page** is disabled until a document is indexed, as in the console. Playground says why: "Sync a data source or add documents first."

## Built without a capture

- **List:**
  - "Available" and "Managed KB" come from the dialog "Add Managed KB" of the Test page. The other statuses are the API values in sentence case: "Creating", "Updating", "Deleting", "Failed". The other types take their names from the Create menu: "Unstructured Vector Store KB", "Structured Data Store KB" (convention).
  - "Last sync date" is the latest start time among the data sources' last syncs; "Last sync warnings" adds up the warnings (failure reasons) of each data source's last sync, "-" when nothing was synced (convention).
  - The icon-only dropdown (aria "More actions") holds "Edit" (one KB selected) and "Delete" (one or more; convention).
  - Delete: the dialog of the KB page, for several KBs "Delete Knowledge Bases"; the list shows "Deleting" until the emulator drops the KB.
  - The list refreshes every 2 seconds while a KB is creating, updating or deleting.
  - The table title has the Playground counter ("(0)"); the capture's empty list shows none. "Create Managed KB" is a primary split button in the header and the empty state and a normal one in "How it works", as captured.
- **Create form:**
  - "Additional configurations" opens by itself when a field in it is wrong. "IAM Permissions" is the shared service role field ("Create and use a new service role" with `AmazonBedrockExecutionRoleForKnowledgeBase_<4 random characters>` or "Use an existing service role"). "Tags - optional" is Playground's own; AWS adds tags on the KB page.
  - The console repeats the valid characters of a name at both descriptions. Every character works there, so Playground shows only the count.
  - "Data source type" offers only "Amazon S3". The S3 URI field is the shared one (placeholder "s3://bucket-name/prefix/object", "Browse S3"); the URI's path becomes the data source's single inclusion prefix (`s3://bucket/docs/` reads only `docs/`). In every form with this field the API looks for the bucket first and the field names a missing one ("The bucket <name> does not exist."), because the emulator saves it and the next sync then finds no files. The wizard for a KB with a vector store goes back to the step with the field. Nothing is created.
  - "Create Knowledge Base" creates the role (when new), the KB, then its data source, and opens the KB page with "Knowledge Base <name> created." A refused role or KB shows above the buttons. A data source that fails is reported on the KB page ("Failed to create the data source"); the KB stays.
  - A role created by a submit that was then refused is deleted again.
- **Knowledge Base details** (`:id`), Playground's own parts:
  - A red alert lists the failure reasons of a FAILED KB.
  - A yellow alert "Files failed in the last sync" names, for each data source, the number of failed files and up to three reasons, because such a sync still ends as "Complete". For OpenSearch Serverless it also says to check the collection, the index and the data access policy. The data source page shows it too.
  - A yellow alert "No files found in the last sync" names each Amazon S3 data source whose last sync ended without a source file, and how many documents that sync deleted from the KB, because it too ends as "Complete". It says to check the bucket and the S3 URI. The data source page shows it too.
  - Empty data source table: "No data source" / "Add a data source to sync content into this Knowledge Base." with "Add". Delete asks "Delete data source <name>?" with the typed "delete". The dialog says whether the content goes too: with the policy "Retain" it stays in the vector store and the KB still finds it. "<n> warnings" opens the texts of the warnings (the first 10).
  - "Manage tags" is the shared tags editor in a modal ("Save changes").
  - The page refreshes every 2 seconds while the KB, a data source or a sync is in a transitional status.
- **Edit Knowledge Base** (`:id/edit`): "KB details" with "KB name", "KB description - optional" and "IAM permissions" (the current role chosen); footer "Cancel", "Save changes". Only a changed field is sent; a failure shows above the buttons. Success: "Knowledge Base <name> updated." and back to the KB page, which shows "Updating" until the emulator answers "Active".
- **Add data source** (`:id/data-sources/create`): the create form's "Data source" container alone, or, for a KB with a vector store, "Choose data source type" ("Amazon S3" or "Custom") and step 2 of the wizard; footer "Cancel", "Add data source". Success: "Data source <name> added." and back to the KB page.
- **Data source details** (`:id/data-sources/:dataSourceId`), Playground's own parts:
  - "Sync history (<n>)" table, newest first, with a refresh button. Columns: Sync ID, Status, Start time, Last updated time, Source files, Metadata files, Added, Modified, Deleted, Failed, Warnings ("<n> warnings" opens their texts, for example the file that could not be written to the vector store). Empty state "No sync history" / "Sync the data source to ingest its content.". A custom data source has none.
  - Sync: "Sync started for <name>." The table refreshes every 2 seconds until the sync ends. "Stop sync" stops it at once: "Stopping sync <id>."
  - Delete names what goes with the data source: its sync history or, for a custom one, its list of documents, and its content. A data source without a deletion policy keeps its content like one with "Retain".
- **Edit data source** (`:id/data-sources/:dataSourceId/edit`), from "Edit" on the data source page and in the data source table. The AWS guide names "Edit" and "Submit"; the fields are those of "Add data source". Footer "Cancel", "Submit". Success: "Data source <name> updated.", after a new location or parser with "Sync it to apply the change to its documents.".
  - "Data source name", "Data source description - optional", and for Amazon S3 the "S3 URI" with the text "After a change, the next sync reads the new location and removes the documents of the old one from the Knowledge Base."
  - KB with a vector store: the parser (a stored "Smart parsing" or "Multimodal embeddings" is one more tile), the KMS key and the data deletion policy. The chunking is text only: "The chunking strategy can't be modified after you create the data source."
  - Managed KB: name, description and S3 URI. Its content goes with the data source whatever the policy is.
  - A bucket that the data source names as one of another account: the field names the account, and the data source page shows "S3 bucket owner". Another bucket is saved without it.
  - A save sends only the changes. The S3 URI (bucket and prefix) and the parser (with model and instructions) each count as one setting: when it was changed elsewhere since the page opened, nothing is saved, the page names the stored values, and a second "Submit" replaces them.
- **Custom data source** (KB with a vector store, words of the AWS guide where it names them): the tile "Custom" ("Add and delete single documents directly, without a sync.") in step 1 of the wizard and in "Add data source". The fields of step 2 without "S3 URI"; description "Provide details to connect Amazon Bedrock to your custom data source.".
- **Documents**, Playground's own parts. The table is also on the page of an Amazon S3 data source of a KB with a vector store.
  - It refreshes every 2 seconds while a document changes, and after a sync. An S3 object links to its page.
  - "Delete document": "Delete document" or "Delete documents" with the typed "delete"; "Deleting document <id>." For an Amazon S3 data source the dialog says that the files stay in the bucket and that the next sync adds those at the S3 URI of the data source again. It does not bring back a single file from another place.
  - An Amazon S3 data source has the button "Add S3 documents" instead of the menu.
  - Below "No document": "Add documents to make them available to the Knowledge Base." (custom) or "Sync the data source or add single documents." (Amazon S3).
- **Add documents directly**, Playground's own parts, and **Add S3 documents**: "Remove" in each container while there is more than one. Success: "<n> documents are being added." and back to the data source.
  - An identifier can be in the form only once (custom data sources only). A known one shows "The data source has this document already. It will be replaced."
  - A .md file is sent as plain text, because Bedrock has no type for it.
  - Directly, all documents of one save can have up to 11 MB in sum. The form refuses more above the buttons, because the emulator refuses a request of more than 16 MB and gives no reason.
  - From S3: "S3 URI" of one file. The API checks that the file exists, because the emulator reports a missing one as indexed; the field shows "There is no file at this S3 URI."
  - An info box says that the emulator reads every document as plain text, that a query returns only its beginning, and that no sync is needed.
- **Breadcrumbs** after "Knowledge Bases (KB)": the KB name (the id until it loads), then "Edit", "Test KBs", "Add data source" or the data source name.

## Left out

| Console item                                                                                                                                   | Why                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Select up to 5 KBs to test retrieval strategies."                                                                                             | "Test" opens for one KB, and more are added on its page, so the table description keeps only its first sentence.                                                                       |
| Test: "Guardrails", "Reranking", "Query modification" ("Break down queries"), "Model generated filter"                                         | The emulator refuses each of them (400), because no model runs.                                                                                                                        |
| Test: "Stream response"                                                                                                                        | The emulator sends the whole response in one part, so there is nothing to see.                                                                                                         |
| Test: "Stream response" of agentic retrieval, "Maximum agentic iterations"                                                                     | The steps and the result come at once, and the emulator always makes one search.                                                                                                       |
| Test: the button that enlarges the input                                                                                                       | The input grows with its text.                                                                                                                                                         |
| "Use with Amazon Quick"                                                                                                                        | Amazon Quick is not in the emulator (the button is disabled in the console too).                                                                                                       |
| "Structured Data Store KB" in the Create menu, KBs on a Kendra index                                                                           | The emulator accepts both, but Retrieve and RetrieveAndGenerate answer 424, and `GenerateQuery` is a stub.                                                                             |
| "Quick create" of an Amazon OpenSearch Serverless collection                                                                                   | Playground has no OpenSearch Serverless service. An existing collection works (see "Playground's own rules").                                                                          |
| Aurora, OpenSearch managed clusters, Neptune Analytics, Pinecone, Redis and MongoDB Atlas as vector store                                      | The emulator stores the configuration, but keeps the vectors itself and never writes to the named store.                                                                               |
| Web Crawler, Confluence, Salesforce and SharePoint as data sources of a vector store KB                                                        | The emulator accepts them, but a sync reads no document.                                                                                                                               |
| "Add metadata" and "Metadata source" of a document                                                                                             | The emulator accepts metadata, but does not return it and does not filter by it.                                                                                                       |
| "S3 location" ("Other AWS account") of an S3 document                                                                                          | The emulator has one account.                                                                                                                                                          |
| "Data source location", "Customer-managed KMS key for your S3 data"                                                                            | The emulator has one account and reads the bucket without a key.                                                                                                                       |
| "Transformation function"                                                                                                                      | The emulator stores the Lambda function and never calls it.                                                                                                                            |
| "Binary vector embeddings"                                                                                                                     | S3 Vectors stores floating point vectors only.                                                                                                                                         |
| "Multimodal storage destination", the notes about multimodal models                                                                            | The emulator's catalog has no Amazon Nova Multimodal embeddings model.                                                                                                                 |
| "AgentCore Gateway" link, "View observability"                                                                                                 | Playground has no Gateway target or observability page; the step text stays without the links.                                                                                         |
| "How it works" illustrations                                                                                                                   | Console artwork.                                                                                                                                                                       |
| Property filter                                                                                                                                | A text filter with the same placeholder ("Find KB") matches name, status and type.                                                                                                     |
| Data source types other than Amazon S3                                                                                                         | `CUSTOM` and `S3` data sources are refused on managed KBs; the SaaS connectors (SharePoint, Confluence, Google Drive, ...) need credentials and a service the emulator does not reach. |
| "Data source location" ("Other AWS account")                                                                                                   | The emulator has one account.                                                                                                                                                          |
| S3 resource selector "View"                                                                                                                    | The shared S3 field has "Browse S3" only.                                                                                                                                              |
| Data source "Access control list", "Content parsing and chunking", sync schedule, prefix and file filters                                      | Not probed on managed connectors; the emulator takes one inclusion prefix, which comes from the S3 URI.                                                                                |
| "Log deliveries - Application logs"                                                                                                            | Vended log delivery (CloudWatch Logs delivery sources) is not part of the Bedrock API.                                                                                                 |
| "Advanced configurations - optional" ("Content indexing"), "Advanced content indexing" on the data source page                                 | The emulator reads every file as plain text, so images, audio and video give nothing.                                                                                                  |
| "Embeddings model" of a managed KB, "KMS key for managed vector store", "User identity for retrieval"                                          | Playground creates managed KBs with the managed model and the default key. The emulator has no users to tell apart.                                                                    |
| Test: "Routing instructions", AgentCore memory, "Test as a specific user"                                                                      | No model plans the search in the emulator, so instructions, memory and users change nothing.                                                                                           |
| Test: "Thought for <n>s" and the running text "Speculative retrieval in progress..."                                                           | The emulator sends no times, and its steps come at once with the result.                                                                                                               |
| Test: the filter by chunk type (Text, Image, Audio, Video)                                                                                     | Every chunk is text.                                                                                                                                                                   |
| Test: the switch "Natural language / JSON" of the trace                                                                                        | The API of Playground passes on the name, the message and the queries of each step, not the whole trace.                                                                               |
| "Use with AgentCore Gateway", "Invocation code", "Observability", "Log delivery", "Resource-based policy" and "Custom metadata" on the KB page | More than a label: Playground has no such parts.                                                                                                                                       |

## Emulator behaviour

Probed 2026-11-20 on release 1.0.533 (see also `bedrock.md` "Write probe" and the probe a07 to a07c).

- `CreateKnowledgeBase` type `MANAGED` with `managedKnowledgeBaseConfiguration.embeddingModelType` `MANAGED`: `CREATING` > `ACTIVE` in about a second. Names follow `^([0-9a-zA-Z][_-]?){1,100}$`; a duplicate name is `ConflictException` (409). The role ARN is required but not checked against IAM (an unknown role works). An empty description is refused (length at least 1).
- `ListKnowledgeBases` returns id, name, description, status and updatedAt only; Playground reads the type and creation time from `GetKnowledgeBase` and the data source count and last syncs from `ListDataSources` and `ListIngestionJobs`. Ids follow `^[0-9a-zA-Z]{10}$` (another id answers 400).
- `UpdateKnowledgeBase` needs `knowledgeBaseConfiguration` (400 without it), so Playground sends back the one `GetKnowledgeBase` returns. It goes `UPDATING` > `ACTIVE` in about a second; leaving out the description clears it. A second update while `UPDATING` is accepted.
- `DeleteKnowledgeBase` answers `DELETING`; the KB stays listed as `DELETING` for 2 to 3 seconds, then answers 404. `ListKnowledgeBases` can drop it a moment before `GetKnowledgeBase` answers 404, so a check right after the list empties can still read it. Its data sources go with it. Deleting a missing KB succeeds.
- Tags: `TagResource`, `UntagResource` and `ListTagsForResource` work with the KB ARN; a missing KB is 404.
- Managed KBs accept only `MANAGED_KNOWLEDGE_BASE_CONNECTOR` data sources (`S3` and `CUSTOM` are "Unsupported data source type for MANAGED knowledge base type."). With `s3Configuration.bucketArn` (and at most one `inclusionPrefixes` entry) the data source is `AVAILABLE` at once and a sync really reads the bucket (documents scanned and indexed). With `connectorParameters` `{ type: "S3", ... }` the data source goes `CREATING` > `FAILED`, and a failed data source refuses a sync (409 `ConflictException`). The bucket is not checked: a missing bucket syncs `COMPLETE` with 0 documents. Two data sources may share a name. The data source can be created while the KB is still `CREATING`.
- `StartIngestionJob` runs `STARTING` > `COMPLETE` in under a second; a second sync while one runs is 409 `ConflictException` ("... is already in progress ..."). `StopIngestionJob` goes `STOPPING` > `STOPPED`; stopping a finished sync is 400 ("Ingestion job is already in a terminal state: COMPLETE."). `ListIngestionJobs` sorts by `STARTED_AT` (ascending by default), filters by `STATUS` and pages with `maxResults`.
- `DeleteDataSource` answers `DELETING`; the data source is listed as `DELETING` for about 2 seconds and then 404. A deleting data source refuses a sync (404). Deleting a missing data source is 404 (unlike KBs). In a vector store, the policy `RETAIN` keeps the vectors and `Retrieve` still finds them; `DELETE` removes them. A managed KB loses the content with both.
- `ListKnowledgeBaseDocuments` lists the indexed S3 objects after a sync (not shown; the console shows documents only on the data source page of a vector KB).

Knowledge Bases with a vector store on Amazon S3 Vectors:

- `CreateKnowledgeBase` type `VECTOR` with `storageConfiguration` `S3_VECTORS` checks that the index exists (400 otherwise). It becomes `ACTIVE` in about a second. `DeleteKnowledgeBase` leaves the index and its bucket.
- They take `S3`, `CUSTOM`, `WEB`, `CONFLUENCE`, `SALESFORCE` and `SHAREPOINT` data sources and refuse a managed connector (400). A sync of the last four ends as `COMPLETE` with 0 documents, and a `CUSTOM` source refuses `StartIngestionJob`.
- A sync writes one vector for each file, whatever the chunking strategy is. The parser, its prompt, the KMS key and a transformation function are stored and returned, not applied.
- Documents: `IngestKnowledgeBaseDocuments` takes up to 25 documents of a `CUSTOM` or `S3` data source and indexes them in under a second. The same identifier replaces the document. Text and bytes can have up to 5,242,880 characters or bytes, an identifier up to 2,048 characters. A request of more than 16 MB (16,777,216 bytes, in which files are base64) answers 413 without a message. Managed KBs refuse it.
  - A document from S3 that does not exist becomes `INDEXED` too, and `Retrieve` never finds it. An `S3` data source refuses inline content, and takes files outside its inclusion prefix.
  - Every document is one chunk and is read as plain text: a PDF or Word file is indexed as its raw bytes, HTML keeps its tags. `Retrieve` returns only the beginning (1,499 and 2,287 characters seen), but the whole text counts for the score.
  - Metadata is accepted, not returned, and a filter on it finds nothing.
  - `ListKnowledgeBaseDocuments` sorts by identifier and keeps deleted documents as `NOT_FOUND`. `DeleteKnowledgeBaseDocuments` takes up to 10 identifiers. A deleted file of an `S3` data source comes back with the next sync.
  - A data source without a deletion policy keeps its vectors when it is deleted, like `RETAIN`.
- `.metadata.json` files are counted, but their attributes are not stored with the vectors.
- `UpdateDataSource` replaces the whole data source: a description, parser, key or policy that the request leaves out is gone, so Playground sends back what is stored. The chunking must be the stored one ("vectorIngestionConfiguration.chunkingConfiguration cannot be updated once created."). At most one inclusion prefix is accepted.
  - The data source is `UPDATING` for about a second. Another update is accepted meanwhile, also during a sync; a sync is refused (409). The bucket is not checked.
  - After a new bucket or prefix the next sync removes the documents of the old location and adds those of the new one, on managed KBs too.
- `Retrieve` and `RetrieveAndGenerate` work after a sync, on managed KBs too. The score follows the words that the question and a passage share. Passages without a shared word have score 0 and come back too, up to the number of results. A response is a fixed notice and then the passages, one citation each. A session goes on, also with another model; an unknown session answers 400. A response honours the maximum number of tokens and the stop sequences of the generation step; the citations of what is cut off are missing. The prompts, the temperature, top P and all parameters of the orchestration step are accepted and change nothing. The only useful filter key is `x-amz-bedrock-kb-data-source-id`. When the index is gone, `Retrieve` answers 424 and a sync fails for each document.
- `AgenticRetrieveStream` works on managed KBs only; for others it answers 400 ("... is not supported for AgenticRetrieveStream"). It sends the steps "Planning" and "Retrieval", the response in one part, then the result with all passages. The offsets of the citations count whole characters, so an emoji counts once. The same KB twice answers 400. A model, the number of iterations and earlier messages are accepted and change nothing but the name in the notice.

Other types and vector stores:

- **A store that does not exist is not noticed at create.** A KB on such a vector store, Kendra index or Redshift workgroup becomes `ACTIVE`, and Get returns the configuration as sent. Only S3 Vectors must exist.
- **`OPENSEARCH_SERVERLESS`:** the collection is really used. A sync writes one document per file to its index, with the text, the vector and the `x-amz-bedrock-kb-...` fields. Deleting a data source with the policy `DELETE` removes its documents from the index.
  - The collection needs an encryption policy first, and create checks its data access policy: without access to the index for the service role it answers 400 "The knowledge base storage configuration provided is invalid... Dependency error document status code: 403, error message: Bad Authorization". The role itself does not have to exist. A collection that is not active yet gets the same answer, a collection that does not exist is accepted. UpdateKnowledgeBase checks the access of a new role in the same way.
  - Without the index the KB is created all the same, but the sync ends `COMPLETE` and counts every file as failed ("The document could not be written to the vector store of the knowledge base."). When the index is deleted later, Retrieve answers 424 `DependencyFailedException`. Shortly after the collection itself was deleted, Retrieve still found the passages.
  - An index with another dimension, or without the vector field of the field mapping, is not noticed.
  - Documents of a `CUSTOM` data source are `INDEXED` without the index too. Only Retrieve fails then.
- **`RDS`, `OPENSEARCH_MANAGED_CLUSTER`, `NEPTUNE_ANALYTICS`, `PINECONE`, `REDIS_ENTERPRISE_CLOUD`, `MONGO_DB_ATLAS`:** a sync indexes the files and Retrieve finds them even when the store does not exist. With a real Aurora cluster the table stays empty, and a real OpenSearch domain gets no index.
- **`KENDRA`:** a KB takes an S3 data source, and its sync counts the files as indexed, but Retrieve and RetrieveAndGenerate answer 424 `DependencyFailedException` ("a knowledge base with no vector store"), also when the Kendra index exists.
- **`SQL` (Redshift):** a sync ends with 0 documents, Retrieve and RetrieveAndGenerate answer the same 424, and `GenerateQuery` answers 501.
