# Amazon Bedrock: Guardrails and Automated Reasoning

The safeguards area of the Bedrock console (see `bedrock.md` for the shared chrome, side navigation, scope and the service-wide emulator behaviour). Labels are verbatim from the real console unless marked "(convention)".

## Captures

- `admin/bedrock/03-guardrails.html` (2026-11-20): the Guardrails list, empty (it replaces the first capture `bedrock/33-guardrails.html`).
- `bedrock/34-create-guardrail.html` (2026-11-20): step 1 of the "Create guardrail" wizard; the later steps were not opened.
- `bedrock/27-automated-reasoning-policies.html` (2026-11-20): the Automated Reasoning policies list, empty.
- `bedrock/28-create-automated-reasoning-policy.html` (2026-11-20): the "Create policy" form with "New policy from a text document" and "Document" selected.
- Saved console pages (2026-12-28): all tabs of a policy, both menus, the dialogs to add a rule, a variable and a custom type, "Update rule" and "Update variable", the menus of a row and of a test, "Add test", "Generate test from policy rules", one test with its findings, "Applying annotations...", "Review policy changes" and "Delete the entire policy".

## Routes

| Route                                         | Page                                  | Capture    |
| --------------------------------------------- | ------------------------------------- | ---------- |
| `/bedrock/guardrails`                         | Guardrails                            | 03         |
| `/bedrock/guardrails/create`                  | Create guardrail (wizard)             | 34         |
| `/bedrock/guardrails/:guardrailId`            | Guardrail details, versions and test  | none       |
| `/bedrock/guardrails/:guardrailId/edit`       | Edit guardrail (the wizard, on DRAFT) | none       |
| `/bedrock/automated-reasoning`                | Automated Reasoning                   | 27         |
| `/bedrock/automated-reasoning/create`         | Create policy                         | 28         |
| `/bedrock/automated-reasoning/:policyId`      | Policy (five tabs)                    | 2026-12-28 |
| `/bedrock/automated-reasoning/:policyId/edit` | Edit policy                           | none       |

The console's hash routes are `#/guardrails`, `#/guardrails/create`, `#/automated-reasoning/policies` and `#/automated-reasoning/policies/create`; Playground keeps the side navigation's `/bedrock/automated-reasoning` for the policies list.

API (`/api/bedrock`):

- Guardrails: `GET`/`POST /guardrails`, `GET` (`?version=`)/`PATCH`/`DELETE /guardrails/:id`, `GET`/`POST /guardrails/:id/versions`, `DELETE /guardrails/:id/versions/:version`, `GET`/`PUT /guardrails/:id/tags`, `POST /guardrails/:id/apply` (ApplyGuardrail through the runtime client).
- Automated Reasoning: `GET`/`POST /automated-reasoning-policies`, `GET`/`PATCH`/`DELETE` (`?force=true`) `/automated-reasoning-policies/:id`, `GET`/`PUT .../:id/definition` (the DRAFT definition), `GET`/`POST .../:id/build-workflows`, `GET`/`DELETE` (`?updatedAt=`) `.../:id/build-workflows/:workflowId`, `GET .../:workflowId/results`, `GET .../:workflowId/source-documents/:assetId`, `GET`/`POST .../:workflowId/annotations`, `DELETE .../:workflowId/annotations/:position` (`?hash=`), `GET`/`POST .../:id/tests`, `GET`/`PUT`/`DELETE` (`?updatedAt=`) `.../:id/tests/:testId`, `POST .../:id/test-runs`, `POST .../:id/build-workflows/:workflowId/cancel`, `GET`/`POST .../:id/versions`, `GET`/`PUT .../:id/tags`. `:id` is the 12-character policy id; the API looks up its ARN (every Automated Reasoning operation needs the ARN).

## Guardrails list

- **Document title:** `Guardrails | Amazon Bedrock | <region>`; Playground: `Guardrails | Amazon Bedrock | us-east-1`.
- **Breadcrumbs:** "Amazon Bedrock" > "Guardrails".
- **Header:** h1 "Guardrails", description "Amazon Bedrock Guardrails are used to implement application-specific safeguards based on your use cases and responsible AI policies."
- **Overview** (an expandable container, expanded), three columns, each with an illustration (left out) and a bold title:
  1. "Create a guardrail": "Create a guardrail by configuring as many filters as you need."
  2. "Test a guardrail": "Test the guardrail with different inputs to assess the guardrail’s performance. Refine the guardrail until it matches your needs."
  3. "Deploy a guardrail": "Create a version of the guardrail to produce a snapshot that you can deploy during model inference or by attaching it to an agent."
- **Table:** h2 "Guardrails" with the counter "(0)".
  - Actions in order: "Edit", "Delete", "Create guardrail" (primary).
  - Filter: placeholder and aria label "Find guardrail"; pagination on the right.
  - Columns: Name, Status, Description, "Creation time (UTC+02:00)", "Last edited (UTC+02:00)" (the offset is the browser's).
  - Table aria label "Guardrails Table".
  - Empty state: "No guardrails" / "No guardrails to display", button "Create guardrail".
- Below the table, left out (see "Left out"): "Account-level enforcement configurations", "Organization-level enforcement configurations" and "System-defined guardrail profiles (1)", and the page's info banner "Standard tier is now available for contextual grounding check".

## Create guardrail (wizard)

- **Document title:** `Create Guardrails | Amazon Bedrock | <region>`; Playground: `Create Guardrails | Amazon Bedrock | us-east-1`.
- **Breadcrumbs:** "Amazon Bedrock" > "Guardrails" > "Create guardrail". The side navigation is closed.
- **Steps** (the wizard's navigation, "Step <n>", optional steps marked "- optional"):
  1. "Provide guardrail details"
  2. "Configure content filters" (optional)
  3. "Add denied topics" (optional)
  4. "Add word filters" (optional)
  5. "Add sensitive information filters" (optional)
  6. "Add contextual grounding check" (optional)
  7. "Add Automated Reasoning check" (optional)
  8. "Review and create"
- **Step 1, "Guardrail details"** (container):
  - "Name", placeholder "Enter name"; constraint "Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen). The name can have up to 50 characters."
  - "Description - optional", placeholder "Enter description"; constraint "The description can have up to 200 characters."
  - "Messaging for blocked prompts", description "Enter a message to display if your guardrail blocks the user prompt.", placeholder "Example - Sorry, please ask questions related to credit card inquiries.", default "Sorry, the model cannot answer this question."; constraint "The message can have up to 500 characters."
  - Checkbox "Apply the same blocked message for responses", checked.
  - The container's footer holds two collapsed expandable sections: "Cross-Region inference - optional" (with "Info") and "KMS key selection - optional".
- **"Tags - optional"**: its own collapsed expandable container below ("You can add up to 50 more tags.").
- **Footer:** "Cancel", "Next" (no "Skip to" button, although the later steps are optional).

## Automated Reasoning (policies list)

- **Document title:** `Amazon Bedrock | <region>`; Playground: `Automated Reasoning | Amazon Bedrock | us-east-1`.
- **Breadcrumbs:** "Amazon Bedrock" > "Automated Reasoning".
- **Header:** h1 "Automated Reasoning", description "Create and manage policies that encapsulate the rules of a knowledge domain into a structured format. These policies can be used with Automated Reasoning checks in Amazon Bedrock Guardrails to ensure foundational models content is factually accurate."
- **Overview** (an expandable container, expanded), three columns with an illustration (left out), an h4 and a paragraph:
  1. "Generate a policy from a source document": "The first step is to import a document and let Automated Reasoning checks do the heavy-lifting to generate a policy. Automated Reasoning checks will identify key concepts in the document and extract the rules it defines."
  2. "Test policy and refine your policy": "Use the console UI to explore and update the key concepts of Automated Reasoning checks identified in the document and the rules it generated. You can use the playground to validate content just like a user of your application would."
  3. "Use in your application": "Associate your policies with a Bedrock Guardrail to receive Automated Reasoning check's validation output from your guardrails API calls."
- **Table:** h2 "Policies" with the counter "(0)".
  - Actions in order: "View", "Edit", "Delete", "Create policy" (a primary split button; its menu has "Create sample policy").
  - Filter: placeholder and aria label "Find policies"; pagination ("Previous page", "Page 1 of all pages", "Next page").
  - Columns: Name, Description, Last updated.
  - Empty state: "No policies" / "There are currently no policy resources.", a "Create sample policy" button and a "Create from source content" link button.

## Create policy

- **Document title:** `Amazon Bedrock | <region>`; Playground: `Create policy | Amazon Bedrock | us-east-1`.
- **Breadcrumbs:** "Amazon Bedrock" > "Automated Reasoning" > "Create policy". The capture shows the side navigation open; Playground closes it, as on every form page.
- **Header:** h1 "Create policy", description "Create a new policy by providing your own PDF or Text document. Bedrock service will process the document and extract the logic into variables and rules."
- **Policy details** (container):
  - "Name", placeholder "My policy"; constraint "Valid characters are a-z, A-Z, 0-9, _ (underscore), - (hyphen) and space. The name can have up to 256 characters."
  - "Description - optional", placeholder "For HR professionals about US Tax code."; constraint "The description can have up to 1024 characters."
- **Source** (container), description "Add source content from which Automated Reasoning will generate your policy."
  - "Source type" (tiles): "New policy from a text document" ("Create a new policy based on extracted rules from a document in natural language. Document can be PDF or Text", selected) and "Import from existing policy" ("Upload a JSON file that contains existing policy definitions").
  - "Source type" (radio): "Document" ("Upload a PDF or TXT document", selected) and "Text" ("Enter source content directly").
  - "Source content": file upload button "Choose PDF or TXT file".
  - "Describe the source content", description "Explain your use-case, the format of the content, and provide an example validation." with "Show an example", which opens a popover: "I'm building a chatbot that answers employee questions about the HR guidelines in this document. The document is an FAQ where the questions specify the topic and the answer the rules. You can ignore the section about legal disclaimers. Below is an example Q&A:", "- Question: Can I take my kids to work?", "- Answer: There are specific days when bringing your children to work is allowed."; placeholder "The document is in the form of a customer-facing FAQ. The questions define the topic and the answer lists what is and isn't allowed. Ignore the appendix and references sections."; constraint "Description can have up to 4000 characters."
  - With "Import from existing policy" (a saved console page, 2026-12-24): "Existing policy definitions" with the button "Choose JSON file", then the expanded section "Additional document - optional" with the checkbox "Add a document to extend the policy by extracting rules from the document text and merging them with the selected definitions".
- **Advanced settings** (an expandable container, collapsed at first; saved console pages, 2026-12-24):
  - "Tags": "A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs.", "No tags associated with the resource.", "Add new tag", "You can add up to 50 tags."
  - "KMS key selection": "Your data is encrypted by default with a key that AWS owns and manages for you. To choose a different key, customize your encryption settings." (the console repeats the second sentence), then "Use default KMS Key" ("Bedrock encrypts your transient data with a key that AWS owns and manages for you, by default.", selected) and "Choose a different AWS KMS key" ("Choose a key you have permission to use, or create a new one."), which shows a search field with the placeholder "Choose an AWS KMS key or enter an ARN" and the button "Create an AWS KMS key".
- **Info box** below the containers: "Automated Reasoning checks uses cross-region inference profiles. Requests from the US are processed in our US regions and requests from the EU are processed in our EU regions." with a "Learn more" link.
- **Footer:** "Cancel" (link), "Create policy".

## Policy (details page)

`/bedrock/automated-reasoning/:policyId`, breadcrumbs "Automated Reasoning" > the name.

- **Header:** the name, below it the badge "Active Build" when the policy has a completed build. Next to the badge Playground shows "Last build: <status>" while the newest build runs, and when it failed or was cancelled (convention). On the right two menus:
  - "Actions": "Export" ("Export policy definitions as JSON") saves `<name>.json` in the form that "Import from existing policy" takes. "Edit definition" ("Change the policy definitions as JSON") is Playground's own. "Import" is left out.
  - "Refine policy", with the number of annotations behind it when there are any: "Add source content" (the "Start build" dialog) and "Add annotation" (for the latest completed build, disabled without one). Both are Playground's own; the two items of AWS are left out.
- **Tabs:** "Policy", "Tests", "Annotations", "Saved Versions", "Details". The open one is in the address (`?tab=tests`); `/bedrock/automated-reasoning/:policyId/tests`, where the tests had a page of their own, leads to the tab.
- **"Policy Overview"** with the button "Save as new version" (CreateAutomatedReasoningPolicyVersion with the definition hash that the page shows; an old hash gets a 409). Three columns:
  - "Last build type": the type of the newest build, "Policy import" for `IMPORT_POLICY`. The labels of the other types are the API values in sentence case (convention).
  - "Last updated".
  - "Unapplied annotations": the annotations of the latest completed build. No build of the emulator applies one, so all of them count.
  - "Save as new version" acts at once and says "Version created successfully."
- **Segmented control** "Source content" (file icon) and "Definitions" (list icon). Playground opens "Definitions", because the emulator extracts nothing from a document.
- **"Definitions":** three containers. Each has a round "+" button, a search field, pages of 10 and preferences:
  - "Rules (<n>)", "Find rules": "ID" (a link that opens the rule), "Rule" (monospace; the rule in plain words, or its expression without them; the table is sorted by it), "Issues", "Annotations", "Actions".
  - "Variables (<n>)", "Find variables": "Name" (a link, sorted), "Type" ("Boolean", "Integer", "Number" or the name of a custom type), "Description", "Issues", "Annotations", "Actions".
  - "Custom variable types (<n>)", "Find custom variable types": "Name", "Description", "Values" (monospace, separated by commas), "Issues", "Annotations", "Actions".
  - "Issues" comes from the quality report of the latest completed build: "Unused variable" with the text "This variable is not referenced by any of the policy rules." on a click, and in Playground's words "Conflicting rule", "Unused type" and "Unused: <values>". "Annotations" is the number of annotations about the row. Both show "-" when there are none. The three dots in "Actions" open "Update" and "Delete".
  - **Dialogs.** AWS makes an annotation of every change ("Save annotation"); Playground changes the definition itself, so the buttons are "Add rule", "Add variable", "Add custom variable type" and "Save changes".
    - "Add rule", "Update rule": "Expression" (SMT-LIB, up to 2,048 characters) and "Describe rule - optional" ("Describe rule logic in natural language", placeholder "Rule description", "The description can have up to 1024 characters."). AWS asks for one of the two ("Describe in natural language" or "Provide SMT-LIB"); the emulator translates no text, so the expression is needed.
    - "Add variable", "Update variable": "Name" ("my_variable_name", "The name can have up to 64 characters."), "Type" ("Boolean" at first) and "Description" ("Variable description", "The description can have up to 1024 characters."). AWS updates the description only.
    - "Add custom variable type", "Update custom variable type": "Name" ("MyTypeName"), "Description - optional" ("Custom variable type description"), "Values" ("Enter a value and a description") with "Value" ("Enter value"), "Description - optional" ("Enter description") and "Add new".
- **"Source content":** the documents of the newest completed build that started with one, with "Download". In AWS it is a table of statements ("#", "Extracted statement", "Document", "Rules", "Variables", with "Find Content" and filters for rules and variables); see "Left out".
- **"Tests" tab:** the heading "Tests", an info box of Playground about the emulator, then:
  - "Summary" (can be closed): "Total pass rate" (of the tests that have a result, "-" without one), "Total tests", "Annotations", and a chart each for "Satisfiable", "Valid" and "Invalid" with the tests that passed and failed.
  - "Tests (<n>)", the newest first, several can be selected: "ID", "Test" (the input, below it the output), "Result" ("Passed", "Failed"; a failed one shows the actual result on a click), "Expected", "Last updated", "Created". "Find tests" and the filters "Result" and "Expected" ("All" at first). "Actions": "Validate" (the selected ones), "Edit" and "Delete" (one), "Validate all". Then "Generate" and "Add".
  - "Add test": "Input - optional" ("A question or an additional context"), "Output" ("An answer or a content that you want to test"), "Expected result" ("Valid" at first), and in "Additional settings" the "Confidence threshold" ("0.0" at first, with the text of the console). Buttons "Cancel", "Save".
  - "Generate test from policy rules": "Generating policy scenarios...", then "Show SMT-LIB", "Regenerate scenario", "Based on the rules in this policy, Automated Reasoning checks thinks this is a possible scenario" with the scenario, and "Is this possible?". Buttons "Close", "Save and close", "Save and add another". In place of the two thumbs Playground says what to do in both cases; "Related rules" and "Expected result" are its own.
- **"Annotations" tab:** "Unapplied annotations (<n>)" with "Find annotations" and "Actions" > "Remove" (for the selected one), below it a card for each annotation: its kind ("Delete rule"), "ID" and "Rule". "Add annotation" is Playground's own. Without any: "No annotations", "Policy doesn't have any unapplied annotations."
- **"Saved Versions" tab:** "Saved versions (<n>)" with "Find versions": "Version ID" (the numbers, then "DRAFT") and "Created (UTC<offset>)". "ARN" (copy) is Playground's own.
- **"Details" tab:** "Policy details" with "Delete policy" and "Edit details": "Policy ID", "KMS Key" ("-" without one) and "Policy ARN" on the left, "Description", "Last updated" and "Created" on the right. Playground adds "Definition hash" (its first 16 characters, copy) below them. "Tags (<n>)" with "Manage tags", without any "No tags", "No tags associated with the resource." The table of builds below is Playground's own.
- **"Delete the entire policy":** "Permanently delete <name>? You can't undo this action.", the warning "Deleting the policy will also delete the associated resources:" ("All test cases will be deleted.", "All saved versions will be deleted."), the note "You'll need to edit any associated Guardrails that are pointing to the policy." and "To confirm this action, type "delete"." It deletes with `force`, which makes Bedrock skip its own check, so the API first reads the working draft and the versions of every guardrail. A policy in use stays, and the flash bar names what uses it: "Nothing was deleted, because guardrails use the policy: <name> (working draft, version 1). Take the policy out of each working draft, and delete each version that uses it."

## Built without a capture

- **Guardrails list:**
  - Single selection (convention). "Edit" opens the edit wizard on the working draft; "Delete" opens "Delete guardrail?" ("To confirm deletion, type "delete" in the field.", button "Delete"; the text says every version is deleted too).
  - Status labels are the API values in sentence case: "Ready", "Creating", "Updating", "Versioning", "Deleting", "Failed".
  - The list shows each guardrail's working draft (ListGuardrails without an identifier lists DRAFT only).
- **Create guardrail wizard, step 1:** when "Apply the same blocked message for responses" is cleared, "Messaging for blocked responses" appears ("Enter a message to display if your guardrail blocks the model response.", same default and constraint). "Tags - optional" holds the shared tag editor. The optional steps are reached with "Next" only, as in the capture.
- **"Cross-Region inference - optional"** (texts from the user guide): checkbox "Enable Cross-Region inference for your guardrail" ("Routes the requests of a policy evaluation to an AWS Region within your geography. The emulator has one Region, so it routes nothing."), then "Guardrail profile" ("Defines the destination AWS Regions where guardrail inference requests can be routed."). Bedrock has no operation that lists guardrail profiles, so the select holds the one that the user guide names for us-east-1: `us.guardrail.v1:0`, "US Guardrail v1:0" (named like the EU profile of the capture), with us-east-1, us-east-2 and us-west-2. A stored profile that is not in the list stays chosen.
- **"KMS key selection - optional"**: "Customize encryption settings (advanced)" and "Choose an AWS KMS key", as in Create prompt.
- **Safeguard tiers:** steps 2, 3 and 6 end with a container "Content filters tier", "Denied topics tier" or "Contextual grounding tier" (names from the user guide) with the tiles "Classic" ("Provides established guardrails functionality supporting English, French, and Spanish languages.") and "Standard" ("Provides more robust performance compared to Classic tier and has more comprehensive language and code-related prompt support. Requires Cross-Region inference."). The field says that the emulator evaluates both tiers in the same way.
  - The Standard tier needs a guardrail profile. The user guide says "Standard tier requires that your guardrail use cross-Region inference." and, about `crossRegionConfig`, "This is required when using the STANDARD tier." Leaving the step without one shows "The Standard tier requires Cross-Region inference. Enable it in step 1, or choose Classic."
  - A policy without entries stores no tier; the review step and the details page show a tier only for a policy that has entries.
  - A save sends a policy together with its tier and the guardrail profile, and is refused when one of them changed elsewhere.
- **Step 2, "Configure content filters"** (from the CreateGuardrail input):
  - "Harmful categories" container, checkbox "Configure harmful categories filters" ("Enable to detect and block harmful user inputs and model responses."), then for each category ("Hate", "Insults", "Sexual", "Violence", "Misconduct") a "Prompts" and a "Responses" select with "None", "Low", "Medium", "High" (default "High" when enabled).
  - "Prompt attacks" container, checkbox "Configure prompt attacks filter" ("Enable to detect and block user inputs attempting to override system instructions."), with one "Prompts" strength (responses are always "None", as AWS requires).
  - Image modalities are left out; a new filter works on text.
- **Step 3, "Add denied topics":** "Denied topics (<n>)" table (Name, Definition, Sample phrases) with "Delete", "Edit" and "Add denied topic". The topic modal: "Name" ("Valid characters are a-z, A-Z, 0-9, space, _ (underscore), - (hyphen), !, ? and . (period). The name can have up to 100 characters."), "Definition" ("The definition can have up to 200 characters."; in the Standard tier "The definition can have up to 1,000 characters in the Standard tier. The emulator takes up to 200.", after the table "Key differences between safeguard tiers" of the user guide; a longer one is refused in the modal, with the name of the topic), "Sample phrases - optional" (one per line, "Add up to 5 phrases of up to 100 characters each."). Up to 30 topics.
- **Step 4, "Add word filters":** "Profanity filter" container with checkbox "Filter profanity" ("Enable this feature to block profane words in user inputs and model responses. The list of words is based on the global definition of profanity and is subject to change."); "Custom words and phrases" container with an attribute editor ("Word or phrase", "Add word or phrase", "Remove"; up to 100 characters each).
- **Step 5, "Add sensitive information filters":** "PII types" (attribute editor: "PII type", "Guardrail behavior" with "Block" and "Mask"; "Add new PII") and "Regex patterns" (attribute editor: "Name", "Regex pattern", "Guardrail behavior", "Description - optional"; "Add regex pattern"). "Mask" is the API's ANONYMIZE.
- **Step 6, "Add contextual grounding check":** "Grounding" container with checkbox "Enable grounding check" and "Grounding score threshold" (0 to 0.99, default 0.7); "Relevance" container with checkbox "Enable relevance check" and "Relevance score threshold" (0 to 0.99, default 0.7). A guardrail with this check needs a grounding source and a query on every test.
- **Step 7, "Add Automated Reasoning check":** checkbox "Enable Automated Reasoning policy", then "Policies" (attribute editor, up to 2 rows: "Policy" and "Policy version", the policy's numbered versions; "Add policy") and "Confidence threshold - optional" (0 to 1). A policy without versions shows "This policy has no versions. Create a version on the policy's page."
- **Step 8, "Review and create":** one container per step with its values and an "Edit" button that returns to the step; button "Create guardrail".
- **Edit guardrail:** the same wizard with the working draft's values, the last step "Review and save", a "Skip to Review and save" button and the button "Save changes"; the browser sends only what changed (nothing when nothing did). UpdateGuardrail replaces every policy, so the API reads the draft first and sends the rest back as it is stored, with the settings the wizard does not show: tiers, the KMS key, the guardrail profile, modalities, and the actions and on/off flags of each entry. An entry that is off or that acts in another way for prompts or for responses than it says (another tool can store that) has a note under its name on the details page, in its step and in the review, such as "Prompts: off", "Responses: detect only" or "Prompts and responses: off" (Playground text). A step that the user did not change is not checked, and a stored definition longer than the form takes stays. When a list that the user edited was changed elsewhere meanwhile, the save is refused and the review step names what is stored now; saving again replaces it. Any other failure shows above the buttons of the review step. The name stays editable. Tags are managed on the details page instead of step 1. A details page section's "Edit" opens the wizard on its step (`?step=<n>`).
- **Guardrail details** (`/bedrock/guardrails/:guardrailId`):
  - Header: the name; actions "Delete", "Edit" (primary).
  - "Guardrail overview": Name, Status, ID, ARN (copy), Description, Messaging for blocked prompts, Messaging for blocked responses, Creation time, Last updated, and the status reasons when there are any.
  - "Test" container: "Guardrail version" ("Working draft" or "Version <n>"), "Source" ("Prompt" = INPUT, "Model response" = OUTPUT), "Grounding source" and "Query" when the guardrail has a contextual grounding check, "Text to test", button "Run". The result shows "Guardrail action" ("Intervened" or "No action"), the action reason, "Output" (the masked text or the blocked message; "-" without intervention) and "Assessments (<n>)" (Policy, Type, Name, Match, Action, Details).
  - One container per policy of the working draft ("Content filters", "Denied topics", "Word filters", "Sensitive information filters", "Contextual grounding check", "Automated Reasoning check"), each "Not configured" when empty.
  - "Versions (<n>)": Version, Status, Description, Creation time; actions "Delete" and "Create version". "Create version" opens a modal with "Description - optional"; "Delete" asks "Delete version <n>?".
  - "Tags" with "Manage tags".
- **Automated Reasoning list:** single selection. "View" opens the policy, "Edit" the edit form, "Delete" opens "Delete the entire policy". "Create from source content" opens the create form. "Create sample policy" creates a policy with text and rules of Playground's own (the console's sample was not captured): "Sample remote work policy", with the first free number behind it when the name is taken, one type, five variables and three rules, and a build of the text "remote-work-policy.txt". It opens the policy; a refused one is reported as "Failed to create the sample policy".
- **Create policy:**
  - "Text" shows "Source content" as a text area (up to 100,000 characters; convention). The document goes to StartAutomatedReasoningPolicyBuildWorkflow `INGEST_CONTENT` as `source-content.txt` (convention).
  - "Document" reads the chosen .pdf or .txt file in the browser (1 to 5,000,000 bytes, the limit of Bedrock) and sends it as the build's document with its file name.
  - "Import from existing policy": the file's `policyDefinition` (or the whole file, when it is a definition) is sent to CreateAutomatedReasoningPolicy, then an `IMPORT_POLICY` build starts, so that the policy has build results. With an additional document (the same fields as for a new policy, by convention) an `INGEST_CONTENT` build starts instead.
  - Every build gets the working draft along with the document, because AWS replaces the rules of a policy by those of a document that comes alone.
  - The form creates the policy, then starts the build; when the build fails to start, the policy still opens and the error is shown. A refused policy shows above the buttons.
  - An info box in "Source" says "The emulator reads no document and extracts no rules from one. A policy has only the rules of an imported definition."
  - A definition with a key that Bedrock does not know is refused with its place and name, such as `definition.rules.0: Unrecognized key: "alternateExpresion"`, because the SDK would drop it without a word.
  - Leaving "Advanced settings" with a wrong tag or without the chosen key opens the section again.
- **Policy, what the menus and dialogs do:**
  - A warning when the stored definition is not the one of the last completed build (built without a capture): "The definition is newer than the last completed build", "The results and the tests of that build use the older definition." Without a completed build it reads "The definition has no completed build". "Build definition" starts an `IMPORT_POLICY` build of the stored definition. The page compares the types, variables and rules, not dates, because a new name changes the date too. No warning shows while a build makes a new definition, also when a newer build makes scenarios at the same time, and the button waits for a build that only makes scenarios.
  - The dialogs of one rule, variable or type save the whole definition with the one that the dialog was opened with, because Bedrock saves it only as a whole. A definition that was changed elsewhere gets a 409: the dialog keeps what was typed and names the stored values that a second save replaces, and that save keeps the other changes. No build starts on its own, as a policy can have only two; the warning above offers it.
  - A new rule gets a random ID of the form that Bedrock takes.
  - Bedrock wants a description of a variable. The name of a variable that rules use can't be changed.
  - A new name of a custom type goes to the variables of the type too.
  - "Delete" asks for "delete". It is disabled for a variable that rules use and for a type that variables use, and says which ones: Bedrock refuses such a definition.
  - "Edit definition" opens the whole definition as JSON. A save needs the definition that the dialog was opened with: a changed one gets a 409, the typed text stays and the stored definition is shown. It then starts an `IMPORT_POLICY` build, because results and tests belong to a build; when that is refused, the definition is saved all the same and the error is shown. When another build runs, the message says "Another build is running. Choose "Build definition" when it has ended." An unknown key is refused as on "Create policy".
- **Builds of a policy** (on the "Details" tab):
  - "Build workflows (<n>)", "A build checks the definition and makes its quality report. Tests run on a completed build. A policy can have two builds, whatever their status, so delete one to start a third.": Build workflow ID (a link to the build), Type ("Ingest content", "Policy import", "Refine policy", ...), Document, Status ("Scheduled", "Preprocessing", "Building", "Testing", "Completed", "Failed", "Cancel requested", "Cancelled"), Created, Last updated; actions "Cancel" (a running build), "Delete build" (one that has ended, with the dialog of the build's page) and "Start build" (a modal with the create form's "Source type" radio, "Source content" and "Describe the source content", and the note "The emulator reads no document and extracts no rules from one. The build leaves the definition as it is."). The table refreshes every 2 seconds while a build runs. A build over the limit is refused where it was started, with "The policy has as many builds as Bedrock allows. Completed, failed and cancelled ones count too. Delete a build of the policy, then try again." Nothing deletes a build on its own.
- **Build results** (`/bedrock/automated-reasoning/:policyId/builds/:buildWorkflowId`; the section names are the AWS docs' words for the assets):
  - Header "Build <id>" with "Delete" (disabled while the build runs). The delete sends the date of the last update that the page shows; Bedrock refuses it (409) when the build changed since.
  - "Build details": Build workflow ID (copy), Type, Status, Document, Description, Created, Last updated. A running build is read again every 2 seconds and shows "The results appear when the build completes."; a failed or cancelled one shows "This build has no results."
  - The API reads the build's `ASSET_MANIFEST` and then only the assets that it names. "Quality report": Types, Variables, Rules, Conflicting rules, Unused types, Unused type values, Unused variables, Disjoint rule sets ("None" for an empty list). "Scenarios (<n>)" (only a build that generated them): Scenario, SMT-LIB, Rules, Expected result. "Definition": the same tables as on the policy. "Source document": the file name with "Download", which reads the document only then.
  - "Unapplied annotations (<n>)": as on the "Annotations" tab. A card shows "ID", "Rule" or "Feedback", "Name", and the rest of the kinds that change a type, a variable or a rule directly as JSON under "Details". "Add annotation" takes up to 10 for a build. The description says "Corrections of the rules in your own words. The emulator stores them, but no build applies them." "Add annotation" has "Annotation type" ("Add rule from natural language" or "Feedback on rules"), "Rules - optional" (for feedback) and the fields of "Add rule" and "Update rule" in AWS: "Describe rule" or "Describe corrections to rule" (up to 1,024 characters), with "Save annotation". The API adds the new one to a fresh read of the set. An annotation has no ID, so a delete sends its place with the hash of the set that the page shows, and an older set gets a 409.
  - An info box says "The emulator returns the definition that the build started with. It finds no conflicting rules, and it writes no build log, generated tests or fidelity report."
- **Tests** (what the "Tests" tab does):
  - An info box says "The emulator can't translate text into logic. The actual result of every test is "No translation", so a test passes only when it expects that."
  - The results are those of the latest completed build, which the header names, because AWS stores them per build; builds that only make scenarios or a fidelity report do not count. Input and output show up to four lines; "Edit" has the whole text. The table is read again every second while a test runs ("In progress").
  - One list of builds, read every 2 seconds while one runs, decides what the page says and does. While a build makes a new definition, "Validate" and "Validate all" are disabled with "A build is running. Run the tests when it has ended." and the header still names the build of the shown results; when it ends, the tests are read again for the new build. Without a completed build the reason is "Tests run on a completed build, and the policy has none." "Validate" reads the builds once more on the click and runs on the newest one. The warning about a definition that is newer than the build stands above the tabs.
  - The input has up to 1,024 characters, the output up to 2,048, the threshold is 0 to 1. "Expected result" has "Valid", "Invalid", "Satisfiable", "Impossible", "Translation ambiguous", "Too complex" and "No translation".
  - "Edit test <id>" has the same fields and reads the test first. Bedrock replaces a test as a whole, so the page sends the opened settings along. Input, output and expected result are one unit: when both sides changed one of them, the save is refused (409) and the next one stores the three as the form shows them.
  - "Delete test" sends the date of the last update that the table shows; a changed test is not deleted (409), and the message says that the table shows it as it is now.
  - "Generate" reads the builds and the definition on the click and opens "Generate test from policy rules". It shows a build that makes scenarios already, also behind a newer build, or the last completed one when its definition is the stored one; otherwise it starts a `GENERATE_POLICY_SCENARIOS` build. While another build runs the button is disabled with "A build is running. Generate scenarios when it has ended." The dialog says so when the definition changed after its scenarios were made. It shows one scenario at a time with the related rules and the expected result; "Show SMT-LIB" shows the formal logic, "Regenerate scenario" the next one. "Save and close" and "Save and add another" save the scenario's text as the output of a test with the scenario's expected result; a saved scenario is not offered again. Both buttons take no click for half a second after another scenario took the place of the saved one.
- **Edit policy:** "Name" and "Description - optional", button "Save changes"; UpdateAutomatedReasoningPolicy needs the definition, so the API sends the DRAFT definition back unchanged. Only a changed field is sent. The API refuses an empty description, so clearing it shows "Enter a description. A policy keeps one once it has one." at the field. A failure shows above the buttons.

## Left out

| Console item                                                  | Why                                                                                                                                                      |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Guardrails "Organization-level enforcement configurations"    | Feature state: the Organizations Bedrock policy is disabled (`bedrock.md` Scope).                                                                        |
| Guardrails "Account-level enforcement configurations"         | Sits with the organization policy section (`bedrock.md` Scope), although Put, List and Delete of enforced guardrail configurations work in the emulator. |
| "System-defined guardrail profiles" on the list page          | Bedrock has no operation that lists guardrail profiles; the wizard offers the one for us-east-1.                                                         |
| Image modalities of the content filters                       | Playground tests text only.                                                                                                                              |
| The list's info banner about the Standard tier                | Console announcement.                                                                                                                                    |
| "Learn more" of the cross-Region note (Create policy)         | Its target was not captured.                                                                                                                             |
| Build log, generated tests and fidelity report of a build     | No build of the emulator makes them.                                                                                                                     |
| The findings of a test (premises, claims, supporting rules)   | The emulator translates no text, so a test never has any.                                                                                                |
| "Source content": the table of extracted statements           | The statements come from the fidelity report, which no build of the emulator makes.                                                                      |
| "Import" of a policy ("Import additional policy definitions") | Its dialog was not captured. "Edit definition" takes a whole definition as JSON.                                                                         |
| "Auto refine policy"                                          | The emulator completes such a build without a change.                                                                                                    |
| The page of one test ("View")                                 | It would show no findings; the table and "Edit" have the rest.                                                                                           |
| "View" and "Delete" of a saved version                        | A page and an operation that Playground does not have.                                                                                                   |
| "Edit" and "Remove all" of annotations, "Revert changes"      | They belong to the way AWS edits a policy through annotations.                                                                                           |
| "Info" of the expected result and of the result charts        | Their texts were not captured.                                                                                                                           |
| "Apply annotations" and "Review policy changes"               | The emulator accepts a `REFINE_POLICY` build but ignores its annotations, so there is no change to review.                                               |
| The two thumbs of "Is this possible?"                         | It annotates the policy for "Apply annotations"; "Feedback on rules" on the build says the same.                                                         |

## Fidelity

The tabs and dialogs of a policy were compared by eye with the saved console pages of 2026-12-28. What differs is named above or in "Left out".

`scripts/fidelity/compare.mjs` against all four captures (2026-11-20): layout, labels, actions and empty states match. Remaining differences are the left-out items above and the illustrations.

## Emulator behaviour

From the write probe (`bedrock.md`) and the probes run while building (2026-11-20):

- **Guardrails:**
  - `CreateGuardrail` answers 202 and the guardrail is `READY` at once. Names are `[0-9a-zA-Z-_]+` up to 50 characters; denied topic names `[0-9a-zA-Z-_ !?.]+`; a duplicate name is `ConflictException` (HTTP 400, mapped to 409). `blockedInputMessaging` and `blockedOutputsMessaging` are required.
  - `tierConfig` works on the content, topic and contextual grounding policies, `crossRegionConfig` takes any profile ID or ARN of the right form, and `kmsKeyId` needs an existing key. The Standard tier without a guardrail profile is refused (400), as in AWS. Different from AWS, a topic definition over 200 characters is refused in both tiers, and `ApplyGuardrail` finds the same in both tiers.
  - Thresholds are not validated (a grounding threshold of 1.5 is accepted); Playground checks 0 to 0.99.
  - `UpdateGuardrail` replaces the whole guardrail: a policy left out of the request is removed, and a missing description is cleared.
  - `ListGuardrails` without an identifier lists only the DRAFT of each guardrail; with `guardrailIdentifier` it lists DRAFT and every version. `CreateGuardrailVersion` numbers versions 1, 2, ... and keeps the description given; without one the version has none. `DeleteGuardrail` with `guardrailVersion` deletes one version; `DRAFT` is refused there (400).
  - `ApplyGuardrail` evaluates every policy for real and answers `action` `NONE` or `GUARDRAIL_INTERVENED`, `actionReason` "Guardrail blocked.", `outputs` (the blocked message, or the text with `{EMAIL}` or `{<regex name>}` for masked values) and per-policy `assessments` (`contentPolicy.filters` with confidence and strength, `topicPolicy.topics`, `wordPolicy.customWords` and `managedWordLists`, `sensitiveInformationPolicy.piiEntities` and `regexes`, `contextualGroundingPolicy.filters` with score and threshold).
  - A guardrail with a contextual grounding check refuses every ApplyGuardrail call, INPUT or OUTPUT, without a `grounding_source` and a `query` block (400 "The provided request does not contain the grounding source." / "... the query."). With them, INPUT and OUTPUT both work; the scores are not real (identical text scores 1, relevance 0.6 or 0.5).
  - A guardrail with an Automated Reasoning check accepts a DRAFT or a version ARN of the policy; ApplyGuardrail then answers `NONE` without an Automated Reasoning assessment.
  - Tags (`ListTagsForResource`, `TagResource`, `UntagResource` on the guardrail ARN) work.
- **Automated Reasoning:**
  - Every operation needs the policy ARN; a bare policy id is a `ValidationException` (400), so the API looks the ARN up in `ListAutomatedReasoningPolicies`.
  - `CreateAutomatedReasoningPolicy` answers 200 with `definitionHash`; names `[0-9a-zA-Z-_ ]+`; a definition's rule ids need 12 characters. Names of types, variables and values start with a letter and have up to 64 letters, digits, underscores and single spaces; a description has 1 to 1,024 characters and an expression up to 2,048. `BOOL`, `INT`, `REAL`, `NUMBER` and `ENUM` are known types, in upper or lower case. The same name twice in one list is refused with "Policy is not valid.", which names nothing. A rule with a name that is not declared is refused with `Rule "<id>" uses a name that is not defined or does not evaluate to a boolean value.`, one with an open bracket with "Policy is not valid.", which names no rule, and a variable of an unknown type with `Variable "x" uses a type that is not defined.`
  - `ExportAutomatedReasoningPolicyVersion` works on the DRAFT ARN as well as a version ARN; a policy created without a definition exports empty `types`, `variables` and `rules`.
  - `StartAutomatedReasoningPolicyBuildWorkflow` `INGEST_CONTENT` accepts a txt or a pdf document (the content is not read) and runs `SCHEDULED` > `PREPROCESSING` > `BUILDING` > `TESTING` > `COMPLETED` in about 12 seconds, but leaves the definition unchanged (an empty policy stays empty). A document can have up to 5,000,000 bytes. A policy holds two builds, and two can run at once. A third is `ServiceQuotaExceededException` (400) until one is deleted: completed, failed and cancelled builds count. `CancelAutomatedReasoningPolicyBuildWorkflow` moves a build to `CANCEL_REQUESTED` > `CANCELLED`. `ListAutomatedReasoningPolicyBuildWorkflows` leaves out the document name; `GetAutomatedReasoningPolicyBuildWorkflow` has it.
  - `GetAutomatedReasoningPolicyBuildWorkflowResultAssets` answers 400 while a build runs ("Workflow execution status SCHEDULED does not allow retrieving asset ..."). A completed build of any type has `ASSET_MANIFEST`, `POLICY_DEFINITION` (the definition that was sent, or the DRAFT when none was; a rule without `alternateExpression` gets its expression there) and `QUALITY_REPORT`, whose counts, unused parts and disjoint rule sets are computed; `conflictingRules` stays empty for contradicting rules. `SOURCE_DOCUMENT` needs the asset ID of the manifest. `POLICY_SCENARIOS` comes only from a `GENERATE_POLICY_SCENARIOS` build of a policy with rules, one `VALID` scenario per rule. `BUILD_LOG`, `GENERATED_TEST_CASES` and `FIDELITY_REPORT` never exist.
  - `DeleteAutomatedReasoningPolicyBuildWorkflow` checks `lastUpdatedAt` (an old one is `ConflictException`, mapped to 409) and also deletes a running build.
  - Test cases: `queryContent` up to 1,024 and `guardContent` up to 2,048 characters (an empty one is accepted), `confidenceThreshold` 0 to 1. `UpdateAutomatedReasoningPolicyTestCase` clears what the request leaves out; it and the delete check `lastUpdatedAt`, and both answer 404 for a test that is gone. `StartAutomatedReasoningPolicyTestWorkflow` needs a completed build of any type; each test then ends after half a second with `NO_TRANSLATION`. `GetAutomatedReasoningPolicyTestResult` is a 404 before the first run and compares with the test as it is now; the API reads the results one by one. `ListAutomatedReasoningPolicyTestResults` works too and reports a test without a run as `NOT_STARTED`.
  - `GetAutomatedReasoningPolicyAnnotations` and `UpdateAutomatedReasoningPolicyAnnotations` work for a build in any state: up to 10 annotations, texts of 1 to 1,024 characters, an unknown rule ID is accepted, and an old set hash is `ConflictException` (mapped to 409). `REFINE_POLICY` and `ITERATIVELY_REFINE_POLICY` builds complete with the definition that was sent.
  - `GetAutomatedReasoningPolicyNextScenario` always answers the first scenario, so the scenarios come from the `POLICY_SCENARIOS` asset.
  - `UpdateAutomatedReasoningPolicy` requires `policyDefinition` (400 without it), even to rename. A description cannot be cleared: an empty one is refused (pattern `[\s\S]+`) and a missing one keeps the current text.
  - `CreateAutomatedReasoningPolicyVersion` needs the current `definitionHash` (an old one is `ConflictException`, mapped to 409); the same hash can make several versions. `ListAutomatedReasoningPolicies` with `policyArn` lists DRAFT and the versions. Without it, the `updatedAt` of a policy that has versions is the date of its newest version, not of the last change of its draft, so "Last updated" can differ between the list and the policy's page.
  - `DeleteAutomatedReasoningPolicy` needs `force` when versions or build workflows exist ("There are build workflow that have not been deleted.", 400; the same for tests), and without `force` it fails with `ResourceInUseException` while the working draft or a version of a guardrail references the policy or one of its versions. With `force` nothing is checked: the policy goes, and the guardrail keeps the ARN of a policy that does not exist. A guardrail can be saved with such an ARN.
