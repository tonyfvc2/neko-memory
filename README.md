<div align="center">

<img src="assets/logo.png" width="112" alt="Neko Memory Logo" />

# 🐾 猫猫的记忆 · Neko Memory v2.0

**给 Google Antigravity 一份会自然淡忘、支持永驻星核、带 2D/3D 银河星图与知识图谱时间轴的纯本地长期记忆。**

**简体中文** · [English](README.en.md)

![Version](https://img.shields.io/badge/version-2.0.0-blueviolet)
![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
![SQLite Built-in](https://img.shields.io/badge/storage-local%20SQLite-6366f1)
![Bilingual UI](https://img.shields.io/badge/UI-中文%20%2F%20English-38bdf8)
![License: MIT](https://img.shields.io/badge/License-MIT-blue)

</div>

---

## ✨ 为什么选择 Neko Memory v2.0？

在 Google Antigravity 里聊得越久，上下文窗口越挤；开新对话或 `/compact` 压缩后，之前定好的偏好、项目路径、踩过的坑往往会被忘掉。

**Neko Memory（猫猫的记忆）** 是一个 **100% 本地运行、零第三方依赖、无需额外 API Key** 的原生 Antigravity 插件：

- **🌌 2D / 3D 发光银河星图 · 进阶知识图谱（v2.0 升级）**
  - **📌 永驻星核（Pin）**：核心铁律一键固定，**永不衰减、恒定 100% 鲜活**，在星图中环绕专属金青双色星核轨道光环。
  - **🔗 手动连线关系**：除自动按标签与词义连线外，支持手动连接任意两颗星辰并标注自定义关系（如「前置方案」「替代旧方案」「因果关联」），以玫金极光流光弧线呈现。
  - **🎞️ 记忆演进时间轴回放**：拖动底部时间滑块或点击播放，伴随超新星诞生脉冲光环，重温记忆星河从第 1 颗星生长至今的全过程。
  - 支持 **深空星图 / 液态玻璃 / 暖光书页** 三套主题，悬浮检索高亮与节点列表抽屉。
- **🩺 记忆健康诊断台 & 系统概览（v2.0 新增）**
  - 实时看板展示活跃记忆、永驻星核、平均鲜活度、分类占比与最常唤醒 Top 5；
  - 一键扫描 **濒临淡忘的记忆（鲜活度 < 30%）**，支持一键「全部唤醒」或批量归档；
  - 一键扫描 **高度相似 / 潜在冲突记忆对**，并排对比、一键合并去重。
- **✨「Gemini 心目中的你」专属用户画像 + 🌐 中 / 英双语 UI（v2.0 惊艳新增）**
  - 独立「✨ 画像」仪式感入口星匣：默认不常驻剧透，点击 **「✨ 看看 Gemini 心目中的你」** 触发专属 **星光汇聚揭晓动画**；
  - 告别冷冰冰的纯标签计数，基于语义与记忆故事正向提炼你的闪光特质卡（如 **📷 喜爱摄影**、**☀️ 热爱生活**、**🎨 审美细节控**、**🎬 视觉造梦师** 等），附带真实记忆印记、Gemini 暖心寄语与五维星光气质光谱；
  - 支持 **🖼️ 一键生成并保存专属画像海报（PNG）**，并在折叠抽屉内保留结构化记忆档案及 **`AGENTS.md` / Markdown 一键复制**；
  - 面板右上角支持 **`中 / EN` 一键双语切换**。
- **⚡ 多选批量操作 & 🕰️ 本地安全快照时光机（v2.0 新增）**
  - 列表支持多选批量改分类、批量加标签、批量星核固定、批量归档、**仅导出选中项**与批量删除；
  - 每次导入提交与批量删除前**自动创建本地轻量快照**，支持随时手动创建快照与一键时光倒流回滚。
- **📦 主动导出与带预览校验的导入**
  - 一键导出为 **JSON（含星核与手动星线）/ CSV（UTF-8 BOM，Excel 零乱码）/ Markdown**；
  - 支持拖拽或选择文件 → 实时解析与重复检测预览 → 可选 `跳过重复` / `覆盖更新` / `全部新增` 原子写入。
- **🔍 平时零上下文占用，按证据精准召回**
  - 不会把全部记忆塞进每轮对话，只在相关时通过中文二/三元组分词 + IDF 证据权重检索最相关的 3–5 条注入。

---

## ⏳ 按分类智能默认半衰期

| 分类 (`category`) | 说明 | 默认半衰期 | 备注 |
| :--- | :--- | :---: | :--- |
| `📌 pinned` | **永驻星核（任意分类均可一键固定）** | **∞ 永不衰减** | 恒定 100% 鲜活，带星图专属星环 |
| `preference` | 核心偏好（称呼、语言风格、习惯） | **365 天** | 重要度默认 5 |
| `decision` | 重要架构 / 方案决策 | **90 天** | 避免反复推翻既有决定 |
| `pitfall` | 踩坑记录与解决方案 | **90 天** | 防止下次踩进同一个坑 |
| `project` | 项目路径、结构与约定 | **60 天** | 跨会话无缝接手项目 |
| `fact` | 一般事实与环境信息 | **30 天** | 自然淡忘，再次召回自动唤醒 |
| `handoff` | 长对话交接摘要 | **14 天** | 适合 `/compact` 或开新对话前归档进度 |

---

## 🚀 安装与升级

### 方式一：Antigravity CLI 一键安装（推荐）

```bash
agy plugin install https://github.com/tonyfvc2/neko-memory
```

### 方式二：Windows 一键安装 / 升级（无需单独安装 Node.js）

1. 下载最新 Release 压缩包 `neko-memory-v2.0.0.zip` 并解压；
2. 双击运行 **`install.bat`**（自动检测系统 Node.js 22.5+，未安装时自动复用 Antigravity 内置 `agy-node.cmd`）；
3. 老用户覆盖升级会自动平滑迁移数据库结构，**完整保留全部已有记忆**；
4. 重启 Antigravity 或在侧边栏面板点右上角 `🔄` 即可生效。

卸载只需双击 **`uninstall.bat`**（不会删除你的本地记忆数据库）。

### 方式三：macOS / Linux 一键安装

```bash
git clone https://github.com/tonyfvc2/neko-memory.git
cd neko-memory
chmod +x install.sh && ./install.sh
```

---

## 🛠️ 提供的 MCP 工具

安装后，Antigravity Agent 会自动获得以下 7 个纯本地工具：

| 工具名 | 功能说明 |
| :--- | :--- |
| `neko_memory_recall` | 按中文/英文自然语言检索最相关的记忆（带相对时间与鲜活度） |
| `neko_memory_remember` | 写入长期记忆（自动按分类配置半衰期、合并重复项，支持 `pinned` 设为永驻星核） |
| `neko_memory_pin` | 将指定 ID 的记忆固定或取消固定为永驻星核（永不衰减） |
| `neko_memory_forget` | 软归档指定 ID 的记忆（可在星图面板中随时恢复） |
| `neko_memory_list` | 列出活跃/归档记忆与数据库统计 |
| `neko_memory_import_file` | 从本地 `.json` / `.csv` / `.md` / `.txt` 文件批量导入记忆 |
| `neko_memory_export_file` | 将全部本地长期记忆导出为 `.json` / `.csv` / `.md` 备份文件 |

### 本地预览星图面板

```bash
npm run preview:panel
# 访问 http://127.0.0.1:8789
```

---

## 🔒 隐私与数据安全

- **100% 本地运行**：不发起任何外部网络请求，不需要任何 API Key。
- **零外部依赖**：仅使用 Node.js 22.5+ / 24 内置的 `node:sqlite` 与标准库。
- **数据完全归你所有**：所有记忆与快照存储在 `~/.gemini/antigravity/neko_memory/`，随时可备份、回滚、导出或删除。

## 📄 License

[MIT](LICENSE)
