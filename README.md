# Folder Oriented Agents (FOA)

Organize your OpenCode agents with folders instead of maintaining a large, flat agent configuration.

FOA is an OpenCode plugin that turns a directory tree into a team of agents. Each folder defines an agent, its instructions, its settings, and the agents it can delegate work to. Keep different teams in separate presets and switch between them as your work changes.

## Features

- **Folder-based hierarchy** — nesting folders defines parent–child relationships automatically.
- **Reusable agent teams** — keep separate presets for coding, research, or other workflows.
- **Markdown prompts** — write agent instructions and delegation guidance in ordinary text files.
- **Automatic delegation permissions** — each agent can delegate to its direct children through OpenCode's native tools.
- **Individual agent settings** — choose models, variants, temperature, and tool permissions per agent.
- **Optional inference limits** — control concurrent model requests by provider or model.
- **Preset selection** — choose a team with `/preset` in the OpenCode 2 TUI.

FOA uses OpenCode's own agents, tools, sessions, and delegation system. It does not introduce a separate agent runtime or replace OpenCode's task execution.

## Getting started

### 1. Enable the plugin

Add FOA to your OpenCode configuration, usually `~/.config/opencode/opencode.jsonc` (`%USERPROFILE%\.config\opencode\opencode.jsonc` on Windows). Merge the following entry into your existing configuration rather than replacing your other settings.

**OpenCode 2:**

```jsonc
{
  "plugins": [
    { "package": "folder-oriented-agents" }
  ]
}
```

**OpenCode 1:**

```jsonc
{
  "plugin": ["folder-oriented-agents"]
}
```

These entries use the npm package name and require a published release. To use a local checkout instead, run `npm ci` and `npm run build` in the FOA repository, then replace `folder-oriented-agents` in the corresponding plugin entry with the absolute path to the built package directory (for example, `E:/Git/folder-oriented-agents-new`).

### 2. Create a preset

Create `folder-oriented-agents/presets/default/` inside your global OpenCode configuration directory. By default, the full path is:

- Windows: `%USERPROFILE%\.config\opencode\folder-oriented-agents\presets\default\`
- Linux/macOS: `~/.config/opencode/folder-oriented-agents/presets/default/`

If `XDG_CONFIG_HOME` is set, the directory is `$XDG_CONFIG_HOME/opencode/folder-oriented-agents/presets/default/` instead.

Create the following files to define a small team:

```text
folder-oriented-agents/
└── presets/
    └── default/
        └── orchestrator/
            ├── agent.md
            ├── settings.json
            └── reviewer/
                ├── agent.md
                ├── description.md
                ├── parent.md
                └── settings.json
```

The root agent, `orchestrator`, coordinates the work. Its child, `reviewer`, handles code reviews.

**`orchestrator/agent.md`**

```markdown
Coordinate the user's request and summarize the results.
Delegate code review tasks to the reviewer when appropriate.
```

**`orchestrator/reviewer/agent.md`**

```markdown
Review code for bugs, regressions, and missing tests.
Report findings with concrete evidence.
```

**`orchestrator/reviewer/description.md`**

```markdown
Reviews code for bugs and regressions.
```

**`orchestrator/reviewer/parent.md`**

```markdown
Use reviewer when a change needs an independent code review.
```

**`settings.json` (in both agent folders)**

```json
{}
```

Empty settings are valid. OpenCode's defaults apply to unspecified model settings. By default, the root is a primary agent and its descendants are subagents.

### 3. Start using your agents

Start OpenCode, or restart its service if it is already running. Select `orchestrator` as your primary agent and send a request. OpenCode can then delegate review work to `reviewer` through its standard delegation tool.

## How the folder structure works

For a larger team, you could organize agents like this:

```text
orchestrator
├── developer
│   └── tester
└── reviewer
```

`orchestrator` can delegate directly to `developer` and `reviewer`. `developer` can delegate directly to `tester`. `orchestrator` cannot delegate directly to `tester` through the generated delegation permissions.

| File | Purpose |
| --- | --- |
| `agent.md` | The agent's own instructions. Required for every agent. |
| `settings.json` or `settings.jsonc` | Model, mode, permissions, and other supported settings. Exactly one is required for every agent. |
| `description.md` | Short description used to identify a child agent. Required for non-root agents. |
| `parent.md` | Instructions added to the direct parent's prompt, describing when or how to delegate to this agent. Required for non-root agents. |
| `order.json` | Optional ordered array of direct-child agent names. FOA maintains it as children are added or removed. |

Each preset must have an `orchestrator` root. Agent folder names use lowercase letters, numbers, underscores, and hyphens, and must be unique within the preset. Required Markdown files must not be empty. Symlinks and junctions are not supported for agent directories or required files.

The parent's prompt is assembled from its own `agent.md` followed by its direct children's `parent.md` files in their configured order. Deeper descendants' guidance is not appended directly to the parent.

## Switching presets

Create additional preset directories alongside `default`, each with its own `orchestrator` tree:

```text
folder-oriented-agents/
├── config.json
└── presets/
    ├── default/
    ├── coding/
    └── research/
```

In OpenCode 2, use:

| Command | Action |
| --- | --- |
| `/preset` | Show available presets and the active and next-startup selections. |
| `/preset coding` | Validate and save the `coding` preset for the next startup. |

After saving, **restart the OpenCode service** to apply the new team. Finish active work before restarting. When using the OpenCode 2 background service, run this in a terminal:

```sh
opencode service restart
```

If you run a standalone server, stop and start that server instead. Closing only the TUI may leave the service running.

Preset selection does not invoke an LLM, restart the service automatically, or change the currently running agent configuration. Saving validates the preset files; actual registration is checked again at startup. Use the selection dialog for names whose whitespace may be changed by the command parser.

### Manual selection (OpenCode 1 and 2)

You can also create or edit `folder-oriented-agents/config.json` directly:

```json
{
  "preset": "coding"
}
```

The file accepts only the `preset` field and uses strict JSON. It is shared by all projects using the same global OpenCode configuration directory, not specific to a session.

At startup, FOA selects the preset in this order:

1. `folder-oriented-agents/config.json`, if present.
2. The `preset` option in the OpenCode plugin configuration, if supplied.
3. `default`.

OpenCode 1 reads the same file but does not provide FOA's native `/preset` command. Restart the host after editing the file.

## Agent settings

For each agent, use `settings.json` (strict JSON) or `settings.jsonc` (comments and trailing commas allowed), but not both.

For example:

```json
{
  "temperature": 0.2,
  "permission": {
    "edit": "deny",
    "bash": "ask"
  }
}
```

Other supported fields include `model`, `variant`, `top_p`, `mode`, `hidden`, `color`, `steps`, and `options`. Set `model` to an available OpenCode provider/model ID when you want to override the default model.

Do not set `permission.task` or `permission.subagent` in these files: FOA generates delegation permissions from the folder hierarchy. OpenCode remains responsible for evaluating permissions and enforcing its configured subagent depth.

## Optional: limit concurrent inference

If you use local models or providers with limited concurrency, configure `parallel` in the OpenCode plugin options. For example, in OpenCode 2:

```jsonc
{
  "plugins": [
    {
      "package": "folder-oriented-agents",
      "options": {
        "parallel": { "default": 2 }
      }
    }
  ]
}
```

In OpenCode 1, use the plugin tuple `["folder-oriented-agents", { "parallel": { "default": 2 } }]` in the `plugin` array.

You can also specify provider defaults and model-specific limits under `parallel.providers`, using `default` and `models` respectively. The most specific matching limit is used: model, provider, then global default. Each request counts against only its selected limit; the global default is a fallback, not a cap shared by all buckets.

This controls model inference for FOA agents, not the number of running tasks or tool calls. If `parallel` is omitted, FOA does not impose its own concurrency limit.

## Compatibility and troubleshooting

FOA provides server entrypoints for OpenCode 1 and 2. The `/preset` TUI command requires the OpenCode 2 TUI/RPC capabilities supplied through `@t4lly/opencode-version-adapter` (dependency range `^0.5.5`). Compatibility with future OpenCode versions is not guaranteed. Native registry checks do not establish end-to-end inference or delegation compatibility.

- **Agents are missing:** check the service log, the selected preset, and its required files. Agent IDs must not conflict with existing OpenCode agents.
- **A saved preset is not active yet:** restart the service, not just the TUI.
- **`/preset` is unavailable:** check that FOA and its TUI entrypoint are loaded on OpenCode 2 and that no other plugin registers a competing `/preset` command.
- **The selection file is invalid:** correct `config.json` manually. FOA does not silently select a different preset.
- **A save lock remains after a crash:** stop all FOA services sharing the directory before removing `folder-oriented-agents/config.json.lock`.

## Development

```sh
npm ci
npm run check
openspec validate --all --strict
```

The checks cover TypeScript, unit and integration tests, and architecture/dependency boundaries. The OpenSpec command requires the OpenSpec CLI.

For an isolated native OpenCode 2 registry and reload check (requires OpenCode installed):

```sh
npm run probe:opencode-v2:auto
```

This creates a temporary configuration and server, verifies agent registration and permissions, and cleans up afterward. It does not change your normal configuration or send model requests. It is not an end-to-end test of `/preset` or real delegation.

See [OpenSpec](openspec/specs/) for detailed implementation contracts and [native verification](docs/opencode-v2-phase5-verification.md) for further developer testing instructions.
