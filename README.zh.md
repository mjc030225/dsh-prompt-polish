[English](README.md) | 中文

# dsh-prompt-polish

一个 DeepSeek Harness（DSH）Web 插件：在输入框的工具行里加一枚「润色」按钮，用**你自己设置的默认模型**把草稿改写成更可执行的提示词——一条就替换，多条让你挑，缺信息就反问你，而且**给的是现成选项，不是空白输入框**。

## 演示

![输入框控制行里的「润色」按钮](docs/screenshots/button.png)

一条改写就替换草稿；两条以上会列出来，点一条使用：

![输入框下方的三条候选，各带两行预览](docs/screenshots/variants.png)

猜错会改变结果时，改成反问你——给可点的选项，最后一项「其他…」才弹出输入框：

![两个问题，每题若干选项和一个「其他…」](docs/screenshots/questions.png)

深色主题下同一张卡片，用的还是宿主提供的那套 token：

![深色主题下的选项卡卡片](docs/screenshots/questions-dark.png)

这些是按插件自身布局与主题变量渲染出的界面预览，不是运行中的会话截图。真正的按钮渲染在 DSH 输入框里，跟随宿主的主题与语言设置。

## 它做什么

| 模型返回 | 你看到什么 |
| --- | --- |
| 1 条改写 | 就地替换草稿，按钮短暂显示「已润色」 |
| 2–3 条改写 | 输入框下方列出候选（两行预览），点一条换进草稿 |
| 需要澄清 | 卡片里列出最多三个问题，互斥选项 +「其他…」，「其他」才弹出输入框 |

除了这三种结果：

- **只改选中** — 选中草稿的一段再点润色，只改写那一段，其余原样保留。
- **还原** — 改写后按钮翻成「还原」，一键把上一版草稿放回去；同一份也在「选项」面板的历史里。
- **选项面板** — 按钮旁的 `▾` 打开改写力度（轻改／标准／重写）和最近五条结果，任选一条取回。
- **快捷键** — `Cmd/Ctrl + Shift + P` 与点按钮等效。
- **引用芯片会保留** — 行内引用在改写结果里重新定位；模型弄丢的会被明确报告，而不是悄悄错位。
- **截断会提示** — 撞到输出上限时会警告改写可能被截断。

反问时你的选择附在原始想法后面重发，原文一个字不改：

```
Original idea:
给我这个 dsh 插件做个页面

Additional detail from the user:
- 演示页要覆盖到什么程度？ → 每种状态一页
- 用什么技术栈？ → 纯 HTML + CSS
```

## 从插件索引安装

DSH 没有集中的插件商店：一份插件索引就是一个 JSON 文件，放在任意静态托管上，用户自己填 URL 添加。本仓库自带这份索引，所以它的上架方式和任何第三方 bundle 一样。

1. 打开 **Plugins** → **More** → **Experimental plugins**，开启 **Custom plugin indexes**。页面会多出一个 **Discover** 标签。
2. 在 **Discover** 里选 **Add index source**，粘贴：

   ```
   https://raw.githubusercontent.com/mjc030225/dsh-prompt-polish/main/index.json
   ```

3. 找到 **Prompt polish**，打开卡片，安装 1.0.0。

索引里列的是 npm 上的 `@mjc030225/dsh-prompt-polish`，所以安装前仍会走正常的兼容性与源校验。仓库里的 [`index.json`](index.json) 就是发布出去的那份文件；只有你 fork 后另发，才需要改它。

## 安装

插件是本地目录形式的 bundle，挑一种顺手的：

**命令行** — `dsh plugin` 把参数原样转发给 profile 目录里的 pnpm，所以它负责的是**装包**：

```bash
# 本地检出
dsh plugin --profile web add /绝对路径/dsh-prompt-polish

# 或直接从本仓库装（公开仓库可用；私有仓库请用 git+ssh 地址）
dsh plugin --profile web add github:mjc030225/dsh-prompt-polish
```

装包不等于启用：profile 实际组合的是 `package.json` 里 `dsh.profile.bundles` 列出的包。所以装完之后还要在界面 **Plugins** 里打开，或者干脆走下面的一步到位。

**界面** — Plugins → Add plugin，选这个目录或粘贴仓库地址。

**交给 agent** — 让 DSH agent 执行 `plugin_manager` 的 `install_bundle`，`target` 指向本目录绝对路径或仓库。它会**同时**装包并写进 `dsh.profile.bundles`。

装完**刷新页面**，客户端模块每个页面只加载一次。

运行前提：web profile，且挂载了 `webServer`（HTTP 载体）、`llm`（模型服务）、`agentDefaultModel`（默认模型）。缺服务时会给出可读的错误码，不会静默失败。

## 使用

1. 在输入框里写下想法，半句话也行。
2. 点工具行里的「润色」。
3. 按上表处理结果。

输入框为空、消息正在发送、上一次请求还没结束时，按钮禁用并在悬停提示里说明原因。请求期间如果你继续改草稿，回写会被跳过并显示「已跳过」，不会覆盖新打的字。

## 配置

所有选项都是可选的；不配也能用，默认跟随设置里的默认模型。需要调整就在 `cordis.patch.yml` 的 bundle 行上覆盖：

```yaml
- id: prompt-polish
  config:
    strength: bold            # conservative | standard | bold
    maxVariants: 3            # 最多返回几条改写（上限 5）
    temperature: 0.2
    maxTokens: 3000
    provider: openrouter      # 指定路由，而不是跟随默认模型
    model: deepseek/deepseek-v4-flash-0731
    timeoutMs: 90000
    context: true             # 读取本会话最近几轮，用于消解指代
    contextMessages: 1        # 保留几轮上下文
    instruction: 一律用中文回答。
```

| 选项 | 默认 | 含义 |
| --- | --- | --- |
| `strength` | `standard` | 改写可以偏离原措辞的程度；按钮的「选项」面板可单次覆盖。 |
| `maxVariants` | `3` | 返回改写的条数上限，超过 5 按 5 算。 |
| `temperature` | `0.2` | 越低越贴近原文。 |
| `maxTokens` | `3000` | 输出上限；撞到上限会给出截断提示。 |
| `provider`、`model` | 未设 | 指定路由。两个都写，或都不写以跟随默认模型。 |
| `timeoutMs` | `90000` | 单次请求的协作式预算。 |
| `context` | `true` | 读取本会话最近几轮，让改写能消解指代和没说完的话。上下文只用于理解，不会被改写或抄进去。 |
| `contextMessages` | `1` | 保留多少条上下文消息（上限 20）。默认为 1，即只带最后一条——通常就是你这段草稿要接着说的那句回复。 |
| `instruction` | 未设 | 追加到系统提示词的额外指令。 |

## 润色用的提示词

完整原文在 [`index.js`](index.js) 的 `systemPrompt()`：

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

浏览器与宿主之间一条约定的 HTTP 路由，不依赖代码生成的 Remote 层：

```
POST /plugin/dsh-prompt-polish
content-type: application/json

{ "prompt": "…", "clarification": "可选的澄清回答" }
```

```jsonc
{ "ok": true, "kind": "variants", "variants": ["…"], "model": "provider/model" }
{ "ok": true, "kind": "questions", "questions": [{ "question": "…", "options": ["…"] }], "model": "provider/model" }
{ "ok": false, "error": { "code": "model-failed", "message": "…" } }
```

路由不对外开放：每个请求先经 `ctx.connection.requestRejection()` 校验浏览器会话，非当前页面发起的调用一律 401。

错误码：`prompt-required`、`prompt-too-long`、`clarification-too-long`、`payload-too-large`、`invalid-json`、`model-unavailable`、`model-failed`、`empty-result`、`internal-error`、`untrusted-request`。

## 回复的容错

提示词要求模型只返回一个 JSON 对象，且不许同时给 `variants` 和 `questions`。它并不总是听话，所以宿主会容忍实际出现的几种形态：

- **一次返回多个对象**：逐个扫描后合并，重复项去掉；问题优先于候选，因为一旦你回答了，那批候选就过期了。
- **JSON 被正文或代码围栏包住**：照样能提取。
- **看着像 JSON 但解析失败**：报 `unparseable-reply`，而不是把原文写进你的草稿。
- **纯文本**：仍当作一条改写接受。
- 浏览器在写回前还会再拦一道：带 `"variants"` 或 `"questions"` 键的候选不会进入输入框。

## 限制与取舍

- **改写会替换草稿，且不保留副本。** 插件不存被替换的原文；输入框自身的撤销不保证能救回来。
- 结果以**纯文本**落回，行内的引用与片段标记会被清除。
- 草稿上限 8000 字符，澄清回答上限 4000 字符。
- 每次点击都是**独立请求**：不进入对话记录，也不占用会话上下文。
- 只有单条改写会自动落盘；多条与反问都需要在卡片里点一下。
- 模型若无视 JSON 约定，原文会作为单条改写返回，而不是让这次请求失败。

## 文件结构

```
index.js           宿主：注册 HTTP 路由、调用 ctx.llm、解析模型 JSON
client.js          浏览器：输入框按钮 + 结果卡片，按会话各自持有状态
cordis.patch.yml   bundle 补丁，插入插件行
locale/en.json     插件管理器里的标题、说明、详情图
locale/zh.json
docs/DETAIL*.md    插件详情页（一张功能图）
docs/screenshots   上面那些预览图
icon.svg           插件图标
```

浏览器侧注册在 `conversation.input.right` 与 `conversation.composer.dock`，控件全部手写，不引入任何 DSH Client 包，颜色只用 `--dsw-alias-*` 主题变量，明暗主题都一致。

## 许可

[MIT](LICENSE)