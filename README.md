# dsh-prompt-polish

English | [中文](README.zh.md)

A [DeepSeek Harness](https://github.com/deepseek-ai) Web plugin: one **Polish** button in the composer. It hands your draft to the default model and gets back executable prompts — one rewrite, a few to choose from, or a short set of questions with **pickable answers** instead of a blank text box.

## Demo

![The Polish button in the composer control row](docs/screenshots/button.png)

One rewrite replaces the draft. Two or three come back as a list — click one to use it:

![A list of three rewrites under the composer, each with a two-line preview](docs/screenshots/variants.png)

When a guess would change what you get, the plugin asks instead — pickable answers plus an `Other…` chip that reveals a text field:

![Two questions, each with option chips and an Other chip](docs/screenshots/questions.png)

The same card in a dark theme, using the same tokens the DSH shell provides:

![The questions card in dark theme](docs/screenshots/questions-dark.png)

These are interface previews rendered from the plugin's own layout and theme tokens, not screenshots of a live session. The real button renders inside the DSH composer and follows the host theme and locale.

## What it does

| Model returns | You see |
| --- | --- |
| 1 rewrite | The draft is replaced in place; the button reports “Polished” for a moment |
| 2–3 rewrites | A short list under the composer, two-line previews; click one to put it in the draft |
| Questions | A card with up to three questions, mutually exclusive option chips, and an `Other…` chip that reveals a text field |

Beyond the three outcomes:

- **Selection only.** Select part of the draft and Polish rewrites just that span, leaving the rest untouched.
- **Restore.** After a rewrite the button flips to **Restore**, putting the previous draft back. The same draft is also kept in the Options panel's history.
- **Options panel.** The `▾` beside the button opens rewrite strength (Light / Standard / Bold) and the last five results, any of which can be brought back.
- **Keyboard.** `Cmd/Ctrl + Shift + P` runs the same action as the button.
- **Reference chips survive.** Inline references are repositioned inside the rewrite; any the model dropped are reported instead of being silently misplaced.
- **Truncation is reported.** Hitting the output cap warns that the rewrite may be cut off.

Your answers travel back attached to the original idea — never as a replacement:

```
Original idea:
make a page for my dsh plugin

Additional detail from the user:
- What should the demo page cover? → One page per state
- Which stack should it use? → Plain HTML + CSS
```

## Install from the plugin index

DSH ships no central plugin store: a plugin index is one JSON file on any static
host, and each user adds it by URL. This repository carries its own index, so the
plugin is listed the same way any third-party bundle is.

1. Open **Plugins** → **More** → **Experimental plugins** and switch on **Custom plugin indexes**. A **Discover** tab appears.
2. In **Discover**, choose **Add index source** and paste:

   ```
   https://raw.githubusercontent.com/mjc030225/dsh-prompt-polish/main/index.json
   ```

3. Find **Prompt polish**, open its card, and install version 1.0.0.

The index lists `@mjc030225/dsh-prompt-polish` from npm, so the usual compatibility
and registry checks still run before anything is installed. [`index.json`](index.json)
in this repository is the published file; edit it only if you fork and republish.

## Install

The plugin is a local directory bundle. Three ways, whichever fits your setup:

**From the command line** — `dsh plugin` forwards its arguments to pnpm inside the profile, so it installs the package:

```bash
# from a local checkout
dsh plugin --profile web add /absolute/path/to/dsh-prompt-polish

# or straight from this repository (public repos; use a git+ssh URL for private ones)
dsh plugin --profile web add github:mjc030225/dsh-prompt-polish
```

Installing the package is not the same as enabling the bundle: a profile composes the packages listed under `dsh.profile.bundles` in its `package.json`. Turn the bundle on from **Plugins** in the GUI, or let the one-step path do both.

**From the interface** — Plugins → Add plugin, then pick this directory or paste the repository.

**From an agent** — have a DSH agent run `plugin_manager` with `install_bundle` and `target` set to this directory's absolute path or the repository. That one installs the package *and* adds it to `dsh.profile.bundles`.

Refresh the page afterwards; the client module is loaded once per page.

Requirements: a web profile with `webServer` (HTTP carrier), `llm` (model service) and `agentDefaultModel` (default model) mounted. A missing service produces a readable error code, never a silent no-op.

## Usage

1. Type an idea into the composer — half a sentence is fine.
2. Click **Polish** in the control row.
3. Handle the result as in the table above.

The button disables itself, with the reason in its tooltip, while the composer is empty, while a send is settling, or while a request is still running. If you keep editing the draft during a request, the write-back is skipped and reported as “Skipped” rather than overwriting your new text.

## Configuration

Every option is optional; the plugin works with no configuration at all, using
your default model from Settings. Override any of them on the bundle row in
`cordis.patch.yml`:

```yaml
- id: prompt-polish
  config:
    strength: bold            # conservative | standard | bold
    maxVariants: 3            # how many rewrites may come back (capped at 5)
    temperature: 0.2
    maxTokens: 3000
    provider: openrouter      # pin a route instead of following the default model
    model: deepseek/deepseek-v4-flash-0731
    timeoutMs: 90000
    context: true             # read the Session's recent turns for reference resolution
    contextMessages: 1        # how many trailing turns to include
    instruction: Always answer in French.
```

| Option | Default | Meaning |
| --- | --- | --- |
| `strength` | `standard` | How far a rewrite may move from your wording. The button's Options panel can override it per request. |
| `maxVariants` | `3` | Upper bound on returned rewrites; values above 5 are clamped. |
| `temperature` | `0.2` | Lower keeps rewrites close to the input. |
| `maxTokens` | `3000` | Output cap. Hitting it is reported as a truncation warning. |
| `provider`, `model` | unset | Pin a route. Set both, or leave both out to follow the default model. |
| `timeoutMs` | `90000` | Cooperative budget for one request. |
| `context` | `true` | Read the Session's recent turns so the rewrite can resolve pronouns and unfinished thoughts. Context is never rewritten or quoted. |
| `contextMessages` | `1` | Trailing messages kept as context (capped at 20). `1` is the last message only — usually the reply your draft continues from. |
| `instruction` | unset | Extra system-prompt line, appended verbatim. |

## The prompt behind it

Verbatim from `systemPrompt()` in [`index.js`](index.js):

```
You rewrite a user's rough idea into prompts that a large language model can execute well.

Rules:
- Make the deliverable explicit: what to produce, and what the result must satisfy.
- Preserve every fact, name, number, and constraint the input states. Never invent
  requirements, background, or context the input does not give.
- Write in the same language as the input.
- Cut filler and repetition; prefer concrete verbs and specific quantities.
- Do not pad with generic advice such as "think step by step" or "be accurate".
- When the input is already clear, tighten it and keep its structure.

Reply with one JSON object and nothing else: no prose, no code fences.

{"variants": ["...", "..."]}
One variant when one clear improvement exists. Two or three only when the idea genuinely
supports different readings. Variants must differ in substance, never as rewordings.

{"questions": [{"question": "...", "options": ["...", "..."]}]}
One to three questions, only when a missing detail would materially change what the user
gets. Give each question two to four short candidate answers that are mutually exclusive
and use the input's own vocabulary. Do not add an "other" choice — the interface supplies
one. Never ask for anything the input already states, and never ask about tone or
formatting preferences.

Prefer variants. Ask questions only when a guess would change the result.
```

Call parameters: `temperature 0.2`, `maxTokens 3000`, no tools, no conversation history.

## The wire

One HTTP route between browser and host — no generated Remote layer:

```
POST /plugin/dsh-prompt-polish
content-type: application/json

{ "prompt": "…", "clarification": "optional answers" }
```

```jsonc
{ "ok": true, "kind": "variants", "variants": ["…"], "model": "provider/model" }
{ "ok": true, "kind": "questions", "questions": [{ "question": "…", "options": ["…"] }], "model": "provider/model" }
{ "ok": false, "error": { "code": "model-failed", "message": "…" } }
```

The route is not open to the network: every request passes `ctx.connection.requestRejection()` first, so anything not coming from the authenticated page gets a 401.

Error codes: `prompt-required`, `prompt-too-long`, `clarification-too-long`, `payload-too-large`, `invalid-json`, `model-unavailable`, `model-failed`, `empty-result`, `internal-error`, `untrusted-request`.

## Reply handling

The model is asked for one JSON object and told never to return both `variants`
and `questions` at once. It does not always comply, so the host tolerates the
shapes that actually arrive:

- **Several objects in one reply** are scanned separately and merged; duplicates
  are dropped, and questions win over variants because an answer would invalidate
  the rewrite list anyway.
- **JSON wrapped in prose or a code fence** is extracted.
- **A reply that looks like JSON but does not parse** fails with
  `unparseable-reply` instead of being written to your draft.
- **Plain prose** is still accepted as a single rewrite.
- The browser applies the same rule before writing: a candidate that carries a
  `"variants"` or `"questions"` key never reaches the composer.

## Limits and trade-offs

- **A rewrite replaces the draft, and none is kept.** The plugin stores no copy of what it replaced; the composer's own undo is not guaranteed to bring it back.
- Results land as **plain text**, so inline reference and quote chips in the draft are dropped.
- Drafts cap at 8,000 characters; answers cap at 4,000.
- Each click is a **standalone request**: it never enters the conversation log or its context.
- Only a single rewrite applies itself; several rewrites and questions both need one click in the card.
- If the model ignores the JSON contract, the raw text is offered as a single rewrite rather than failing the request.

## Layout

```
index.js           host: registers the HTTP route, calls ctx.llm, parses the JSON reply
client.js          browser: composer button + result card, one store per session
cordis.patch.yml   bundle patch that inserts the plugin row
locale/en.json     title, description and detail image for Plugin Manager
locale/zh.json
docs/DETAIL*.md    the plugin detail page (one feature image)
docs/screenshots   the preview images used above
icon.svg           plugin icon
```

The browser half registers into `conversation.input.right` and `conversation.composer.dock`, hand-writes its controls, imports no DSH client package, and styles with `--dsw-alias-*` theme tokens only — so it matches the host in both themes.

## License

[MIT](LICENSE)