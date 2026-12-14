# inline-brief-skill

**把证据变成离线可用的交互式图文与可视化选型 HTML——默认原生内联适配 T3 Code（`html_render`），加 `--standalone` 即可带内置深浅色主题在 Claude Code、Codex、Cursor 或任意浏览器直接打开。** 零依赖编译器：只需写约 60 行语义化 `<ib-*>` 标签，就能得到一个自包含 HTML，包含 KPI 条、折线趋势图、自动布线流程图、泳道对比、分步播放器，以及可直接点选并一键复制结果的可视化确认面板（`<ib-picker>`），并且已通过沙箱与离线合同静态校验。

> Unofficial community skill for T3 Code's `html_render` and standalone browser briefs. Not affiliated with or endorsed by T3 Tools Inc.
> （非官方社区 Skill，与 T3 Tools Inc. 无隶属或背书关系。）

[English](README.md) · [**WebMCP 5 秒在线演示**](https://jieyuexing.github.io/inline-brief-skill/webmcp-demo.html) · [Skill](skills/inline-brief/SKILL.md) · [组件参考](skills/inline-brief/references/components.md) · [`html_render` 合同](skills/inline-brief/references/t3-contract.md)

![光标在 T3 Code 线程里操作 <ib-picker> 选型板：按分组筛选、心仪一张卡并排除另一张、打开放大弹窗切到下一项、输入简短备注，最后复制汇总并弹出已全选的纯文本兜底框](docs/images/picker-demo.webp)

<sub>由编译后的 [`visual-direction-picker.html`](examples/visual-direction-picker.html) 在无头 Chromium 中实录：注入 T3 自己的主题变量并模拟沙箱剪贴板，每次点击都是真实鼠标事件（`scripts/record-demos.py`）。</sub>

## 直接交给你的 Agent

把下面这段贴进 T3 Code 对话（或任何能执行 shell 的 Agent 会话）：

```text
请从 https://github.com/jieyuexing/inline-brief-skill 安装 inline-brief skill：
克隆仓库，把 skills/inline-brief 复制到当前项目的 skill 目录
（Claude Code 用 .claude/skills/，Codex 与 Antigravity 用 .agents/skills/），
读完 skills/inline-brief/SKILL.md 后，用它为「<你的主题>」生成一张
交互式图文简报（T3 Code 用默认模式走 html_render，其他 Agent 加 --standalone 供浏览器直开）。
```

## 为什么需要它

让大模型直接手写内联预览用的 HTML/SVG，常见翻车点相同：`100vh` 触发 iframe 反复缩放、写死色值与主题冲突、网页字体或 CDN 脚本在代理环境下加载失败、手算 SVG 坐标导致重叠。`inline-brief` 把这些都下沉到编译器：

- **语义 DSL**：Agent 只写节点、连线、数据点、柱条与真实数据，样式、SVG 布线与交互脚本由编译器生成。
- **静态合同门禁**：六类 `html_render` 违规会带行号直接编译失败（见 [静态门禁](#静态门禁)）。
- **一份源码，两种产物**：默认模式只用 T3 的 CSS 变量（`--card`、`--border`、`--chart-1`、`--info` 等），自动跟随 T3 亮色、暗色与自定义主题；加 `--standalone`（可选 `--theme auto|dark|light`）自动带入响应式居中外壳、`prefers-color-scheme` 深浅色变量和右上角一键切换按钮，适合 Claude Code / Codex / Cursor 或离线分享。
- **零依赖**：单个 Node >= 20 ES 模块，无需安装，无需联网，产物不含任何外链或外部嵌入（仅放行 `data:` 与页内 `#id`）。

![inline-brief-skill：约 55 行语义化 DSL 编译为 T3 Code 原生主题交互图文](docs/images/hero-pipeline.png)

## 示例

![光标用 <ib-stepper> 的下一步与播放逐步推进，流程图节点、回退连线与泳道步骤同步高亮；悬停 Postgres 节点跨图点亮对应泳道步骤；随后 T3 主题从暗色切到亮色，页面随之变化](docs/images/stepper-flow-demo.webp)

<sub>[`cache-read-path.html`](examples/cache-read-path.html)：步进器同时驱动流程图与泳道，悬停任一节点会在所有图里高亮同一个键，切换主题只是替换宿主注入的 CSS 变量。</sub>

![同一份编译产物在暗色 728px、亮色 728px 与手机 390px 下的原生主题自适应](docs/images/themes-qa.png)

| 页面 | 组件 | 源码 |
| --- | --- | --- |
| [`visual-direction-picker.html`](examples/visual-direction-picker.html) | 交互式 `<ib-picker>` 选型板（本地 PNG 编译期内联 + 主题原生 SVG 线框、分组筛选、★ 心仪 / ✕ 排除、一键复制挑选结果）＋联动柱图 | [`.src.html`](examples/visual-direction-picker.src.html) |
| [`arena-blind-comparison.html`](examples/arena-blind-comparison.html) | `<ib-picker mode="arena">` 盲选成对比较：2 个题目 × 3 种做法（内联 SVG 示意图），随机配对、只标 A / B，快捷键 `1` `2` `T` `B` `S` `U`，原因标签与评论，复制出胜率表和原始 JSON 投票 | [`.src.html`](examples/arena-blind-comparison.src.html) |
| [`cache-read-path.html`](examples/cache-read-path.html) | KPI、带回退连线的流程图、与流程图联动的步进器、冷/热读泳道、延迟柱图 | [`.src.html`](examples/cache-read-path.src.html) |
| [`repo-health-audit.html`](examples/repo-health-audit.html) | KPI、带里程碑标注的趋势图、因果闭环流程图、模块体量柱图、折叠的方法说明 | [`.src.html`](examples/repo-health-audit.src.html) |

示例中的全部数字与插图均为原创演示样例。

## 安装

```bash
npx skills add jieyuexing/inline-brief-skill
```

这条命令使用 [`npx skills`](https://github.com/vercel-labs/skills) CLI，会把 `skills/inline-brief/` 装到 Claude Code、Codex、Cursor、Gemini CLI、OpenCode 等 Agent。装完新开一个 Agent 会话即可。无需其他依赖，编译器零依赖（Node >= 20）。

<details>
<summary>Claude Code 插件</summary>

```
/plugin marketplace add jieyuexing/inline-brief-skill
/plugin install inline-brief-skill@inline-brief-skill
```

</details>

<details>
<summary>手动复制 Skill</summary>

把 `skills/inline-brief/` 复制到你的 Agent 读取的 skill 目录，或克隆后建立软链接。在 T3 Code 下各提供方读取各自目录：

| Agent（在 T3 Code 中运行） | 项目级 | 用户级 |
| --- | --- | --- |
| Claude Code | `.claude/skills/inline-brief/` | `~/.claude/skills/inline-brief/` |
| Codex | `.agents/skills/inline-brief/` | `~/.codex/skills/inline-brief/`（部分版本读 `~/.agents/skills/`） |
| Antigravity | `.agents/skills/inline-brief/`（旧版 `.agent/skills/`） | `~/.gemini/antigravity/skills/inline-brief/`（CLI 另读 `~/.gemini/config/skills/`） |

```bash
git clone https://github.com/jieyuexing/inline-brief-skill.git
mkdir -p .claude/skills && cp -R inline-brief-skill/skills/inline-brief .claude/skills/   # Claude Code
mkdir -p .agents/skills && cp -R inline-brief-skill/skills/inline-brief .agents/skills/   # Codex / Antigravity
```

</details>

仓库同时带有 [Agent Plugins 1.0](https://agent-plugins.org) 规范的 `plugin.json`。各 Agent 版本的 skill 路径可能变化，若未被发现请查阅对应文档。

## DSL 速览

![7 类语义图元与 6 道编译期沙箱门禁总览](docs/images/components-gates.png)

| 标签 | 用途 |
| --- | --- |
| `<ib-kpis>` / `<ib-kpi>` | 指标条，2 到 4 张卡片 |
| `<ib-trend>` / `<ib-point>` | 折线面积趋势图，含坐标轴、数值标注与 `mark` 里程碑虚线 |
| `<ib-bars>` / `<ib-bar>` | 零基线对比柱条，支持单位 |
| `<ib-flow>` / `<ib-node>` / `<ib-edge>` | 网格定位、自动布线的流程图，支持带标签连线与回退连线 |
| `<ib-lanes>` / `<ib-lane>` / `<ib-step>` | 顺序泳道，步骤类型 `action`、`gate`、`break` |
| `<ib-stepper>` / `<ib-stage>` | 分步播放器，按 `focus` 键联动高亮 |
| `<ib-picker>` / `<ib-option>` / `<ib-preview>` | 可视化筛选与逐项批量审批面板（`triage` / `multi` / `single` / `review`：通过/需改/删掉三态、多行批注、可选全局总评、结构化 Markdown 审批单复制；`arena`：盲选成对比较，只标 A / B，快捷键判定、原因标签、各做法胜率与原始投票 JSON），自动分组过滤、点击放大左右对比、带总体积预算的本地图片内联、沙箱纯文本兜底 |
| `<ib-figure>` | 通栏纯阅读大图组件（支持本地图片编译期内联或 `<ib-preview>` 内联 SVG，无按钮/输入框，兼容原生大图查看） |
| `<ib-section>` | 面向长文通读的专题纵向分节容器（`title` 必填、可选 `id`/`sub`/`badge`/`tone`，支持嵌套 `<ib-*>` 与横向滚动表格/代码块） |
| `<ib-grid>`、`<ib-details>` | 双栏容器、折叠参考块 |

`<ib-trend>` 示例：

```html
<ib-trend title="每周合并 PR" unit="PRs" caption="v1.0 发布后吞吐明显抬升。">
  <ib-point label="08-04" value="6" />
  <ib-point label="09-01" value="14" mark="v1.0 发布" tone="info" />
  <ib-point label="10-20" value="31" />
</ib-trend>
```

完整属性见 [`components.md`](skills/inline-brief/references/components.md)。

## 静态门禁

`compile.mjs` 遇到以下情况会输出 `ERROR line N: ...` 并以非零码退出：

1. CSS 上下文（`<style>` 与 `style=`）中的 `vh` / `dvh` / `svh` / `lvh` 单位
2. 作用于 `html`、`body` 或 `:root` 选择器的 `height: 100%`
3. 零外链（Skill 自加的离线/代理安全规定，宿主自身允许远程 URL）：URL 属性（`src`、`href`、`srcset`、`poster`、`data`、`action`、`formaction`、`xlink:href`，含无引号）中的 `http(s)://` 或 `//`，CSS `@import` / `url()`（含行内 `style=`），`<iframe>`/`<object>`/`<embed>`，以及 `<script>` 中的 `fetch(`、`XMLHttpRequest`、`import(` 和字符串外链（`data:` 与 `#id` 放行）
4. `<style>`、行内 `style=` 或 SVG `fill`/`stroke`/`stop-color` 中写死的色值（`#hex`、`rgb()`、`hsl()`、`oklch()`、命名色）
5. 缺少 `viewBox` 的原生 `<svg>`
6. 非法 DSL 结构与图表数据：未知或错位 `<ib-*>` 标签、`<ib-page>` 外非空内容、空值/非数字、`max` 小于最大值、未知 `tone`/`kind`/`curve`、流程图同格碰撞或列数溢出、空 `<ib-lane>`、悬空连线、重复节点 id、流程图或趋势图缺少 `caption`、趋势点少于 2 个

连线标签超出间距、趋势图里程碑文字可能重叠、悬空 `focus` 键时给出警告。

## 本地使用与验证

```bash
# 编译为 T3 Code html_render 内联页（默认在源文件旁写出 .html）
node skills/inline-brief/scripts/compile.mjs examples/cache-read-path.src.html

# 编译为独立浏览器页面（自动跟随系统深浅色，带右上角主题切换）
node skills/inline-brief/scripts/compile.mjs examples/cache-read-path.src.html cache-standalone.html --standalone
node skills/inline-brief/scripts/compile.mjs examples/cache-read-path.src.html cache-dark.html --standalone --theme dark

# 按 W3C document.modelContext 注册 <ib-picker> 读写工具（含人类优先锁；不含演示面板或外链）
node skills/inline-brief/scripts/compile.mjs docs/webmcp-demo.src.html picker-webmcp.html --standalone --webmcp

# 构建 5 秒交互演示页（仅在 docs/webmcp-demo.html 外壳附加同签名本地 shim 与右侧模拟 Agent 工具台）
npm run build:webmcp-demo

# 只校验，不写文件
node skills/inline-brief/scripts/compile.mjs examples/cache-read-path.src.html --check

# 测试（Node >= 20，无需安装依赖）
node --test test/*.test.mjs

# 可选的浏览器检查（需 Python Playwright + Chromium；录动图另需 Pillow）
python3 scripts/smoke-browser.py                 # T3 主题框架下暗色/亮色 728px 与暗色 390px
python3 scripts/smoke-browser.py --standalone --examples /path/to/standalone-dir
python3 scripts/smoke-webmcp.py                  # 纯 --webmcp 宿主测试 + docs/webmcp-demo.html 端到端走查
python3 scripts/record-demos.py                  # 重录 docs/images/*-demo.webp
```

在 T3 Code 中，Agent 随后用 `html_preview` 做三态预览（暗色 728px、亮色 728px、暗色 390px），确认 `consoleMessages` 为空，再用编译产物调用 `html_render`。详见 [`SKILL.md`](skills/inline-brief/SKILL.md)。

## 许可证

[MIT](LICENSE)
