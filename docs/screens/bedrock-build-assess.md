# Amazon Bedrock: Data Automation

Data Automation of the Bedrock console: overview, projects and custom blueprints. Evaluations, which share the code folder, are in `bedrock-evaluations.md`. See `bedrock.md` for the shared chrome, side navigation, scope and the service-wide emulator behaviour. Labels are verbatim from the real console unless marked "(convention)". Agents (classic) is out of scope (see `bedrock.md` "Scope").

## Captures

Saved console pages of 2026-11-20; values seen in them are written here as `<account>`, `<name>` and `<id>`.

| File                                        | Screen                                                             |
| ------------------------------------------- | ------------------------------------------------------------------ |
| `36-data-automation-overview.html`          | Data Automation overview (`#/bda/how-it-works`)                    |
| `37-data-automation-projects.html`          | Projects, empty (`#/bda/project`)                                  |
| `38-data-automation-blueprints-sample.html` | Custom output setup, Sample blueprints tab, 41 blueprints as cards |
| `39-data-automation-blueprints-custom.html` | Custom output setup, Custom blueprints tab, empty                  |

Not opened in the console: the create project and create blueprint forms, any project or blueprint details page, and the demo.

Saved console pages of 2026-12-28 show the libraries: the list with the dialog "Create library", the page of a library, both methods of "Add custom vocabulary list", the page of a list, and "Delete library".

## Playground routes

ARNs hold `:` and `/`, so each travels as one URL-encoded path segment. Static segments (`create`) are registered before the parameters.

| Route                                                                       | Page                                            | Document title segment     |
| --------------------------------------------------------------------------- | ----------------------------------------------- | -------------------------- |
| `/bedrock/data-automation`                                                  | Data Automation overview                        | Data Automation overview   |
| `/bedrock/data-automation/projects`                                         | Projects                                        | Data Automation Projects   |
| `/bedrock/data-automation/projects/create`                                  | Create project (built without a capture)        | Create project             |
| `/bedrock/data-automation/projects/:projectArn`                             | Project details (built without a capture)       | `<project id>`             |
| `/bedrock/data-automation/projects/:projectArn/edit`                        | Edit project (built without a capture)          | Edit project               |
| `/bedrock/data-automation/blueprints`                                       | Custom output setup                             | Data Automation Blueprints |
| `/bedrock/data-automation/blueprints/create`                                | Create blueprint (built without a capture)      | Create blueprint           |
| `/bedrock/data-automation/blueprints/:blueprintArn`                         | Blueprint details (built without a capture)     | `<blueprint id>`           |
| `/bedrock/data-automation/blueprints/:blueprintArn/edit`                    | Edit blueprint schema (built without a capture) | Edit blueprint             |
| `/bedrock/data-automation/libraries`                                        | Libraries                                       | Data Automation Libraries  |
| `/bedrock/data-automation/libraries/:libraryArn`                            | Library details                                 | `<library id>`             |
| `/bedrock/data-automation/libraries/:libraryArn/add-vocabulary`             | Add custom vocabulary list                      | Add custom vocabulary list |
| `/bedrock/data-automation/libraries/:libraryArn/vocabularies/:vocabularyId` | Custom vocabulary list                          | `<list name>`              |

API routes (under `/api/bedrock`):

| Method and path                                                              | Operation                                                                                                                       |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `GET /data-automation/projects`                                              | ListDataAutomationProjects (every page, both stages), then GetDataAutomationProject of each                                     |
| `POST /data-automation/projects`                                             | CreateDataAutomationProject, then Get; 201                                                                                      |
| `GET /data-automation/projects/:arn`                                         | GetDataAutomationProject                                                                                                        |
| `PATCH /data-automation/projects/:arn`                                       | UpdateDataAutomationProject with what changed and the rest as it is stored, then Get                                            |
| `POST /data-automation/projects/:arn/blueprints`                             | Adds blueprints to the custom output: Get, then UpdateDataAutomationProject; 204                                                |
| `DELETE /data-automation/projects/:arn`                                      | DeleteDataAutomationProject; 204                                                                                                |
| `GET /data-automation/blueprints`                                            | ListBlueprints (account, every stage and page), then GetBlueprint of each                                                       |
| `POST /data-automation/blueprints`                                           | CreateBlueprint; 201                                                                                                            |
| `GET /data-automation/blueprints/:arn`                                       | GetBlueprint of the stage changed last and of each stage (LIVE, DEVELOPMENT)                                                    |
| `PUT /data-automation/blueprints/:arn`                                       | UpdateBlueprint (the schema of the named stage)                                                                                 |
| `DELETE /data-automation/blueprints/:arn`                                    | DeleteBlueprint; 204                                                                                                            |
| `GET /data-automation/blueprints/:arn/versions`                              | GetBlueprint of each version from 1 to the latest; deleted versions are skipped                                                 |
| `POST /data-automation/blueprints/:arn/versions`                             | CreateBlueprintVersion; 201. Refused (409) when `stage` is not the stage changed last                                           |
| `POST /data-automation/blueprints/:arn/stage-copies`                         | CopyBlueprintStage; refused (409) when a stage is not as in `loaded`                                                            |
| `GET`, `PUT /data-automation/projects/:arn/tags` and `/blueprints/:arn/tags` | ListTagsForResource; TagResource and UntagResource of what changed; 204                                                         |
| `DELETE /data-automation/blueprints/:arn/versions/:v`                        | DeleteBlueprint with `blueprintVersion`; 204                                                                                    |
| `GET /data-automation/libraries`                                             | ListDataAutomationLibraries (every page), then GetDataAutomationLibrary of each                                                 |
| `POST /data-automation/libraries`                                            | CreateDataAutomationLibrary, then Get; 201                                                                                      |
| `GET /data-automation/libraries/:arn`                                        | GetDataAutomationLibrary, the ingestion jobs with their details, then ListDataAutomationLibraryEntities                         |
| `PUT /data-automation/libraries/:arn`                                        | UpdateDataAutomationLibrary (the description)                                                                                   |
| `DELETE /data-automation/libraries/:arn`                                     | DeleteDataAutomationLibrary; 204. Refused (409) while an ingestion job of the library runs                                      |
| `GET`, `PUT /data-automation/libraries/:arn/tags`                            | As for projects and blueprints                                                                                                  |
| `GET /data-automation/libraries/:arn/vocabularies/:id`                       | GetDataAutomationLibraryEntity                                                                                                  |
| `POST /data-automation/libraries/:arn/vocabularies`                          | InvokeDataAutomationLibraryIngestionJob (UPSERT) for a new ID; 201 with the job. Refused (409) when the ID exists or a job runs |
| `PUT /data-automation/libraries/:arn/vocabularies/:id`                       | The same for a list that exists; refused (409) when it is not as in `loaded` or a job runs                                      |
| `POST /data-automation/libraries/:arn/vocabularies/:id/delete`               | InvokeDataAutomationLibraryIngestionJob (DELETE); a POST, because the job needs an output location                              |
| `PUT /data-automation/projects/:arn/library`                                 | UpdateDataAutomationProject with another library or none; refused (409) when the stored one is not `loaded`                     |

## Shared chrome

- **Document titles:** "Data Automation overview | Amazon Bedrock | <region>", "Data Automation Projects | Amazon Bedrock | <region>", "Data Automation Blueprints - sample blueprints | Amazon Bedrock | <region>" (both blueprint tabs). Playground keeps the segments, drops " - sample blueprints" (Playground shows no sample blueprints) and names the form and details pages.
- **Breadcrumbs:** "Amazon Bedrock" > "Data Automation"; "Amazon Bedrock" > "Data Automation" > "Projects"; "Amazon Bedrock" > "Data Automation" > "Custom output setup". Form and details pages add the resource name and the form name (convention).
- **Side nav:** "Data Automation" under **Build** (see `bedrock.md`). The projects, blueprints and libraries pages are reached from the Data Automation overview, as in the console.

## Data Automation overview

- h1 "Data Automation" with "Info". Description: "Bedrock Data Automation (BDA) enables you to automate the generation of valuable insights from unstructured multimodal content such as documents, images, video, and audio to build generative AI (e.g. Retrieval Augmented Generation or RAG) and other data-driven (e.g. Extract-Transform-Load or ETL) applications."
- Container "Overview": an illustration (files into a "Project" funnel, out to "Standard output" and "Custom output") on the left, and the steps stacked on the right, each with an h4 title, a secondary description and a normal button link. Playground stacks the three steps it keeps, without the illustration:
  1. "Quick start with demo": "Get started with BDA by experimenting with sample files or uploading your own documents. Choose "Try demo" to explore the features and see how Data Automation works." Button "Try demo". **Left out** (see "Left out").
  2. "Custom output setup": "BDA Custom output lets you define exactly what information to extract using customizable templates called "blueprints." Create blueprints to specify your desired output fields and formatting requirements. Choose "Manage blueprints" to browse our curated catalog or build your own." Button "Manage blueprints" (opens Custom output setup).
  3. "Project configuration": "Create a project to configure standard output and/or custom output to extract information based on your specific use case. Once your project is created, you can test it in console or use it for inference via a BDA API call." Button "Set up projects" (opens Projects).
  4. "Libraries" (badge "new"): "Enhance recognition accuracy by adding custom entities to your libraries. Train the system to improve audio transcription with specialized vocabulary. Your libraries work across audio content types - for consistent, cross-modal recognition." Button "Manage libraries" (opens Libraries). The console has a long dash for the hyphen. Playground leaves out the badge.
- Container "Use cases": four selectable cards "RAG indexing" ("Standard output recommended"), "IDP (Intelligent document processing)" ("Custom output recommended"), "Media analysis" ("Standard output + Custom output"), "Audio analysis" ("Standard output + Custom output"); the selected card's details below ("RAG indexing - Standard output recommended", "Try demo", "Your objective:", "How BDA can help:"). **Left out.**

## Projects

- h1 "Projects" with "Info". Description: "The BDA Project is a configuration setup designed for use with an API. Within each BDA Project, you can configure the standard output, custom outputs or both to extract information from document, image, video or audio. BDA Supports Sync and Async project. But console only supports Async Projects." Header action: "Create project" (primary).
- Expandable container "How BDA Project works" (expanded):
  - h3 "Standard Output": "Standard output is pre-defined extraction managed by Bedrock." "It can extract information from documents, images, videos, and audio. When creating a BDA Project, you can set your preference."
  - h3 "Custom Output": "Custom output provides the flexibility to define extraction that are not offered from the standard output, it also allows you to transit information with a format that can merge into your data management system schema. To configure custom output, you need to add Blueprint(s) into a BDA Project as a custom output configuration." Then h4 "Create Blueprint": "If you do not find a corresponding blueprint from the existing blueprint list, you can create a blueprint. When you upload a file to create a new blueprint, the system will try to match from global categories. If the system cannot find a match, you can generate a blueprint in a minute" and h4 "Add from Blueprint list": "You can add sample or custom blueprints into a BDA Project. You can only extract files through blueprints of their respective modalities (For example, an image file can only be processed by an image blueprint)."
  - h3 "Test & deploy": "After creating, you can use the project in inference or test your project in console."
- Table "Projects (0)", single selection. Action "Delete" (disabled with the reason "Project not selected"). Filter placeholder "Find projects" (the console uses a property filter; Playground a text filter). Columns: "Project name", "Description", "Project Id", "Last modified (UTC+02:00)" (sorted descending; Playground shows the browser's offset). Empty state: "No projects to display" with the button "Create a new BDA Project".
- Playground adds the icon-only refresh button and a "Status" column (convention): new and updated projects are "In progress" for about a second.

### Create project (built without a capture)

All labels are convention. Breadcrumbs "Projects" > "Create project".

- Container "Project details": "Project name" (constraint "Up to 128 letters, numbers, hyphens and underscores."), "Project description - optional" (up to 300 characters).
- Container "Standard output" (description "The standard output Bedrock extracts from each file type."), with tabs "Document", "Image", "Video", "Audio". The defaults are the emulator's (and Bedrock's) defaults:
  - Document: "Response granularity" checkboxes "Document", "Page" (on), "Element" (on), "Word", "Line"; "Output format" checkboxes "Plain text", "Markdown" (on), "HTML", "CSV"; "Bounding boxes"; "Generative field: summary"; "Additional file format (JSON+files)".
  - Image: "Extraction" checkboxes "Content moderation", "Text detection" (on), "Logo detection"; "Bounding boxes" (on); "Generative fields" "Image summary" (on), "IAB taxonomy".
  - Video: "Extraction" "Content moderation", "Text detection" (on), "Transcript", "Logo detection"; "Bounding boxes" (on); "Generative fields" "Video summary" (on), "Chapter summary" (on), "IAB taxonomy".
  - Audio: "Extraction" "Audio content moderation", "Transcript" (on), "Topic content moderation"; "Speaker labeling", "Channel labeling"; "Generative fields" "Audio summary", "Topic summary", "IAB taxonomy".
  - A document needs at least one granularity and one output format.
- Container "Custom output": "Blueprints - optional", a multiselect of the account's blueprints (label the name, description the modality), placeholder "Choose blueprints".
- Footer "Cancel", "Create project". Success: "Project <name> created." and the project details page.
- Reached with `?blueprints=<arn>,<arn>` from "Add to project" > "Add to a new project", which preselects those blueprints.

### Project details (built without a capture)

- h1 the project name; actions "Delete", "Edit" (primary).
- Container "Project details": "Project name", "Project ID", "Project ARN" (copy), "Description", "Status" ("In progress", "Completed", "Failed"), "Stage" ("Development", "Live"), "Project type" ("Async"), "Created", "Last modified". The page refreshes every 2 seconds while the status is "In progress".
- Container "Standard output": one column per file type (Document, Image, Video, Audio) listing what is turned on, or "-".
- Table "Custom output blueprints (n)": "Name" (links to the blueprint), "Modality", "Blueprint Id", "Version" (Playground adds it, because a project can hold one blueprint in two versions), "Stage"; empty "No blueprints" / "This project has no custom output." A blueprint that no longer exists shows its id.
- Container "Associated library" (a tab in the console, after the AWS docs): the library's name and description with "Dissociate library", or "No associated library" with "Associate a library". That opens the modal "Associate a library" with a "Library" select and the button "Associate library". A project can use one library: one that already has another is refused until that one is dissociated. When the library was changed elsewhere meanwhile, both modals name the library that is stored now, and the next save replaces or dissociates that one. Their button takes no click for half a second then, so that a double click does not confirm what nobody has read.
- Container "Tags" with "Manage tags", as on the other Bedrock pages.

### Edit project (built without a capture)

The create form with the name read-only; footer "Cancel", "Save changes". Only what the user changed is saved: UpdateDataAutomationProject replaces the whole configuration, so the API applies each changed setting and each added or removed blueprint to the current project and sends the rest back as it is stored (override settings, libraries, KMS key), without a stage (the project keeps its stage). A project needs at least one granularity and one text format for documents: when this edit and one made elsewhere would together remove the last one, the save is refused and the form says what is stored now. A blueprint that is in the project in two versions keeps both. A failure shows above the buttons.

### Delete project (built without a capture)

Modal "Delete project <name>?" with the typed confirmation "delete" (convention): "To confirm deletion, type "delete" in the field." Buttons "Cancel", "Delete". Success: "Project <name> deleted." and the projects list.

## Custom output setup (blueprints)

- h1 "Custom output setup" with "Info"; header action "Create blueprint" (primary). Description: "Custom output gives you the flexibility to define extractions customized to your data schema requirements. These extractions are not typically offered in the standard extractions. To configure custom output, you need to add a BDA blueprint into a BDA Project as a custom output configuration."
- Expandable container "BDA Blueprint" (expanded): "A blueprint is the way you specify your custom output configuration for a specific asset type, it allows you to transit information with a format that can merge into your data management system schema. Bedrock offers sample blueprints or can generate a blueprint based on your asset to help you get started. Each blueprint is assigned a modality, and can only process files of their respective modality." Then h3 "Ways to use blueprint" with a numbered list: "Use a single blueprint - You can use blueprint independently in API." and "Add blueprint(s) in a BDA Project as a custom output configuration. It can streamline your workflow with standard output or to group multiple blueprints into a set."
- Tabs (a segmented control) "Sample blueprints" and "Custom blueprints". **Sample blueprints is left out** (the emulator has none, see "Left out"), so Playground shows the custom blueprints table without the switch.
- Sample blueprints tab (captured, not built): "Sample blueprints (41)", "Table view" / "Cards view", "Add to project", description "Sample blueprints created and managed by Bedrock.", filter "Find blueprints", cards with "Blueprint ID", "Modality", "Class", "Description".
- Table "Your blueprints (0)", multi selection. Actions "Add to project" (a button dropdown), "Delete" (disabled with the reason "No blueprint selected"). Description "Blueprints created or edited by you." Filter placeholder "Find blueprints". Columns: "Name", "Modality", "Description", "Blueprint Id", "Class", "Created On (UTC+02:00)" (sorted descending). Empty state: "No custom blueprint created" with the link button "Create blueprint".
- "Add to project" items (convention; the menu was not opened): "Add to an existing project" (a modal "Add to project" with a "Project" select; it adds the selected blueprints to the project's custom output) and "Add to a new project" (Create project with the blueprints chosen).
- Description and Class come from the schema's `description` and `class` members.

### Create blueprint (built without a capture)

Convention labels; the console's create flow (upload a sample, generate with a prompt) needs a model and is left out.

- Container "Blueprint details": "Blueprint name" (constraint "Up to 128 letters, numbers, hyphens and underscores."), "Modality" (radio "Document", "Image", "Video", "Audio").
- Container "Schema" (description "A JSON schema with a class, a description and the fields to extract."): the JSON editor, prefilled with a draft-07 template (`$schema`, `description`, `class`, `type` `object`, `definitions`, `properties` with one example field). The JSON must parse to an object (the emulator stores any text).
- Footer "Cancel", "Create blueprint". Success: "Blueprint <name> created." and the blueprint details page.

### Blueprint details (built without a capture)

- h1 the blueprint name; actions "Delete", "Copy to Development" or "Copy to Live" (the stage that is not shown), "Create version", "Edit schema" (primary).
- A blueprint has up to two stages, each with its own schema. The page opens with the stage that was changed last. With two stages, a segmented control "Stage" ("Live stage", "Development stage") switches between them, and `?stage=` keeps the choice.
- Container "Blueprint details": "Blueprint name", "Blueprint ID", "Blueprint ARN" (copy), "Modality", "Class", "Description", "Stage", "KMS key", "Latest version", "Created On", "Last modified". Class, description and last change are those of the shown stage.
- Container "Schema": the schema as read-only JSON with a copy button.
- Table "Versions (n)": "Version" (a link that opens the version's schema in a modal), "Class", "Description", "Last modified"; single selection, action "Delete" (deletes that version). Empty: "No versions" / "Create a version to keep a copy of the current schema."
- "Create version" answers "Version <n> of blueprint <name> created." Bedrock makes a version only of the stage that was changed last, so on the other stage the button is disabled and says why.
- Container "Tags" with "Manage tags", as on the other Bedrock pages.

### Copy to the other stage (built without a capture)

Modal "Copy to the <stage> stage": "Copy the schema of the <stage> stage of <name> to the <stage> stage." When the blueprint has the target stage already, a warning "This replaces the <stage> stage" says before the copy that its schema is lost and holds it in "Schema that is replaced". Without it: "The blueprint has no <stage> stage yet, so the copy creates it. The two stages then change apart from each other." Buttons "Cancel", "Copy". A copy is refused when one of the stages changed since the dialog opened; the dialog then shows what is stored now, and the next "Copy" goes through. The page moves to the target stage. The button is disabled while both stages hold the same schema.

A project has one stage and no copy: UpdateDataAutomationProject with another stage moves the project. Playground shows the stage and leaves it alone, because the AWS docs say that the console does not show projects of the Development stage.

### Edit blueprint schema (built without a capture)

h1 "Edit blueprint" with the description "The <stage> stage of <name>."; the schema of the stage that the details page showed in the JSON editor; footer "Cancel", "Save changes" (UpdateBlueprint, with the KMS key the stage has). When the schema was changed elsewhere meanwhile, the save is refused and "Stored schema" shows it; saving again replaces it. Any other failure shows above the buttons.

## Libraries

Labels and layout follow saved console pages of 2026-12-28. The console opens every page of a library in the same way; what is Playground's own is named.

- **Libraries:** h1 with "Info" and "A library enhances detection accuracy of entities specific to your use cases in audio processing." An open section "How libraries work" with "Key benefits", "Entity types" and "How to use". Table "Libraries (n)" with "Delete library" and "Create library" (primary), "Find libraries", and the columns "Library name", "Status" ("Active", "Deleting"), "Library description", "Entity types" ("Custom vocabulary", the only one of Bedrock), "Created on (UTC<offset>)", the newest first. Empty: "No libraries", "No resources to display.", "Create library".
- **Create library** (a dialog): "Library name" ("Enter a library name", "Use only letters, numbers, hyphens, or underscores. Maximum of 128 characters."), "Description - optional" ("Enter a description for this library"; the console allows 128 characters, Playground the 300 of the API), and two closed sections with their texts: "KMS key for library editing - optional" ("Customize encryption settings (advanced)") and "Tags for library editing (n) - optional". Buttons "Cancel", "Create library". A section with an error opens on submit. The new library opens then (convention).
- **Library details:** h1 the name, actions "Delete library" and Playground's "Edit" (the description, the only setting that can change). A container without a heading: "Library ID" and "Status", "ARN", "Entity types", "Created on"; "Description" and "KMS key" are Playground's own. The page refreshes every 2 seconds while a job runs.
- **Associated projects (n):** a section that is closed at first, "Associate a project to your library to improve accuracy for custom vocabulary detection for the workloads you process with your project." Columns "Project name", "Project ID", "ARN", "Description", "Last modified (UTC<offset>)", and Playground's "Status". Empty: "No associated projects", "Associate projects". While the section is open it has Playground's "Dissociate project" (a modal) and "Associate projects" (a modal with a "Projects" multiselect and "Associate project"); the dialogs of the console were not captured. A project with another library is shown there but can't be chosen. When some of the projects fail, the modal stays open with these and says why. A project that got another library meanwhile leaves the choice with "<name> uses another library now and is no longer chosen. Dissociate that one first."
- **Tabs:** "Custom vocabulary" as in the console, and Playground's own "Ingestion jobs" and "Tags".
- **Custom vocabulary lists (n):** "Enhance speech recognition accuracy by adding specialized phrases. Each custom vocabulary is a language-specific list that improves transcription results." Columns "Vocabulary list name" (opens the list), "Language", "Phrase count", "Last modified (UTC<offset>)", and Playground's "Description". Actions: refresh, "Delete custom vocabulary list" (one list at a time), "Add custom vocabulary list" (primary). Both are disabled while a job runs, with the reason. "Download manifest" is left out.
- **Add custom vocabulary list:** the console's method "Add manually". "List details" with "List name" ("my_vocabulary_list", "Use only letters, numbers, hyphens, underscores, and no spaces. Maximum of 128 characters."), "Language" ("Select language"; English, German, Spanish, French, Italian, Portuguese, Japanese, Korean, Chinese, Taiwanese, Cantonese) and Playground's "Description - optional". "Phrases" with rows of "Add phrase" ("Enter phrase") and "Add display as - optional" ("Enter display as"), each "Max of 256 characters.", "Remove", "Add new phrase" and "You can add up to <n> more phrases." The console takes 500 phrases, because it sends them as a manifest file; a request of its own holds 100.
- **Custom S3 bucket:** a section with "S3 URI", the location of the job result, filled in with that of the last job and then marked "Bucket selected". It is not optional as in the console, which makes a bucket of its own when none is chosen. A missing or refused location opens the section, and it stays open while the location is corrected.
- **The page of a list:** h1 its name. On the left a container with "Language" and Playground's "Description - optional", and "Phrases (n)" with "Delete phrases" (the selected ones), "Add phrases" (a dialog with the rows of the add form), "Find phrases" and the columns "Phrase" and "Display as - optional". On the right "Summary of updates", "Review your changes before saving. All changes will be processed as a single update. Only one update can be processed at a time.", with "No updates." or one line for each kind of change (Playground's words), the "Custom S3 bucket", "Cancel" and "Save updates" (disabled without a change). The console changes the language behind a pencil; Playground shows the field.
- Each change of a list is an ingestion job that replaces the whole list; the flash bar says "Custom vocabulary update in progress. An ingestion job adds the list <name>." Adding a list with a name that exists is refused, because the job would replace that list. A save is refused when the list changed since the page was opened; the page then shows the stored description, language and phrases, and saving again replaces them. While a job of the library runs, the forms say so and can't be saved; when it ends, a page without a change shows the list as it is now.
- **Delete custom vocabulary list** (built without a capture): a modal with the output location, because deleting is a job too.
- **Ingestion jobs** (Playground's own table, as the AWS docs describe the statuses only for the API): "Job ID", "Operation" ("Add or update", "Delete"), "Status" ("In progress", "Completed", "Completed with errors", "Failed", with the error), "Started", "Ended", "Output location". Its description says that the emulator writes no result files.
- **Delete library:** "Delete "<name>" library", "Permanently delete "<name>" library? You cannot undo this action.", "To avoid accidental deletions, we ask you to provide additional written consent.", "To confirm this deletion, type "confirm"." Playground adds "Take the library out of its projects first." It is refused while a job of the library runs or a project uses it.

## Left out

| Item                                                       | Why                                                                                                                                                                                                      |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Quick start with demo", "Try demo", the use case cards    | The demo runs InvokeDataAutomationAsync on real files and shows the extraction; the emulator never runs a model. The use cases are static text around "Try demo", and only one of the four was captured. |
| "Download manifest" of the vocabulary lists                | Playground takes no manifest, so the file would have no use there.                                                                                                                                       |
| "Tags for library ingestion"                               | Playground shows no page of one job, so its tags could not be read.                                                                                                                                      |
| "Confirm cross-region support"                             | The emulator has one Region.                                                                                                                                                                             |
| Vocabulary from a manifest file ("Upload/select manifest") | The job of a manifest in the JSON Lines format that Bedrock documents always ends "Failed" in the emulator. Phrases are entered in the form.                                                             |
| Sample blueprints tab                                      | `ListBlueprints` with `resourceOwner` `SERVICE` is always empty: the emulator has none of Bedrock's 41 sample blueprints, so the tab could never fill.                                                   |
| Create blueprint from a sample file or a prompt            | Needs a model to generate the schema; Playground's form takes the schema JSON.                                                                                                                           |
| Test a project in the console, project inference           | InvokeDataAutomationAsync on files; out of scope like the demo.                                                                                                                                          |
| Blueprint optimization                                     | InvokeBlueprintOptimizationAsync ends with "Success", but the schema stays as it was and no result file is written.                                                                                      |
| Tags on the create forms                                   | The details pages have them.                                                                                                                                                                             |

## Emulator behaviour

Release 1.0.533, probed 2026-11-20 (the general write probe is in `bedrock.md`):

- **Blueprint lists** hold one entry for each blueprint, with the stage changed last and the latest `blueprintVersion`, but no modality, class or description, so Playground reads each blueprint with GetBlueprint.
- **Blueprint stages:** `LIVE` and `DEVELOPMENT` are independent, each with its own schema and last modified time. The KMS key belongs to the whole blueprint: an update of one stage sets it for both. Created without a stage, a blueprint is `LIVE`. GetBlueprint and UpdateBlueprint without a stage take the stage that was changed last; GetBlueprint with a stage that the blueprint does not have answers 404. CopyBlueprintStage creates the target stage or replaces its schema without a question. DeleteBlueprint removes both stages.
- **Blueprint schemas** are not validated (`{not json` is stored). Modalities DOCUMENT, IMAGE, VIDEO and AUDIO are all accepted.
- **Blueprint versions:** CreateBlueprintVersion takes no stage: it copies the one that was changed last, and numbers 1, 2, ...; GetBlueprint with `blueprintVersion` answers the snapshot (its stage reads `LIVE`); DeleteBlueprint with `blueprintVersion` deletes only that version; there is no ListBlueprintVersions. UpdateBlueprint changes the working schema, not the versions.
- **Project lists** carry name, stage, type and creation time but no description, status or last modified time, so Playground reads each project with GetDataAutomationProject. `ListDataAutomationProjects` without a filter lists both stages.
- **Project stages:** created without `projectStage` a project is `LIVE`. GetDataAutomationProject without a stage answers either stage; UpdateDataAutomationProject without a stage keeps it (with one, it moves the project to that stage).
- **Project status:** `IN_PROGRESS` for about a second after create, update and delete, then `COMPLETED`.
- **Standard output defaults:** a file type left out of `standardOutputConfiguration` gets the emulator's defaults (document: page and element granularity, Markdown; image: text detection, bounding boxes, image summary; video: text detection, bounding boxes, video and chapter summaries; audio: transcript).
- **Update replaces:** UpdateDataAutomationProject without `customOutputConfiguration` removes every blueprint from the project. An unknown blueprint ARN is refused on update but accepted on create.
- **Deleting a blueprint** that a project uses succeeds.
- **Update without a description** clears it: UpdateDataAutomationProject without `projectDescription` removes the description, so Playground always sends the current one. UpdateDataAutomationProject and UpdateBlueprint without `encryptionConfiguration` also remove the KMS key.
- **Filters:** `ListBlueprints` with `blueprintArn` works (Playground reads the latest version that way); `ListDataAutomationProjects` with `blueprintFilter` answers no projects even when one uses the blueprint.
- **Library limits:** a project takes one library. The limits of Bedrock for the number of libraries, for phrases in a library and for one ingestion job at a time are not checked, and a library can be deleted while a job runs; Playground checks the last two itself.
- **Ingestion jobs** end after about 3 seconds. UPSERT replaces the whole list. The bucket of the output location must exist (400 "Invalid input parameter provided."), but nothing is written to it. Playground looks for the bucket first and names a missing one at the location field. The characters of a phrase are not checked against the language. A DELETE job for an ID that does not exist ends as completed, so Playground looks for the list first.
- **Libraries in projects:** DeleteDataAutomationLibrary answers 400 while a project uses the library. The emulator does not check the KMS key of a library.
