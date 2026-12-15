# AI Board Game Studio

[简体中文](README.md) · **English**　｜　[Quick start](#quick-start) · [Configure your team](#configure-your-team) · [Review and export](#review-and-export) · [Troubleshooting](#troubleshooting)

Start with a board game idea. Watch a team of AI agents draft the rules, simulate a playthrough, and revise the design. If a rule falls apart during review, you can rerun the step that produced it and keep the work that came before it.

The studio runs on your computer. Share one local model across the team or give each role its own model through Ollama, LM Studio, or an OpenAI-compatible API. Export a **Markdown rulebook** for playtesters and a **JSON file** containing the full project.

![The live studio with the design brief on the left, agent discussion in the center, and per-agent usage and revised design on the right](docs/screenshots/studio.jpg)

*Captured in v2.0. Five core agents and one advisor designed Cats in Boxes (猫咪抢纸箱) using two local Qwen models. All screenshots below come from that project.*

The interface and built-in agent instructions use Simplified Chinese. This guide includes the Chinese labels you’ll see on screen.

## Quick start

You’ll need Git, Node.js 20.9 or later, npm, and a chat model that can produce JSON. If you use a hosted API for every role, you can skip Ollama.

```bash
git clone https://github.com/didikoh/ai-board-game-studio.git
cd ai-board-game-studio
npm ci
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Select **Model settings (模型设置) → Providers (模型服务)** in the upper right. Pick one option to get started.

| Provider | Setup |
| --- | --- |
| [Ollama](https://ollama.com/download) | Start Ollama and run `ollama list` to see your installed models. Click **Load models (读取模型列表)** and select the full model tag. If you need a model, `ollama pull qwen2.5-coder:7b` downloads the main model used in this example. |
| LM Studio | Load a model and start the local API server. Select **Add provider (添加服务) → LM Studio** and check the address, which defaults to `http://localhost:1234/v1`. The key is optional for a loopback endpoint. |
| Hosted or other OpenAI-compatible API | Click **Add provider (添加服务)**. Choose a preset or custom endpoint, then enter an HTTPS base URL, API key, and model ID. Keep any required version prefix and omit `/chat/completions`. Choose a model that supports Chat Completions and JSON output. |

Choose a default model and click **Test model (测试模型)**. For a new provider, click **Set as team default (设为团队默认)**. Finish with **Save settings (保存设置)**. Tests send real requests and may incur charges.

### Try a first design

Paste this brief into **桌游需求**. Choose two players, ten minutes, light complexity (轻量), and a card game (卡牌游戏).

> Design a two-player card game called Cats in Boxes. Two cats compete for three cardboard boxes. Each round, both players reveal a card at the same time. The higher number gets first pick. Use just 18 cards, finish within ten minutes, and give a clear rule for ties.

For your first run, check **Review each step (逐步确认)** and click **Assemble the team (召集设计团队)**. When the creative director finishes, check how the team understood the 18-card limit. Try adding “The three boxes must come from the same 18 cards. Use no extra tokens.” Then click **Continue one step (继续一步)**.

## Configure your team

Use **Agent assignments (Agent 分配)** to pick a provider and model for each role. **Follow team (跟随团队)** uses the team default. Under **Edit members (成员编辑)**, change names, avatars, prompts, and creativity, or restore a core role’s defaults. All settings tabs share one draft, so you can save everything together.

| Assign models by role | Add a first-time player advisor |
| --- | --- |
| [![The lead designer and balance analyst use Qwen 7B while the advisor uses 1.5B](docs/screenshots/models.jpg)](docs/screenshots/models.jpg) | [![The advisor editor with a stage selector, system prompt and creativity slider](docs/screenshots/advisor.jpg)](docs/screenshots/advisor.jpg) |

The example uses `qwen2.5-coder:7b` for all five core roles and `qwen2.5-coder:1.5b` for the advisor. One model can also handle every role.

| Core role | What the role contributes |
| --- | --- |
| 💡 Creative director | Defines the audience, the intended experience, and what the design must include or avoid. |
| 🎲 Lead designer | Drafts components, turns, actions, and victory conditions in V1. Revises the design into V2 after feedback. |
| ⚖️ Balance analyst | Checks V1 for first-player advantage, runaway leads, and deadlocks. Reviews V2 after validation. |
| 🎮 Playtester | Simulates strategies under the V1 rules and flags ambiguity or exploitable moves. |
| 📖 Rulebook editor | Turns the revised design into a rulebook with setup instructions, turn order, and an example round. |

For a specialist in teaching or component costs, select **Edit members → Add advisor (添加桌游顾问)**. An advisor can speak after the creative brief or after the simulated playtest. You can reorder advisors within either stage. Each sees the decisions of earlier advisors, and the designer receives their full recommendations.

**Test member (测试成员)** runs the selected role with your unsaved settings and shows its structured output and usage. This request may cost money and is tracked separately from the project. For compatible APIs, enable the `temperature` option to send the creativity setting.

## Review and export

A standard design takes **seven model requests**. The team sets a direction, drafts V1, reviews balance, and simulates a playtest. The designer produces V2, the app runs deterministic checks, and the team reviews balance again before writing the rulebook. Each enabled advisor adds one request. Format repairs and reruns add more.

| Inspect each model call | Read and export the rulebook |
| --- | --- |
| [![The lead designer’s V1 and V2 calls with input and output tokens, cost and elapsed time](docs/screenshots/usage.jpg)](docs/screenshots/usage.jpg) | [![Cats in Boxes with a validation warning, rulebook preview and Markdown and JSON download buttons](docs/screenshots/rulebook.jpg)](docs/screenshots/rulebook.jpg) |

**Compare the result with your original constraints.** The brief asked for ten minutes. The revised design estimated twelve, even with a score of 97 and only one warning. The [validator](lib/studio/validators.ts) checks things like player ranges, positive duration, component IDs, and win conditions. A high score can still miss a design constraint. Try the game with real players before drawing conclusions about balance.

### Edit, rerun, or resume

- **Edit an answer.** In step-by-step mode, expand the previous step’s JSON and edit its contents while preserving the field structure. Continue one step or choose **Run to completion (自动运行至结束)**. Confirming the final rulebook takes no additional model call.
- **Try a targeted revision.** On the designer’s V2 message, click **Rerun this step (单独重跑此步)**. Add “Cut one round to keep play under ten minutes.” The studio regenerates V2 and pauses. Continue when you’re ready for the final balance review and rulebook.
- **Keep the original.** Rerunning a finished project creates a new version and counts only new requests. Rerunning a draft replaces the selected step and everything after it, keeping the usage already incurred.
- **Recover after an interruption.** Reopen a paused, failed, or cancelled run under **Recent projects (最近的设计项目)**. You can switch models or edit prompts before continuing. If the next advisor was removed or moved to another stage, restore that configuration or restart from an earlier message.

The results panel includes components, setup, turns, card content, simulated playtests, and balance reports. **下载规则书 .md** downloads the rulebook. **下载设计 .json** includes the brief, both designs, team messages, reports, and usage. Review the project contents before sharing it.

### Tokens, cost, and elapsed time

Expand a member under **Run statistics (运行统计)** to inspect each request. The example took 8 requests, 16,365 tokens, and 38.2 seconds of cumulative call time. This includes model loading and response time and excludes time spent waiting for human review.

- Token counts come from [Ollama](https://docs.ollama.com/api/chat) or the [Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) `usage` object. Repairs, failures, and retries are recorded individually.
- The studio prefers a USD amount from `usage.cost` and assumes USD when the currency is unspecified. If no USD cost is available, set input and output prices in USD per million tokens under **Model pricing (模型单价)**. Prices match the provider and exact model ID. Changes apply to future calls. Estimates exclude cache discounts and tiered pricing.
- Recognized local Ollama models default to $0 without custom rates. This excludes electricity. Set prices manually for paid models routed through a local proxy. `≈` marks an estimate, `—` means unknown, and `+` means the total covers only known values.

## Local data and configuration

> **API keys are stored in plain text in `data/providers.json`.** Git ignores this file and project records under `data/runs/` by default. Keep them out of commits and keep the server on the loopback interface. A remote model receives the prompts, brief, and upstream material needed for its step.

Use [`.env.example`](.env.example) as a template for an optional `.env.local`. Once settings are saved, the interface controls the Ollama address and default model. The timeout and data directory still apply.

| Variable | Default | Purpose |
| --- | --- | --- |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Initial Ollama endpoint |
| `OLLAMA_MODEL` | `gemma4:e4b` | Initial model tag. Change it to an installed model. |
| `OLLAMA_REQUEST_TIMEOUT_MS` | `180000` | Generation timeout per request, in milliseconds, for all providers |
| `STUDIO_DATA_DIR` | `data/` | Directory for settings and runs. For a custom location, use a private absolute path outside the repository. |

## Troubleshooting

**Ollama is running. Why does the studio still report a missing model?**

Compare the full tag in `ollama list` with the team default and each assignment under **Agent 分配**. To use only compatible APIs, switch the team default and any individual Ollama assignments.

**My provider doesn’t list any models.**

Some providers omit the listing endpoint. Enter the chat model ID manually, check the base URL, and click **测试模型**. Changing the endpoint requires entering the key again.

**A response failed format validation. What can I do?**

The studio checks the response with Zod and makes at most one automatic repair attempt for invalid output. If it still fails, switch that member to a model with stronger structured output or a longer context window, then click **Retry failed step (重试失败步骤)**.

## Development

Built with Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, and Zod. The server runs steps in sequence and streams public messages, usage, and results over SSE. Ollama receives a native JSON Schema and `think: false`. Compatible APIs receive the schema in the prompt. The client reads the answer text and ignores separate reasoning fields.

[Code map (Chinese)](docs/CODE_MAP.md) · [Output schemas](agents/schemas.ts) · [Workflow](lib/studio/run-studio.ts) · [Usage accounting](lib/studio/usage.ts) · [Tests](tests/)

```bash
npm test
npm run typecheck
npm run lint
npm run build
npm start
```

The studio is designed for personal use on a single machine. It stores projects as JSON files. Avoid running multiple server processes against the same data directory.

## License

[MIT License](LICENSE) · Copyright © 2026 didikoh
