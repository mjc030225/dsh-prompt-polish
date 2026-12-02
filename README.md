# dsh-prompt-polish

一个 DeepSeek Harness（DSH）Web 插件：在输入框的工具行里加一枚「润色」按钮，用**你自己设置的默认模型**把草稿改写成更可执行的提示词。

只有一条改写就地替换草稿；有几条就在输入框下方列出来让你挑；**缺关键信息时改成反问你**，而且不是让你打字，是给一组现成选项，最后一项「其他…」才需要自己写。

## 它做什么

| 模型返回 | 你看到什么 |
| --- | --- |
| 1 条改写 | 就地替换草稿，按钮显示「已润色」 |
| 2–3 条改写 | 输入框下方列出候选（两行预览），点一条换进草稿 |
| 需要澄清 | 卡片里列出 1–3 个问题，每题几个互斥选项 +「其他…」，答完点「按这些回答重新润色」 |

反问时你的选择会附在原始想法后面重发，原文的事实、名称、数字、约束一个字不改：

```
Original idea:
<原始草稿>

Additional detail from the user:
- Which language? → Python
- Depth? → Full
```

## 安装

插件是本地目录形式的 bundle，两种装法：

**界面**：Plugins → Add plugin，选这个目录。

**命令行**：在 DSH 会话里让 agent 执行 `plugin_manager` 的 `install_bundle`，`target` 指向本目录的绝对路径。

装完**刷新页面**（客户端模块要重新加载）。

运行前提：web profile，且挂载了 `webServer`（HTTP 载体）、`llm`（模型服务）、`agentDefaultModel`（默认模型）。缺哪个都会以可读的错误码说明，不会静默失败。

## 使用

1. 在输入框里写下你的想法，哪怕是「做个页面」这种半句话。
2. 点工具行里的「润色」。
3. 按上表处理结果。

按钮在以下情况禁用并给出原因（悬停可见）：输入框为空、消息正在发送、上一次请求还在进行中。请求期间如果你继续改草稿，回写会被跳过并提示「已跳过」，不会覆盖你新打的内容。

## 润色用的提示词

完整原文在 [`index.js`](index.js) 的 `systemPrompt()`，每次调用都用同一份：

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

调用参数：`temperature 0.2`、`maxTokens 3000`、不挂工具、不带会话历史。

## 接口

浏览器与宿主之间是一条约定的 HTTP 路由，不依赖任何代码生成的 Remote 层：

```
POST /plugin/dsh-prompt-polish
content-type: application/json

{ "prompt": "…", "clarification": "可选，澄清回答" }
```

```jsonc
{ "ok": true, "kind": "variants", "variants": ["…"], "model": "provider/model" }
{ "ok": true, "kind": "questions", "questions": [{ "question": "…", "options": ["…"] }], "model": "provider/model" }
{ "ok": false, "error": { "code": "model-failed", "message": "…" } }
```

路由不对外开放：请求先经过 `ctx.connection.requestRejection()` 的浏览器会话校验，非当前页面发起的调用一律 401。

错误码：`prompt-required`、`prompt-too-long`、`clarification-too-long`、`payload-too-large`、`invalid-json`、`model-unavailable`、`model-failed`、`empty-result`、`internal-error`、`untrusted-request`。

## 限制与取舍

- **改写会替换草稿，且不保留副本。** 插件不留被替换的原文；输入框自身的撤销不保证能救回来。
- 结果以**纯文本**落回草稿，行内的引用与片段标记会被清除。
- 草稿上限 8000 字符，澄清回答上限 4000 字符。
- 每次点击都是一次**独立请求**：不进入对话记录，也不占用会话上下文。
- 只有单条改写会自动落盘；多条与反问都需要你在卡片里点一下。

## 文件结构

```
index.js           宿主侧：注册 HTTP 路由，调用 ctx.llm，解析模型 JSON
client.js          浏览器侧：输入框按钮 + 输入框下方结果卡片，按会话各自持有状态
cordis.patch.yml   bundle 补丁，插入插件行
locale/en.json     插件管理器里的标题、说明、详情图
locale/zh.json
docs/DETAIL*.md    详情页（一张功能图）
icon.svg           插件图标
```

浏览器侧不引入任何 DSH Client 包（`dsh-client-ui-primitives` 之类），控件与样式全部手写，颜色只用 `--dsw-alias-*` 主题变量，所以明暗主题一致。

## English

A DeepSeek Harness Web plugin that adds a **Polish** button to the composer. It sends the
draft to your default model, which rewrites it into one or more executable prompts. A single
rewrite replaces the draft; several are listed under the composer for you to pick. When a
missing detail would change the result, the model asks up to three questions instead, each
with pickable answers and an "Other…" choice for typing your own.

Install it as a local bundle through Plugins → Add plugin, then refresh the page. Requires a
web profile with `webServer`, `llm`, and `agentDefaultModel` mounted. The rewrite replaces the
draft and the plugin keeps no copy of what it replaced.