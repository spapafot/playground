# Amazon Bedrock: Prompt Management

The prompt area of the Bedrock console (see `bedrock.md` for the shared chrome, side navigation, scope and the service-wide emulator behaviour).

## Captures

`31-prompt-management.html` (the empty list) and `32-create-prompt.html` (the "Create prompt" dialog), see `bedrock.md`. Saved console pages of 2026-12-28 show the prompt builder without and with a model, its answer, "Configure Tools", and the prompt details with one version. **Built without a capture**: the version details, the dialogs for the overview, the tags and the additional model request fields, a prompt with several messages, and the details of a prompt with tools or system instructions. They follow the console's other pages.

## Routes

| Route                                                    | Page            |
| -------------------------------------------------------- | --------------- |
| `/bedrock/prompt-management`                             | Prompts         |
| `/bedrock/prompt-management/:promptId`                   | Prompt details  |
| `/bedrock/prompt-management/:promptId/builder`           | Prompt builder  |
| `/bedrock/prompt-management/:promptId/versions/:version` | Version details |

API (`/api/bedrock`): `GET`/`POST /prompts`, `GET`/`PATCH`/`DELETE /prompts/:id`, `GET`/`POST /prompts/:id/versions`, `GET`/`DELETE /prompts/:id/versions/:version`, `GET`/`PUT /prompts/:id/tags`. The test window uses the playground's `POST /runtime/converse`.

## Prompt Management

- H1 "Prompt Management" (Info).
- Expandable container "How it works": "Create a prompt" / "Prompts are a specific set of inputs that guide FMs on Amazon Bedrock to generate an appropriate response or output for a given task or instruction. You can optimize the prompt for specific use cases and models.", "Test the prompt" / "Test the prompt by inputting sample values for your variables and running it in the test window.", "Use the prompt" / "When you're satisfied with your prompt and its configurations, create a snapshot of it by publishing a version of it. You can deploy your prompt to production by including it in a flow and setting up your application to invoke the flow."
- **Table** "Prompts (0)": Name, Description, Last updated; "Find prompts"; empty state "No prompts" with "Create prompt". Two prompts can share a name; the details page shows the ID.
- **Actions:** "Delete", "Edit" (both for the selected prompt), "Create prompt" (primary). "Edit" opens the prompt builder (convention). Delete asks to type "**confirm**".

## Create prompt

A dialog:

1. "Name" (placeholder "Enter name"): "Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen). The name can have up to 50 characters."
2. "Description - optional" (placeholder "Enter description"): "The description can have up to 200 characters."
3. Container "KMS key selection": "Your data is encrypted by default with a key that AWS owns and manages for you. To choose a different key, customize your encryption settings." The check box "Customize encryption settings (advanced)" / "To use the default key, clear this option." shows the KMS key field "Choose an AWS KMS key". A prompt takes a key ARN, no alias.
4. "Cancel", "Create" (primary).

"Create" opens the prompt builder of the new prompt. Tags are added on the details page.

## Prompt details

- H1 and last breadcrumb "Prompt details: `<name>`", header action "Delete prompt" (type "confirm"; also deletes every version).
- "Overview" with "Edit", four columns: "Name" and "Description"; "Date created" and "Last updated"; "Prompt ARN" (copy); "Encryption settings" ("AWS managed" or the ARN of the KMS key). "Edit" is a dialog with the name and the description, button "Save". Only what changed is sent.
- "Tags (`<n>`)" with "Manage tags". The console writes "Manage Tags" and repeats the button in the empty table; Playground uses the tags table of its other Bedrock pages.
- "Prompt draft" (Info) with "Create version" and "Edit in prompt builder", two columns:
  - "Prompt": "System instructions", "User message" and so on, with the variables marked.
  - "Configurations": "Generative AI resource" (the model ID, copy), "Temperature", "Top P", "Maximum output tokens", "Stop sequences", "Additional model request fields" ("Not configured"), "Tools" (JSON, only when there are any), "Caching".
- "Prompt versions (`<n>`)" (Info): "A prompt version is a snapshot of a prompt message and its configuration at the moment in time that it was created." Columns "Name" ("Version 1") and "Date created", action "Delete" (type "confirm"). The search box is Playground's own. A version opens "Version details" with its content and its own test window.
- "Create version" makes the version at once, without a dialog. A description that another tool gave to a version shows on its page.

## Prompt builder

- H1 "Prompt builder: `<name>`" (Info) with "Delete" (the dialog of the list, then back to the list), "Test" (opens the test window; disabled while it is open), "Create version" (at once; only without unsaved changes, because Bedrock takes the saved draft) and "Save draft". After a save the page stays open. Failures and changes from elsewhere show below the heading.
- One container with two parts, side by side, or one below the other when it is narrow:
  - "Prompt": "Provide a text prompt. Create variables by enclosing a name with double curly braces, as in {{variable}}. In the Test variables section, you can specify values to replace the variables when testing."
    - "System instructions - Optional" (expandable, open): "Provide context or instructions for the model to consider before generating a response.", `Enter system instructions. e.g. "You are a friendly customer service agent"`.
    - The prompt ("Enter prompt"), without a label while it is the only message. "Add message" adds more: "User message", "Assistant message 2", "User message 3" and so on.
    - "You can add a maximum of 20 variables. When adding variables, valid characters are a-z, A-Z, 0-9 and _ (underscore). The variable name must start with a letter and can have up to 100 characters." The API also takes a hyphen and a digit at the start, so Playground does not refuse them.
  - "Configurations - Optional" (Info):
    - "Generative AI resource" with "Select model" (the shared dialog). A chosen model shows in a card: name, version ("1.0"), "On-demand" or "Inference profile" (opens the ID), a pencil that changes it and a cross that removes it with everything that was set for it.
    - "Inference parameters" with "Reset": "Select model above to view inference configurations", later the expandable parts "Length" ("Maximum output tokens", "Stop sequences" with "Add", up to 4), "Randomness and diversity" ("Temperature", "Top P") and "Additional model request fields" ("Include additional model request fields in JSON schema.", "No additional model request fields are configured.", "Configure"). Numbers have a slider and a field. An empty field takes the model's default, and "Reset" empties them all; the console fills in the numbers of the model, which the emulator does not give. A stop sequence that is typed without "Add" is added when the field is left, so that a save or a run does not lose it.
    - "Tools" (expandable): "Include a JSON schema with information for the model to draw from when generating a response.", "No tools are configured." or the names, "Configure Tools".
    - "Caching" (expandable): "Reduce costs by caching long and repeated prompt text that is frequently reused in queries.", radio buttons "None", "Tools", "Tools + System instructions", "Tools + System instructions + Messages". The console offers less for a model that caches less; the emulator caches for every model. The part opens by itself when the choice has an error.
- "Test variables (`<n>`)" (expandable, open): "The variables you define in the prompt are listed here. You can add values to test the prompt output in the test window. These values are temporary and aren't saved to your prompt." Columns "Variable name" and "Variable value - Optional" ("Enter value"). A variable without a value goes to the model as it is written.
- "Test window" in the split panel at the side, open from the start except on a narrow screen: "Select a resource to test" until a model is chosen, then "Run prompt to view the output". A run shows the prompt with the values filled in and, below it, the answer, each in a card. "Run" stays in view at the lower edge. Playground adds the icon button "Clear the test window" and, below the answer, the tool call with its input, the stop reason, the tokens (also those of the cache) and the latency. The test sends the prompt as it stands in the form.
- "Configure Tools": a page of its own in the console, a dialog in Playground, so that the builder keeps what was typed. "Tools settings", "Provide JSON code with one or more tool configuration.", "Add an example" (only while the editor is empty), a JSON editor with the `toolChoice` and the `tools` of the Converse API, "Cancel" and "Save" (primary). An empty editor removes the tools. A key that Playground does not know is refused by name, because a save would lose it. "Save" changes the builder only, "Save draft" stores the tools.

### Saving

- A save sends only what changed. `UpdatePrompt` replaces the whole draft, so the API reads it first and sends the rest back: the KMS key, the variant name, metadata and, unless a model is chosen, the agent.
- The messages (with the system prompt) are one value. The model or agent, the inference parameters, the stop sequences and the additional fields are one value too, because they are chosen for the model. The tools are one value with the tool choice, and the prompt caching is one. When one of these was changed both here and elsewhere, the save is refused, the builder names what is stored, and the next save replaces it with what the builder shows.
- Prompt caching is stored as cache points: after the last tool, after the system prompt and after the last message. The last one decides what the builder shows. A save that does not change the prompt caching keeps the cache points of each part, also when the messages or the tools change.
- "Tools" needs a tool and "Tools + System instructions" a system prompt, because a cache point needs something in front of it. When that part was removed elsewhere, or the caching was turned on elsewhere, the save is refused as a change from elsewhere, and the next save stores both parts as the builder shows them.
- A tool name starts with a letter and has up to 64 letters, digits and underscores. No two tools have the same name, an input schema is a JSON object, and a `toolChoice` with a name needs that tool. A stored tool that breaks these rules can stay as it is.
- A prompt with one user message, no system prompt and no tools is saved as `TEXT`, unless it is a chat prompt already. Any other is saved as `CHAT`.
- Messages that hold content other than text (images, documents, tool calls, a cache point before the last message) are read-only. The configurations can still be changed, and another prompt caching takes such a cache point away.

## Left out

| Console item                           | Why                                                                                                 |
| -------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Compare versions                       | Out of scope: a view of its own for two versions                                                    |
| Dialog "Unsaved changes"               | The app has no way yet to hold back a navigation                                                    |
| Sorting by "Variable value - Optional" | A row would move while its value is typed                                                           |
| Compare variants                       | Not supported: the emulator runs no model, so every variant would get the same reply                |
| Reasoning, Reasoning tokens            | Not supported: a reply never has reasoning, and no model says that it can reason                    |
| Optimize                               | Not supported: `OptimizePrompt` answers a fixed notice instead of a better prompt                   |
| Select under "Generative AI resource"  | It would hold "Models" only: the emulator creates no agents; an agent of a prompt is shown and kept |

## Emulator behaviour

- The test reply is the fixed notice "No language model runs in this emulator". The emulator estimates the token counts.
- With tools, every model answers a call of the chosen tool, or of the first one, also with the tool choice "Auto". The input is made up from the input schema: a text is the name of its field, a number is 0. A tool choice that names no tool of the prompt is refused at the run, not at the save.
- `UpdatePrompt` refuses an empty list of tools, a wrong tool name and an empty description. It takes two tools with the same name and any JSON as the input schema.
- Cache points work with every model and from the first token. The cached tokens are counted apart from the input tokens: written with the first run, read with the next one.
- Settings for reasoning in the additional model request fields are accepted and change nothing.
- `Converse` with a prompt ARN as the model answers 404, so the test window sends the text of the prompt instead.
- A prompt has at most one variant. Two prompts can have the same name.
- Numbers are kept in single precision: a Top P of 0.9 comes back as 0.8999999761581421. Playground rounds it for display and sends it back unrounded when it was not changed.
- `ListPrompts` with a prompt ID answers the draft and every version.
