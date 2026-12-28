# Amazon Bedrock inference screen specs

Inference profiles, Prompt routers and Batch inference (Wave 4, area `inference`). Labels are verbatim from the real console unless marked "(convention)". The shared chrome, side navigation, scope and emulator source scan are in `bedrock.md`; `docs/service-coverage/bedrock.md` records what is built.

## Captures

All are saved console pages of 2026-11-20; see `bedrock.md` "Captures" for how to read them. Values seen in them (account, ARNs, names) are written here as `<account>`, `<name>`, `<model arn>` and `<id>`.

| File                                           | Screen                                                    |
| ---------------------------------------------- | --------------------------------------------------------- |
| `12-inference-profiles-system.html`            | Inference profiles, System-defined tab, 59 profiles       |
| `13-inference-profiles-application.html`       | Inference profiles, Application tab, empty                |
| `14-create-application-inference-profile.html` | Create application inference profile                      |
| `15-batch-inference.html`                      | Batch inference, empty                                    |
| `16-create-batch-inference.html`               | Create batch inference job                                |
| `17-provisioned-throughput.html`               | Provisioned Throughput, empty                             |
| `20-prompt-routers-configured.html`            | Prompt Routers, Configured tab, empty                     |
| `21-prompt-routers-default.html`               | Prompt Routers, Default tab, 2 default routers (as cards) |

## Playground routes

Ids that hold `:` or `/` (system profile ids, router ARNs) are one URL-encoded path segment. Static segments (`create`) are registered before the parameters.

| Route                                      | Page                                                         | Document title segment               |
| ------------------------------------------ | ------------------------------------------------------------ | ------------------------------------ |
| `/bedrock/inference-profiles`              | Inference profiles; `?tab=system` (default) or `application` | Cross-region inference               |
| `/bedrock/inference-profiles/create`       | Create application inference profile                         | Create application inference profile |
| `/bedrock/inference-profiles/:id`          | Inference profile details (system or application)            | `<profile id>`                       |
| `/bedrock/prompt-routers`                  | Prompt Routers; `?tab=configured` (default) or `default`     | Prompt Routers                       |
| `/bedrock/prompt-routers/create`           | Configure prompt router (built without a capture)            | Configure prompt router              |
| `/bedrock/prompt-routers/:arn`             | Prompt router details (built without a capture)              | `<router id>`                        |
| `/bedrock/batch-inference`                 | Batch inference                                              | Batch Inference                      |
| `/bedrock/batch-inference/create`          | Create batch inference job                                   | Create batch inference job           |
| `/bedrock/batch-inference/:jobId`          | Batch inference job details (built without a capture)        | `<job id>`                           |
| `/bedrock/provisioned-throughput`          | Provisioned Throughput                                       | Provisioned Throughput               |
| `/bedrock/provisioned-throughput/purchase` | Purchase Provisioned Throughput (built without a capture)    | Purchase Provisioned Throughput      |
| `/bedrock/provisioned-throughput/:arn`     | Provisioned Throughput details (built without a capture)     | `<id>`                               |

API routes (under `/api/bedrock`):

| Method and path                                 | Operation                                                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------------- |
| `GET /inference-profiles?type=SYSTEM_DEFINED`   | ListInferenceProfiles (every page); `type=APPLICATION` for application profiles |
| `GET /inference-profiles/:id`                   | GetInferenceProfile (id or ARN)                                                 |
| `POST /inference-profiles`                      | CreateInferenceProfile (`modelSource.copyFrom`), then Get; 201                  |
| `DELETE /inference-profiles/:id`                | DeleteInferenceProfile; 204                                                     |
| `GET /inference-profiles/:id/tags`              | ListTagsForResource (application profiles only)                                 |
| `PUT /inference-profiles/:id/tags`              | UntagResource of the removed keys, TagResource of the new and changed ones      |
| `GET /prompt-routers?type=default`              | ListPromptRouters (every page); `type=custom` for configured routers            |
| `GET /prompt-routers/:arn`                      | GetPromptRouter                                                                 |
| `POST /prompt-routers`                          | CreatePromptRouter, then Get; 201                                               |
| `DELETE /prompt-routers/:arn`                   | DeletePromptRouter; 204                                                         |
| `GET /batch-inference-jobs`                     | ListModelInvocationJobs (every page, newest first)                              |
| `GET /batch-inference-jobs/:id`                 | GetModelInvocationJob (job id or ARN)                                           |
| `POST /batch-inference-jobs`                    | CreateModelInvocationJob, then Get; 201                                         |
| `POST /batch-inference-jobs/:id/stop`           | GetModelInvocationJob, then StopModelInvocationJob with the ARN; 204            |
| `GET /provisioned-throughputs`                  | ListProvisionedModelThroughputs (every page)                                    |
| `POST /provisioned-throughputs`                 | CreateProvisionedModelThroughput, then Get; 201                                 |
| `GET /provisioned-throughputs/:arn`             | GetProvisionedModelThroughput                                                   |
| `DELETE /provisioned-throughputs/:arn`          | DeleteProvisionedModelThroughput; 204                                           |
| `GET`, `PUT /provisioned-throughputs/:arn/tags` | ListTagsForResource; UntagResource and TagResource of what changed              |

## Shared chrome

- **Document titles:** "Cross-region inference | Amazon Bedrock | <region>" (both inference profile tabs), "Batch Inference | Amazon Bedrock | <region>", "Prompt Routers | Amazon Bedrock | <region>" (both router tabs); the two create forms read only "Amazon Bedrock | <region>". Playground keeps the console's segments and names the form pages.
- **Breadcrumbs:** "Amazon Bedrock" > "Inference profiles" (> "Create inference profile"); "Amazon Bedrock" > "Batch inference" (> "Create batch inference job"); "Amazon Bedrock" > "Prompt Routers". Detail pages end with the resource name (convention; it shows the id until the resource has loaded). "Configure prompt router" ends the router form's crumbs (convention).
- **Side nav:** "Inference profiles" and "Batch inference" under **Infer**, "Prompt router models" under **Tune** (see `bedrock.md`).

## Inference profiles

### Page header

- h1 "Inference profiles" with "Info".
- Description: "An inference profile defines a model and the Regions to which it can route inference requests. You can use inference profiles to track costs and metrics for inference requests made to the Regions in it. Inference profiles also increase throughput and improve resiliency by routing your requests across multiple AWS Regions during peak utilization bursts."
- An expandable container "How it works" (expanded). Its content changes with the tab:
  - System-defined: "Select a system-defined inference profile" / "Select a system-defined inference profile from the table to view information about the model and Regions to which it can route inference requests." and "Use a system-defined inference profile" / "You can do cross-region inference by specifying a system-defined inference profile ID or its ARN when running model inference or using an Amazon Bedrock resource. You can also create a application inference profile from the system-defined one to track costs and usage."
  - Application: "Create application inference profile" / "Create a application inference profile by selecting the foundation model or system-defined inference profile that defines the model and Regions in which you want to track costs and usage.", "Use during invocation" / "Select a application inference profile when running model inference or using an Amazon Bedrock resource. Requests will be dynamically routed to Regions in the inference profile depending on on-demand capacity." and "Review costs and usage for an inference profile" / "Application inference profiles support cost allocation tags, so that on-demand foundation model costs can be tracked and allocated. You can review metrics to monitor into cost and usage." (sic, both).
- Tabs: "System-defined", "Application".

### System-defined tab

- Table header "System-defined inference profiles (59)" with "Info". No actions and no row selection.
- Filter placeholder "Find inference profiles"; pagination and the preferences cog (page size 10).
- Columns: "Name" (link), "Model" (link to the model), "Description", "Inference profile ID" (with a copy icon), "Inference profile ARN", "AWS Regions". Lines do not wrap; the table scrolls sideways.
- Values seen: name "EU Anthropic Claude 3 Haiku", model "Claude 3 Haiku", description "Routes requests to Anthropic Claude 3 Haiku in eu-central-1, eu-west-1 and eu-west-3.", ID `eu.anthropic.claude-3-haiku-20240307-v1:0`, ARN `arn:aws:bedrock:<region>:<account>:inference-profile/<profile id>`, Regions one per line: "Europe (Ireland) eu-west-1," ... "Europe (Frankfurt) eu-central-1" (comma after every Region but the last).
- Playground: the model is plain text: the foundation model name from the shared model options or, for a model the emulator's catalog lacks, the profile name without its geography prefix ("Anthropic Claude 3 Haiku"; see "Emulator behaviour").

### Application tab

- Table header "Application inference profiles (0)" with "Info". Actions in order: refresh icon button, "Delete", "Create inference profile" (primary). Multi selection (checkboxes); "Delete" needs a selection.
- Filter placeholder "Find inference profiles"; pagination and the preferences cog.
- Columns: "Name", "Model", "Status", "Description", "Inference profile ID", "Inference profile ARN", "AWS Regions", "Creation time", "Last updated".
- Empty state: "No base models" (sic) / "There are currently no resources." Playground adds the "Create inference profile" button (convention).

### Create application inference profile

- h1 "Create application inference profile" with "Info". No description.
- Container "Inference profile details":
  - "Name", placeholder "Enter name", constraint "Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen). The name can have up to 50 characters."
  - "Description - optional", textarea placeholder "Enter description", constraint "The description can have up to 200 characters."
  - "Select model", description "Select a model to use with the inference profile.", button "Select model" (the shared "Select model" modal; both on-demand foundation models and system inference profiles are valid sources).
- Container "Tags": "Use tags to filter and search for resources, and track AWS costs associated with your application inference profile." Empty "No tags associated with the resource.", "Add new tag", "You can add up to {50} more tags." (sic; Playground writes the number without braces).
- Footer: "Cancel", "Create application inference profile" (primary).
- Playground sends `modelSource.copyFrom` = the selection's ARN (the foundation model ARN for on-demand, or the system profile ARN), then opens the new profile with "Inference profile <name> created." (convention).

### Inference profile details (built without a capture)

- Title: the profile name. Actions: "Delete" (application profiles only).
- Container "Inference profile details" (convention): "Name", "Inference profile ID", "Inference profile ARN" (copy), "Status", "Type" ("System-defined" or "Application"), "Description", "Creation time", "Last updated".
- Table "Models (n)": "Model", "Model ARN", "AWS Region".
- Application profiles only: "Tags (n)" table with "Manage tags" (a modal with the tags editor and "Save changes"; success "Tags of the inference profile updated.").
- Delete: a modal "Delete <name>?" with the typed confirmation "delete" ('To confirm deletion, type "delete" in the field.'); the list's "Delete" uses the same modal for one or several profiles ("Delete 2 inference profiles?"). Success: "Inference profile <name> deleted." / "2 inference profiles deleted.".

## Prompt Routers

### Page header

- h1 "Prompt Routers" with "Info"; description "Route requests between foundational models from the same family, optimizing for response quality and cost."
- Expandable container "How it works": "Experiment with default routers" / "Choose from prompt routers that route requests between Claude Sonnet 3.5 and Claude Haiku, or between Llama 3.1 7B and Llama 3.1 80B.", "Configure prompt router" / "Set up the router to route requests between specific models, ensuring full control over models used in your applications." with the button "Configure router", "Use for production" / "Save time on testing and complex orchestration workflows. Use Invoke and Converse API operations to incorporate routers into generative AI applications."
- Tabs: "Configured", "Default".

### Configured tab

- Table header "Configured prompt routers" (no counter) with "Info" and the description "Configure your own router by choosing specific models and routing criteria." On the right: "Last Updated" over the time of the last load ("Nov 20, 2026, 8:41 AM UTC"), the refresh icon button, "Actions" (dropdown, disabled without a selection), "Configure prompt router" (primary). Multi selection.
- Filter placeholder "Find prompt routers"; pagination ("Page 1 of all pages").
- Columns: "Name", "Routing criteria", "Selected models", "Created at".
- Empty state: "No prompt routers" / "There are currently no resources." with "Configure prompt router".
- The "Actions" items were not in the DOM. Playground lists "Delete" (convention).
- Playground: "Routing criteria" reads "Response quality difference: 25%"; "Selected models" lists the model names behind the router's inference profiles ("Claude 3 Haiku, Claude 3.5 Sonnet").

### Default tab

- Header "Default routers (2)", "Last Updated <time>", "Open in playground" (disabled until a card is selected), description "Bedrock offers pre-configured prompt routers for different model providers."
- Cards with single selection ("Item selection"): the router name (link), "Routing models" ("Nova Lite, Nova Pro"), "Routing criteria" ("Response quality difference: 0%", a popover button). One card title in the capture reads "aAnthropic Prompt Router" (sic).
- Playground shows the cards without selection and without "Open in playground" (see "Left out"); the emulator lists 3 default routers (Nova, Anthropic, Meta).

### Configure prompt router (built without a capture)

The console's form was not opened. Playground builds it from the API and console conventions:

- h1 "Configure prompt router".
- Container "Prompt router details": "Router name" (placeholder "Enter a router name", constraint "Up to 64 letters, numbers, spaces, hyphens and underscores; a separator cannot follow another."), "Description - optional" (textarea, up to 200 characters, the profile description pattern).
- Container "Routing configuration", description "Choose two models from the same model family. The router sends each request to the model that it predicts gives the best response at the lowest cost.":
  - "Model 1" and "Model 2": the system inference profiles from the shared model options, each shown by name with its id; "Model 2" ("A model of the same family as model 1.") offers only the profiles whose model id starts with the same family as "Model 1" (`anthropic.`, `meta.`, `amazon.`).
  - "Fallback model": one of the two chosen models ("The model the router uses when neither model meets the routing criteria.").
  - "Response quality difference": a slider from 0% to 100% in steps of 5 ("The difference in response quality between the two models, as a percentage, that the router tolerates to use the cheaper model.").
- Footer: "Cancel", "Configure prompt router" (primary). Success opens the router with "Prompt router <name> configured.".

### Prompt router details (built without a capture)

- Title: the router name (the document title and the breadcrumbs show the id from the URL until the name has loaded). Actions: "Delete" (configured routers only; typed confirmation "delete").
- Container "Prompt router details": "Name", "Prompt router ARN" (copy), "Description", "Status", "Type" ("Configured" or "Default"), "Created at", "Last updated".
- Container "Routing configuration": "Models" (model name and inference profile, one per line), "Fallback model", "Response quality difference" ("25%").

## Batch inference

### Page header

- h1 "Batch inference" with "Info"; description "Run model inferences asynchronously in batches to efficiently process many requests at once. Batch inference speeds up inferences on large datasets. The job will output a JSON file in the assigned S3 location."
- Expandable container "How it works": "Create a batch inference job" / "To create a batch inference job, prepare your input data to match the required format and select the model." and "Use the results" / "Use the batch inference results stored in the output S3 bucket for your workflow or application."

### Jobs list

- Table header "Batch inference jobs (0)". Actions in order: refresh icon button, "Stop job", "Create job" (primary). Multi selection; "Stop job" needs a selection.
- Filter placeholder "Find jobs"; pagination and the preferences cog.
- Columns: "Job name", "Status", "Model", "Provider", "Invocation type", "Output", "Creation time (UTC+02:00)" (the header carries the browser's UTC offset).
- Empty state: "No batch inference models" (sic) with "Create job".
- Playground: "Stop job" stops every selected job whose status is Submitted, Validating, Scheduled or InProgress, and is disabled when none of the selected jobs can stop; it asks "Stop job <name>?" first and reports "Stopping batch inference job <name>.". There is no Delete: Bedrock has no operation to delete a job. The list refreshes every 3 seconds while a job runs.

### Create batch inference job

- h1 "Create batch inference job" with "Info"; description "Select a model for batch inference and submit your data locations."
- Container "Job details":
  - "Job name", description "Enter a name to identify the batch inference job.", placeholder "Enter a job name".
  - "Model", description "Choose a model to use for the batch inference job.", button "Select model" (the shared modal with on-demand and system inference profiles; the newest models offer a profile only).
  - "Invocation type", description "Select the API type for your batch inference job.": "InvokeModel" (default) "Use the InvokeModel API for batch inference with model-specific request formats." and "Converse" "Use the Converse API for batch inference with a unified message format across all models."
- Container "Input data" with "Info": "Choose a file or folder in the S3 location. For a successful job run, ensure that the files fulfill the required dataset format and file size limits"; "S3 location" with placeholder `s3://bucket/path-to-your-data/`, "View" and "Browse S3".
- Container "Output data" with "Info": "Choose an S3 location in which to store the batch inference output files."; "S3 location" with the same placeholder, "View" and "Browse S3". Then "Your data is encrypted by default with a key that AWS owns and manages for you. To choose a different key, customize your encryption settings." and the checkbox "Customize encryption settings (advanced)" / "To use the default key, clear this option."
- "Service access" (h4): "To access other AWS services and resources your batch inference job needs an IAM role. Choose a role with the right permissions for your batch inference job." Tiles "Create default role" (default) and "Use another role"; for a new role: 'A new role will be created named "<role name>" to give your batch inference job permission to access and write to S3 on your behalf.', "Role name", placeholder "Enter role name", "Maximum 64 characters. Use alphanumeric and +=,.@-_ characters."
- Expandable section "Tags - optional" (collapsed): "A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs."
- Footer: "Cancel", "Create batch inference job" (primary).
- Playground:
  - The service role is the shared field ("Create and use a new service role" / "Use an existing service role", convention), with the suggested name `AmazonBedrockExecutionRoleForBatchInference_<suffix>`. A new role is created in IAM before the job (the emulator checks that the role exists) and deleted again when the job is refused. The refusal shows above the buttons.
  - "Browse S3" picks a bucket; "View" is left out (it opens the S3 console).
  - The input constraint adds (convention): "Enter the S3 URI of a .jsonl file." (see "Emulator behaviour").
  - "Timeout - optional" (convention, not in the capture) sits in the "Job details" container: "The number of hours after which the job times out, from 24 to 168. Leave empty for the default."
  - Success opens the job with "Batch inference job <name> created." (convention).

### Batch inference job details (built without a capture)

- Title: the job name. Actions: "Stop job" while the job is Submitted, Validating, Scheduled or InProgress (a confirmation modal "Stop job <name>?" with "Stop job").
- Container "Job details": "Job name", "Job ARN" (copy), "Status", "Model", "Invocation type", "Service role", "Submission time", "Last modified time", "End time", "Timeout" ("24 hours"), "Job expiration time", "Message" (the emulator's failure text) and, once the job has read its input, "Records" ("3 of 3 processed, 3 succeeded, 0 failed").
- Containers "Input data" and "Output data": "S3 location".
- The page refreshes every 3 seconds while the job is in a non-final status.

## Provisioned Throughput

### List

- H1 "Provisioned Throughput" + Info, "Provisioned Throughput allows you to have dedicated capacity to deploy your models."
- Container "Overview" with four large numbers: "Active", "Failed", "Updating", "Inactive". The capture has no rows. Convention: they count In service, Failed, Updating, and every other status (Creating).
- Table "Provisioned Throughput (n)", description "Provisioned Throughput": refresh, "Actions" (menu), "Purchase Provisioned Throughput" (primary); search "Find Provisioned Throughput"; one row can be selected. Columns "Name" (link), "Status" ("Creating", "In service", "Updating", "Failed"), "Model" (link to the model), "Model units", "Commitment term" ("1 month", "6 months", "No commitment"), "Creation time", "End time". Empty: "No Provisioned Throughput" / "There are currently no resources." with the purchase button.
- "Actions" holds only "Delete": the emulator can't change a Provisioned Throughput.
- The pages refresh every 3 seconds while one is Creating or Updating.

### Purchase Provisioned Throughput (built without a capture)

The section names, the first field names and the button texts are those of the AWS user guide; the other texts are Playground's.

- An info alert: "The emulator stores a Provisioned Throughput but gives it no capacity: a model call with its ARN is refused. Nothing is billed." The details page has it too.
- "Provisioned Throughput details": "Provisioned Throughput name" (letters, digits, `_` and `-`, one separator at a time, up to 63), "Select model" (only models whose inference types name Provisioned; the shared modal without its third column; the model ID shows under the choice), "Tags" (collapsed).
- "Commitment term & model units": "Select commitment term" ("1 month", "6 months"; nothing is chosen at first), "Model units" (a whole number of 1 or more, default 1).
- "Purchase Provisioned Throughput" opens the dialog "Confirm purchase of Provisioned Throughput" with the name, the model, the term and the units, a warning (AWS bills each hour, does not allow a delete before the term ends, and starts the term again until you delete it; the emulator bills nothing) and the checkbox "I acknowledge the commitment term of 1 month and its price.". "Confirm purchase" works once the box is checked.
- Success opens the list with "Provisioned Throughput <name> purchased.". A refused purchase closes the dialog and shows its reason above the buttons of the form.

### Details (built without a capture)

- H1 the name; action "Delete". Container "Provisioned Throughput overview" (the user guide's name): "Name", "Status", "ARN" (copy), "Model" (link), "Model ID", "Model units", "Commitment term", "Creation time", "End time". "Tags" with "Manage tags". A failed one shows the reason in an error alert.
- "Delete" opens "Delete <name>?" with "Deletion is permanent." and "Confirm" (the user guide names both), and says that AWS refuses to delete one with a commitment before its term ends, while the emulator allows it.

## Left out

| Item                                                     | Why                                                                                                                                           |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Default routers' card selection and "Open in playground" | Converse refuses every router ARN (404), default or configured, so the playground could not run a router.                                     |
| Tags on prompt routers                                   | The emulator refuses tags on routers (400).                                                                                                   |
| Tags on system-defined profiles                          | ListTagsForResource answers 404 for a system profile.                                                                                         |
| Tags on batch jobs after create                          | ListTagsForResource answers 404 for a job, so tags could never be shown; the create form's "Tags - optional" is left out for the same reason. |
| "Customize encryption settings (advanced)"               | Needs a KMS key; the emulator does not encrypt the output, so the setting would have no effect.                                               |
| "View" next to the S3 locations                          | Opens the S3 console in a new tab; Playground's S3 pages are a separate service.                                                              |
| The model link in the profile tables                     | The model details page belongs to the catalog area; the model name is plain text.                                                             |
| Delete for batch jobs                                    | Bedrock has no delete for invocation jobs; jobs stay listed until the emulator restarts.                                                      |
| VPC settings for batch jobs                              | Not in the console's form.                                                                                                                    |
| Provisioned Throughput without a commitment              | The emulator has no model units for it and refuses each purchase with a quota error.                                                          |
| "Provisioning mode" (By Tokens, By Model Units)          | The API of the emulator knows model units only.                                                                                               |
| Edit a Provisioned Throughput                            | `UpdateProvisionedModelThroughput` is a stub (501).                                                                                           |

## Emulator behaviour

Release 1.0.533, probed 2026-11-20 (the general write probe is in `bedrock.md`):

- **Stop of a batch job:** newer releases take the ARN of the job only and answer its ID with a 400, so the API reads the job first.
- **System profiles:** 15, each with two or three models (us-east-1, us-west-2 and for some us-east-2), `createdAt` and `updatedAt` set.
- **Catalog gaps:** 8 of the 15 system profiles route to models that `ListFoundationModels` does not list (Claude 3 Haiku, Claude 3 Sonnet, both Claude 3.5 Sonnet versions, Llama 3.2 1B, 3B, 11B and 90B), yet Converse and batch jobs accept those model ids. Playground names them after the profile, and the shared "Select model" modal cannot offer these 8 profiles (it lists profiles under catalog models), so an application profile can only copy the 7 others or a catalog model.
- **Application profiles:** an application profile created from a system profile lists only the us-east-1 model, not the profile's Regions. The id is a 12-character string (`000009eecwqu`), the ARN `arn:aws:bedrock:us-east-1:000000000000:application-inference-profile/<id>`.
- **Profile descriptions** follow `([0-9a-zA-Z:.][ _-]?)+`: commas, other punctuation and line breaks are refused (400). Names allow spaces (`([0-9a-zA-Z][ _-]?)+`, up to 64); the console's form allows letters, numbers, `_` and `-`, up to 50.
- **Routers:** names up to 64, descriptions up to 200; three models or foundation model ARNs are accepted too. Custom routers come back with `type` `custom` and status `AVAILABLE`. A missing router answers 404 on Delete.
- **Batch input:** the input S3 URI must name a `.jsonl` object. A prefix (with or without a trailing slash) fails the job ("The input data at <uri> could not be read. ...") and a bucket URI fails it with "... does not name a .jsonl object ..."; the job is still created (200) and reaches `Failed` within a second. A job that read its input reports `totalRecordCount`, `processedRecordCount`, `successRecordCount` and `errorRecordCount`.
- **Batch model:** a foundation model id or ARN works; a system profile id is refused (400) and a profile ARN answers 404 "Inference profile not found".
- **Batch timeout:** optional; from 24 to 168 hours. A job created without one reports no `timeoutDurationInHours` and no `jobExpirationTime`.
- **Batch tags** are accepted on create but cannot be read back (ListTagsForResource 404).
- **Job names** follow `[a-zA-Z0-9]{1,63}(-*[a-zA-Z0-9\+\-\.]){0,63}`, up to 63 characters: no underscores or spaces, no leading hyphen; duplicates are allowed.
- **Provisioned Throughput:** 11 models list `PROVISIONED`, and no other inference type (Titan Embed Image and Text, Command, Command Light, Embed English and Multilingual in two sizes each, Llama 3.1 8B and 70B, Llama 3.3 70B). Every other model is refused (400 "The provided model is not supported for provisioned throughput."), a custom model answers 404. An account has 64 model units with a commitment and none without. A name that is in use is refused (400). The status is `Creating` for about a second, then `InService`; the end time is 30 days or 6 months later. Get takes the name or the ARN, not the bare ID. Tags work. Delete works during the term, which AWS refuses. Converse with the ARN answers 404.
