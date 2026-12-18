---
name: neko-memory
description: 管理与使用「猫猫的记忆（Neko Memory v2.0）」本地长期记忆插件：按证据检索跨会话记忆、保存重要偏好与永驻星核、体检去重、生成用户档案卡、导入导出，或打开侧边栏银河记忆星图面板。
---

# 猫猫的记忆 · Neko Memory v2.0

100% 本地 SQLite 长期记忆系统，平时零上下文占用，支持按分类智能半衰期自然淡忘与永驻星核固定。

## 可用工具（MCP）

- `neko_memory_recall`：按关键词或自然语言检索相关记忆（带相对时间与鲜活度）。
- `neko_memory_remember`：写入新记忆（自动合并高相似度重复项；支持 `pinned: true` 设为永驻星核）。
- `neko_memory_pin`：将指定 ID 的记忆固定或取消固定为「永驻星核」（永不衰减，恒定 100% 鲜活）。
- `neko_memory_forget`：软归档指定 ID 的记忆（可在面板中随时恢复）。
- `neko_memory_list`：查看记忆列表与统计信息。
- `neko_memory_import_file`：从本地 `.json` / `.csv` / `.md` / `.txt` 文件批量导入记忆。
- `neko_memory_export_file`：将全部本地记忆导出为 `.json` / `.csv` / `.md` 备份文件。

## 侧边栏面板

当用户想查看银河星图、时间轴回放、手动连线、健康体检去重、用户档案卡、批量管理、快照时光机或导入导出时，提供一键打开链接：

[猫猫的记忆面板](sidecar://neko-memory/memory_panel/)
