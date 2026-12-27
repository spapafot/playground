# Amazon Bedrock: Prompt Management

The prompt area of the Bedrock console (see `bedrock.md` for the shared chrome, side navigation, scope and the service-wide emulator behaviour).

## Captures

`31-prompt-management.html` (the empty list) and `32-create-prompt.html` (the "Create prompt" dialog), see `bedrock.md`. Every other screen is **built without a capture**: page, section, button and field names in bold come from the console steps in the AWS documentation ("Create a prompt using Prompt management" and the pages after it); everything else is a convention of the console's other pages.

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

- "**Overview**" with "**Edit**": a dialog with the name and the description, button "**Save**". Only what changed is sent.
- "**Prompt draft**" with "**Edit in prompt builder**": the messages, the model, the inference parameters, the variables, the tools and the additional fields of the saved draft.
- "**Prompt versions**": Version, Description, Creation time; "**Delete**" (type "**confirm**") and "**Create version**" (a dialog with an optional description). A version opens "Version details" with its content and its own test window.
- Tags. Header action "**Delete**": also deletes every version.

## Prompt builder

- "**Prompt**" pane: "**System prompt**" - optional, then the messages. "Add message" adds an "**Assistant message**" after a "**User message**" and the other way round. Text in double curly braces is a variable.
- "**Configurations**" pane: "**Generative AI resource**" (the shared "Select model" dialog), "**Inference parameters**" (Temperature, Top P, Maximum length, up to 4 stop sequences; an empty field takes the model's default) and "**Additional model request fields**" (JSON).
- "**Test variables**" pane: one "**Test value**" per variable, not saved with the prompt.
- "**Test window**" pane with "**Run**": sends the prompt as it stands in the form, with the variables filled in, and shows the reply, the stop reason, the tokens and the latency.
- Buttons: "Exit", "**Create version**" (only without unsaved changes, because Bedrock takes the saved draft) and "**Save draft**" (primary). After a save the page stays open.

### Saving

- A save sends only what changed. `UpdatePrompt` replaces the whole draft, so the API reads it first and sends the rest back: the KMS key, the variant name, metadata, tools, a cache point and, unless a model is chosen, the agent.
- The messages (with the system prompt) are one value. The model or agent, the inference parameters, the stop sequences and the additional fields are one value too, because they are chosen for the model. When one of the two was changed both here and elsewhere, the save is refused, the builder names what is stored, and the next save replaces it with what the builder shows.
- A cache point of a prompt with a single user message stays, and the builder says so. A system prompt or a second message is refused for such a prompt, because the cache point would be lost.
- A prompt with one user message and no system prompt is saved as `TEXT`, unless it is a chat prompt already. Any other is saved as `CHAT`.
- Messages that hold content other than text (images, documents, tool calls, cache points) are read-only. The configurations can still be changed.

## Left out

| Console item                        | Why                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------- |
| Compare variants                    | Bedrock stores one variant; the replies to compare would all be the emulator's notice |
| Reasoning, prompt caching           | No model runs in the emulator                                                         |
| Configure tools                     | Tools of a prompt are shown and kept                                                  |
| Agent as the generative AI resource | The emulator creates no agents; an agent of a prompt is shown and kept                |

## Emulator behaviour

- The test reply is the fixed notice "No language model runs in this emulator". The emulator estimates the token counts.
- `Converse` with a prompt ARN as the model answers 404, so the test window sends the text of the prompt instead.
- A prompt has at most one variant. Two prompts can have the same name.
- Numbers are kept in single precision: a Top P of 0.9 comes back as 0.8999999761581421. Playground rounds it for display and sends it back unrounded when it was not changed.
- `ListPrompts` with a prompt ID answers the draft and every version.
