# Amazon Bedrock: Data Automation and Evaluations

The build-assess area of the Bedrock console: Data Automation (overview, projects, custom blueprints) and Evaluations (automatic model evaluation jobs). See `bedrock.md` for the shared chrome, side navigation, scope and the service-wide emulator behaviour. Labels are verbatim from the real console unless marked "(convention)". Agents (classic) is out of scope (see `bedrock.md` "Scope").

## Captures

Saved console pages of 2026-11-20; values seen in them are written here as `<account>`, `<name>` and `<id>`.

| File                                        | Screen                                                             |
| ------------------------------------------- | ------------------------------------------------------------------ |
| `36-data-automation-overview.html`          | Data Automation overview (`#/bda/how-it-works`)                    |
| `37-data-automation-projects.html`          | Projects, empty (`#/bda/project`)                                  |
| `38-data-automation-blueprints-sample.html` | Custom output setup, Sample blueprints tab, 41 blueprints as cards |
| `39-data-automation-blueprints-custom.html` | Custom output setup, Custom blueprints tab, empty                  |
| `41-evaluations.html`                       | Evaluations, Models tab, empty (`#/eval/evaluation`)               |

Not opened in the console: the Evaluations RAG tab, the Create menus of Evaluations, the create project and create blueprint forms, any project, blueprint or evaluation job details page, Libraries, and the demo.

## Playground routes

ARNs hold `:` and `/`, so each travels as one URL-encoded path segment. Static segments (`create`) are registered before the parameters.

| Route                                                    | Page                                                  | Document title segment      |
| -------------------------------------------------------- | ----------------------------------------------------- | --------------------------- |
| `/bedrock/data-automation`                               | Data Automation overview                              | Data Automation overview    |
| `/bedrock/data-automation/projects`                      | Projects                                              | Data Automation Projects    |
| `/bedrock/data-automation/projects/create`               | Create project (built without a capture)              | Create project              |
| `/bedrock/data-automation/projects/:projectArn`          | Project details (built without a capture)             | `<project id>`              |
| `/bedrock/data-automation/projects/:projectArn/edit`     | Edit project (built without a capture)                | Edit project                |
| `/bedrock/data-automation/blueprints`                    | Custom output setup                                   | Data Automation Blueprints  |
| `/bedrock/data-automation/blueprints/create`             | Create blueprint (built without a capture)            | Create blueprint            |
| `/bedrock/data-automation/blueprints/:blueprintArn`      | Blueprint details (built without a capture)           | `<blueprint id>`            |
| `/bedrock/data-automation/blueprints/:blueprintArn/edit` | Edit blueprint schema (built without a capture)       | Edit blueprint              |
| `/bedrock/evaluations`                                   | Evaluations                                           | Evaluation Jobs List        |
| `/bedrock/evaluations/create`                            | Create automatic model evaluation (without a capture) | Create automatic evaluation |
| `/bedrock/evaluations/:jobArn`                           | Evaluation job details (built without a capture)      | `<job id>`                  |

API routes (under `/api/bedrock`):

| Method and path                                       | Operation                                                                                   |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `GET /data-automation/projects`                       | ListDataAutomationProjects (every page, both stages), then GetDataAutomationProject of each |
| `POST /data-automation/projects`                      | CreateDataAutomationProject, then Get; 201                                                  |
| `GET /data-automation/projects/:arn`                  | GetDataAutomationProject                                                                    |
| `PATCH /data-automation/projects/:arn`                | UpdateDataAutomationProject with what changed and the rest as it is stored, then Get        |
| `POST /data-automation/projects/:arn/blueprints`      | Adds blueprints to the custom output: Get, then UpdateDataAutomationProject; 204            |
| `DELETE /data-automation/projects/:arn`               | DeleteDataAutomationProject; 204                                                            |
| `GET /data-automation/blueprints`                     | ListBlueprints (account, every stage and page), then GetBlueprint of each                   |
| `POST /data-automation/blueprints`                    | CreateBlueprint; 201                                                                        |
| `GET /data-automation/blueprints/:arn`                | GetBlueprint                                                                                |
| `PUT /data-automation/blueprints/:arn`                | UpdateBlueprint (the schema)                                                                |
| `DELETE /data-automation/blueprints/:arn`             | DeleteBlueprint; 204                                                                        |
| `GET /data-automation/blueprints/:arn/versions`       | GetBlueprint of each version from 1 to the latest; deleted versions are skipped             |
| `POST /data-automation/blueprints/:arn/versions`      | CreateBlueprintVersion; 201                                                                 |
| `DELETE /data-automation/blueprints/:arn/versions/:v` | DeleteBlueprint with `blueprintVersion`; 204                                                |
| `GET /evaluation-jobs`                                | ListEvaluationJobs `applicationTypeEquals` `ModelEvaluation` (every page, newest first)     |
| `POST /evaluation-jobs`                               | CreateEvaluationJob (automated, one dataset and its metrics), then Get; 201                 |
| `GET /evaluation-jobs/:arn`                           | GetEvaluationJob                                                                            |
| `POST /evaluation-jobs/:arn/stop`                     | StopEvaluationJob; 204                                                                      |
| `POST /evaluation-jobs/batch-delete`                  | BatchDeleteEvaluationJob; 200 with the deleted jobs and the per-job errors                  |

## Shared chrome

- **Document titles:** "Data Automation overview | Amazon Bedrock | <region>", "Data Automation Projects | Amazon Bedrock | <region>", "Data Automation Blueprints - sample blueprints | Amazon Bedrock | <region>" (both blueprint tabs) and "Evaluation Jobs List | AmazonBedrock | <region>" (sic). Playground keeps the segments, drops " - sample blueprints" (Playground shows no sample blueprints) and names the form and details pages.
- **Breadcrumbs:** "Amazon Bedrock" > "Data Automation"; "Amazon Bedrock" > "Data Automation" > "Projects"; "Amazon Bedrock" > "Data Automation" > "Custom output setup"; "Amazon Bedrock" > "Evaluations". Form and details pages add the resource name and the form name (convention).
- **Side nav:** "Data Automation" under **Build** and "Evaluations" under **Assess** (see `bedrock.md`). The projects and blueprints pages are reached from the Data Automation overview, as in the console.

## Data Automation overview

- h1 "Data Automation" with "Info". Description: "Bedrock Data Automation (BDA) enables you to automate the generation of valuable insights from unstructured multimodal content such as documents, images, video, and audio to build generative AI (e.g. Retrieval Augmented Generation or RAG) and other data-driven (e.g. Extract-Transform-Load or ETL) applications."
- Container "Overview": an illustration (files into a "Project" funnel, out to "Standard output" and "Custom output") on the left, and the steps stacked on the right, each with an h4 title, a secondary description and a normal button link. Playground stacks the two steps it keeps, without the illustration:
  1. "Quick start with demo": "Get started with BDA by experimenting with sample files or uploading your own documents. Choose "Try demo" to explore the features and see how Data Automation works." Button "Try demo". **Left out** (see "Left out").
  2. "Custom output setup": "BDA Custom output lets you define exactly what information to extract using customizable templates called "blueprints." Create blueprints to specify your desired output fields and formatting requirements. Choose "Manage blueprints" to browse our curated catalog or build your own." Button "Manage blueprints" (opens Custom output setup).
  3. "Project configuration": "Create a project to configure standard output and/or custom output to extract information based on your specific use case. Once your project is created, you can test it in console or use it for inference via a BDA API call." Button "Set up projects" (opens Projects).
  4. "Libraries" (badge "new"): "Enhance recognition accuracy by adding custom entities to your libraries. Train the system to improve audio transcription with specialized vocabulary. Your libraries work across audio content types—for consistent, cross-modal recognition." Button "Manage libraries". **Left out.**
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
- Table "Custom output blueprints (n)": "Name" (links to the blueprint), "Modality", "Blueprint Id", "Stage"; empty "No blueprints" / "This project has no custom output." A blueprint that no longer exists shows its id.

### Edit project (built without a capture)

The create form with the name read-only; footer "Cancel", "Save changes". Only what the user changed is saved: UpdateDataAutomationProject replaces the whole configuration, so the API applies each changed setting and each added or removed blueprint to the current project and sends the rest back as it is stored (override settings, libraries, KMS key), without a stage (the project keeps its stage). A failure shows above the buttons.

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

- h1 the blueprint name; actions "Delete", "Create version", "Edit schema" (primary).
- Container "Blueprint details": "Blueprint name", "Blueprint ID", "Blueprint ARN" (copy), "Modality", "Class", "Description", "Stage", "Latest version", "Created On", "Last modified".
- Container "Schema": the schema as read-only JSON with a copy button.
- Table "Versions (n)": "Version" (a link that opens the version's schema in a modal), "Class", "Description", "Last modified"; single selection, action "Delete" (deletes that version). Empty: "No versions" / "Create a version to keep a copy of the current schema."
- "Create version" answers "Version <n> of blueprint <name> created."

### Edit blueprint schema (built without a capture)

h1 "Edit blueprint"; the schema in the JSON editor; footer "Cancel", "Save changes" (UpdateBlueprint, with the KMS key the blueprint has). When the schema was changed elsewhere meanwhile, the save is refused and "Stored schema" shows it; saving again replaces it. Any other failure shows above the buttons.

## Evaluations

- h1 "Evaluations" with "Info".
- Tabs "Models" and "RAG". **RAG is left out**, so Playground shows the Models content without the tab bar.
- h2 "Model evaluation" with "Info", description "Create and review model evaluation jobs".
- Expandable container "How it works" (expanded), two cards:
  - h3 "Automatic": "The automatic approach offers 2 options for evaluation:" with the bullets "**Programmatic**: Evaluate performances using just the model and metrics you select." and "**LLM as a judge**: A pre-trained model evaluates your model's responses using metrics you've selected." Button dropdown "Create" (items not captured).
  - h3 "Human": "**Bring your own work team**: Evaluate responses from up to 2 models using your own work team. You can define evaluation metrics specific to your job." Button "Create". **Left out.**
  - Playground keeps the Automatic card with only the Programmatic bullet (without the "2 options" sentence) and a plain "Create" button that opens the programmatic form.
- Table "Model evaluations" (no counter), multi selection. Actions "Compare", "Stop", "Delete", "Create" (primary button dropdown). Description "Assess the performance or effectiveness of your model." Filter placeholder "Find evaluation". Columns "Evaluation name", "Creation time (GMT)", "Status", "Inference source", "Evaluation type". Empty state "No model evaluations" / "No model evaluations to display" (no button).
- Playground: refresh first, "Compare" left out, "Create" is a plain primary button (the only built form). "Stop" is enabled when every selected job is in progress, "Delete" when every selected job has finished (the emulator refuses to delete a running job). The list refreshes every 3 seconds while a job runs.
- "Evaluation type" (convention): "Automatic: Programmatic", "Automatic: LLM as a judge" (a job with evaluator models) or "Human"; "Inference source" is the model name (the model id when the catalog lacks it).

### Create automatic model evaluation (built without a capture)

Convention labels after the console's create form. Breadcrumbs "Evaluations" > "Create automatic evaluation".

- Container "Evaluation details": "Evaluation name" (constraint "Up to 63 lowercase letters, numbers and hyphens. Start and end with a letter or number."), "Description - optional" (up to 200 characters).
- Container "Model": "Model" with "Select model" (on-demand foundation models only: `includeInferenceProfiles={false}`).
- Container "Task type": "Task type" select "General text generation", "Text summarization", "Question and answer", "Text classification".
- Container "Metrics and datasets": "Metrics" checkboxes "Toxicity", "Accuracy", "Robustness" (text classification offers Accuracy and Robustness); "Prompt dataset" radio "Use a built-in dataset" or "Use your own prompt dataset"; "Built-in dataset" select, by task type: General text generation "BOLD", "RealToxicityPrompts", "T-REx", "WikiText2"; Text summarization "Gigaword"; Question and answer "BoolQ", "NaturalQuestions", "TriviaQA"; Text classification "Women's Ecommerce Clothing Reviews"; own dataset: "Dataset name" and "S3 URI for your prompt dataset" (a `.jsonl` object; S3 picker).
- Container "Evaluation results": "S3 URI for evaluation results" (S3 picker).
- Container "Permissions": "Service role" via the shared service role field, a new role suggested as `AmazonBedrockExecutionRoleForEvaluation_<suffix>`.
- Footer "Cancel", "Create". Success: "Evaluation job <name> created." and the job details page.

### Evaluation job details (built without a capture)

- h1 the job name; actions "Stop" while in progress, "Delete" once finished.
- Container "Evaluation details": "Evaluation name", "Job ARN" (copy), "Status", "Evaluation type", "Description", "Service role", "Creation time", "Last modified time", "Failure messages" (when the job failed).
- Container "Models": "Model" (name and id).
- Container "Task type and metrics": "Task type", "Prompt dataset" (built-in name, or the dataset name and its S3 URI), "Metrics".
- Container "Evaluation results": "S3 URI" of the output location (copy); the emulator writes `<output prefix>/<job name>/<job id>/models/<model id>/taskTypes/<task type>/datasets/<dataset>/output.jsonl`.
- Refreshes every 3 seconds while the job is in progress or stopping.

## Left out

| Item                                                    | Why                                                                                                                                                                                                      |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Quick start with demo", "Try demo", the use case cards | The demo runs InvokeDataAutomationAsync on real files and shows the extraction; the emulator never runs a model. The use cases are static text around "Try demo", and only one of the four was captured. |
| Libraries ("Manage libraries")                          | Not opened in the console; ListDataAutomationLibraryEntities is a stub (501), so a library's entities could never be shown.                                                                              |
| Sample blueprints tab                                   | `ListBlueprints` with `resourceOwner` `SERVICE` is always empty: the emulator has none of Bedrock's 41 sample blueprints, so the tab could never fill.                                                   |
| Create blueprint from a sample file or a prompt         | Needs a model to generate the schema; Playground's form takes the schema JSON.                                                                                                                           |
| Test a project in the console, project inference        | InvokeDataAutomationAsync on files; out of scope like the demo.                                                                                                                                          |
| Copy a blueprint stage (DEVELOPMENT to LIVE)            | The console screens captured show no stage action; the emulator keeps one stage per blueprint, so the details page only shows it.                                                                        |
| Tags on projects and blueprints                         | Not on any captured screen; the emulator supports them (`ListTagsForResource`).                                                                                                                          |
| Evaluations RAG tab                                     | Not opened in the console. RAG evaluation jobs need a knowledge base that can retrieve, and Retrieve fails on managed knowledge bases (see `bedrock.md`).                                                |
| "Compare"                                               | Compares the result reports of completed jobs; the emulator's results hold no model output (every score 0).                                                                                              |
| Human evaluation ("Bring your own work team")           | Needs a SageMaker flow definition and a work team the emulator does not model.                                                                                                                           |
| LLM as a judge                                          | Not probed with an evaluator model; the Create menu's items were not captured.                                                                                                                           |
| Evaluation result report (metric scores)                | Not built: the job writes `output.jsonl` with each record's scores to S3, and the details page shows the results location instead.                                                                       |
| Evaluation inference parameters, KMS key, tags          | Not needed by the emulator; the form keeps to the model, task, dataset, metrics, output and role.                                                                                                        |

## Emulator behaviour

Release 1.0.533, probed 2026-11-20 (the general write probe is in `bedrock.md`):

- **Blueprint lists hold no names:** `ListBlueprints` summaries carry only `blueprintArn`, `creationTime` and the latest `blueprintVersion` (no name, stage or modality), so Playground reads each blueprint with GetBlueprint.
- **Blueprint stages:** a blueprint holds one stage. Created without one it is `LIVE`; GetBlueprint without a stage answers whatever stage it has, and with the other stage 404. CopyBlueprintStage succeeds even when the blueprint already has the target stage.
- **Blueprint schemas** are not validated (`{not json` is stored). Modalities DOCUMENT, IMAGE, VIDEO and AUDIO are all accepted.
- **Blueprint versions:** CreateBlueprintVersion numbers 1, 2, ...; GetBlueprint with `blueprintVersion` answers the snapshot (its stage reads `LIVE`); DeleteBlueprint with `blueprintVersion` deletes only that version; there is no ListBlueprintVersions. UpdateBlueprint changes the working schema, not the versions.
- **Project lists** carry name, stage, type and creation time but no description, status or last modified time, so Playground reads each project with GetDataAutomationProject. `ListDataAutomationProjects` without a filter lists both stages.
- **Project stages:** created without `projectStage` a project is `LIVE`. GetDataAutomationProject without a stage answers either stage; UpdateDataAutomationProject without a stage keeps it (with one, it moves the project to that stage).
- **Project status:** `IN_PROGRESS` for about a second after create, update and delete, then `COMPLETED`.
- **Standard output defaults:** a file type left out of `standardOutputConfiguration` gets the emulator's defaults (document: page and element granularity, Markdown; image: text detection, bounding boxes, image summary; video: text detection, bounding boxes, video and chapter summaries; audio: transcript).
- **Update replaces:** UpdateDataAutomationProject without `customOutputConfiguration` removes every blueprint from the project. An unknown blueprint ARN is refused on update but accepted on create.
- **Deleting a blueprint** that a project uses succeeds.
- **Update without a description** clears it: UpdateDataAutomationProject without `projectDescription` removes the description, so Playground always sends the current one. UpdateDataAutomationProject and UpdateBlueprint without `encryptionConfiguration` also remove the KMS key.
- **Filters:** `ListBlueprints` with `blueprintArn` works (Playground reads the latest version that way); `ListDataAutomationProjects` with `blueprintFilter` answers no projects even when one uses the blueprint.
- **Evaluation jobs by ARN only:** GetEvaluationJob, StopEvaluationJob and BatchDeleteEvaluationJob refuse a bare job id (400), so Playground's routes carry the job ARN.
- **Deleting a running job:** (up to 1.0.1111, when jobs still ran) BatchDeleteEvaluationJob of an `InProgress` job fails the whole request with 400 `ValidationException` "Evaluation job: <arn> is in status InProgress and cannot be deleted. An evaluation job can only be deleted if it has following status FAILED, COMPLETED, and STOPPED." A missing job comes back in `errors` (code 404). Deleted jobs come back by id, not ARN; their results stay in S3.
- **ListEvaluationJobs** answers 5 jobs per page when `maxResults` is not set; `applicationTypeEquals`, `statusEquals`, `nameContains` and sorting work. Summaries carry `modelIdentifiers`, `evaluationTaskTypes`, `jobType` and `applicationType`.
- **Built-in datasets** served: `Builtin.BoolQ`, `Builtin.NaturalQuestions`, `Builtin.TriviaQA`, `Builtin.Gigaword`, `Builtin.Bold`, `Builtin.RealToxicityPrompts`, `Builtin.TREX`, `Builtin.WikiText2`, `Builtin.WomensEcommerceClothingReviews`. Any other name (`Builtin.T-REx`) is accepted on create and fails the job: "The dataset <name> is neither one of the built-in prompt datasets this emulator serves nor a dataset with a datasetLocation. ..."
- **Models:** a foundation model id or ARN works; an unknown model id is accepted on create and fails the job ("The provided model identifier is invalid.").
- **Job run:** since 1.0.1166 a job is already `Completed` in the CreateEvaluationJob answer (up to 1.0.1111 it ran `InProgress` to `Completed` in about three seconds), so Stop and the delete refusal can no longer be reached; deleting it answers status `Deleting`, then 404. The output (`output.jsonl`) holds each prompt, the emulator's fixed model response and `automatedEvaluationResult.scores` per metric.
- **Stop** of a finished job is 400 "Evaluation job: <arn> is already in a stopped state."
