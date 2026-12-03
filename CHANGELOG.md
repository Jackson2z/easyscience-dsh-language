# Changelog

## 0.1.2 — 2026-12-03

- 插件自有名称统一为 esh：包名 `@easyscience/esh-language`、仓库 `easyscience-esh-language`、配置行 `esh-language`、远程服务 `eshLanguage`。
- 宿主清单字段 `dsh.bundle` / `dsh.client` 和上游 `@deepseek-ai/dsh-*` 依赖保持不变；它们属于宿主协议，不是产品名。
- 发行包改为 `easyscience-esh-language-0.1.2.tgz`。

## 0.1.1 — 2026-12-03

- 仓库转为公开，源码采用 MIT。
- 发行包不包含任何公网 API、密钥或账号；仅连接本机 `127.0.0.1` 语言服务。
- 增加 `LICENSE`、`NOTICE`，保留 DeepSeek Harness 的上游 MIT 归属。

## 0.1.0 — 2026-12-03

- 首次作为独立 GitHub 仓库维护。
- 宿主端：中文消息入模前翻译、确认、决策、助手答文回译。
- 浏览器端：确认面板、模式/决策入口、答文中文显示与英文原文切换。
- 包含 `ui-chat` 的 `conversation.chat.assistant.text` 插槽补丁（基线 `6809be4e57`）。
- 依赖本机 ScienceCome 语言服务；不发布到 npm，使用 GitHub Release 的 `.tgz`。
