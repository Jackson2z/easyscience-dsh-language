# @easyscience/esh-language

EasyScience 的 ScienceCome 语言边界插件，作为 es-harness 的 profile bundle 安装。

- 宿主端：在 `agent/pre-step` 阶段把中文用户消息翻译成英文，提供 `eshLanguage` 远程服务（翻译、确认、决策、答文显示翻译）。
- 浏览器端：确认面板、「译·自动/确认」与「认知 · 领域」入口、助手答文的中文显示与英文原文切换。
- 模型调用仍走本机 ScienceCome 语言服务；凭证不出 PostgreSQL。

## 依赖

| 依赖 | 说明 |
|---|---|
| es-harness | 需要带 `conversation.chat.assistant.text` 链式插槽的 fork；补丁见 `patches/ui-chat-assistant-text-slot.patch`，基线 `6809be4e57`。stock DSH 没有这个插槽，答文中文显示不会生效。 |
| ScienceCome 语言服务 | 本机回环 `http://127.0.0.1:18088`，由 `pg translation serve` 启动；插件只发 HTTP 请求，不保存凭据。 |
| Node.js | `>=24.9`。 |

## 安装

### 发行包

从 [GitHub Releases](https://github.com/Jackson2z/easyscience-esh-language/releases) 下载 `easyscience-esh-language-0.1.2.tgz`，然后：

```sh
dsh plugin --profile web add /absolute/path/easyscience-esh-language-0.1.2.tgz
```

仓库公开，源码 MIT。仓库和发行包不包含公网 API、密钥或账号；插件只连接本机 `127.0.0.1` 的语言服务。

### 开发安装

```sh
git clone https://github.com/Jackson2z/easyscience-esh-language.git
cd easyscience-esh-language
node scripts/link-harness.mjs      # 默认 ../../../es-harness，可用 ES_HARNESS_DIR 覆盖
npm install
npm run build
dsh plugin --profile web add "link:$PWD"
```

`dsh plugin` 会把包写进当前 profile；宿主改动需要重启应用，客户端包改动在页面重载后生效。

> 命名：产品名统一为 **esh / es-harness**；插件自有包名、仓库名、配置行和服务名都已改为 esh。`dsh plugin` 是当前宿主 CLI 命令名，`dsh.bundle` / `dsh.client` 是宿主清单字段，`@deepseek-ai/dsh-*` 是上游依赖；它们属于宿主协议，等 esh 宿主协议迁移时再统一改名。

## 配置

在 profile 的 `cordis.patch.yml` 加入：

```yaml
- insert:
    - id: esh-language
      name: '@easyscience/esh-language'
      config:
        serviceUrl: http://127.0.0.1:18088
        defaultMode: auto
        reviewTimeoutMs: 600000
        # decision: false   # 关闭逐条 catalog 判定的模型调用
```

`serviceUrl` 是本机回环地址，不要改成公网地址。运行者负责启动语言服务。

## 应用 ui-chat 插槽补丁

仓库里的补丁只包含 `ui-chat` 的插槽声明和渲染链，不含无关改动：

```sh
git -C /path/to/es-harness apply /path/to/easyscience-esh-language/patches/ui-chat-assistant-text-slot.patch
```

补丁基于 `es-harness` 的 `6809be4e57`；如果 fork 已经包含该插槽，跳过这一步。补丁不会替换原生 Markdown，未命中时仍走原生渲染。

## 检查

```sh
npm run check            # check-host + check-client，使用假语言服务/假 RPC
```

UI 检查是开发期工具，需要自行提供 Playwright：

```sh
PLAYWRIGHT=/path/to/playwright/index.mjs \
PLAYWRIGHT_CHROMIUM=/path/to/chrome-headless-shell \
node check-ui-answer.mjs
```

`PLAYWRIGHT` 指向 Playwright 的 ESM 入口；`PLAYWRIGHT_CHROMIUM` 指向 Chromium/headless shell。未设置时默认使用已安装的 `playwright` 包和它自带的可执行文件。

## 目录

```text
src/index.ts             宿主端：pre-step、远程服务
src/client/index.ts      浏览器端：面板、入口、答文显示
lib/                     构建产物（随包发布）
cordis.patch.yml         bundle 插入行
patches/                 harness fork 所需的 ui-chat 插槽补丁
scripts/link-harness.mjs 开发期链接 es-harness 包
check-*.mjs              离线检查
```

## 版本

当前 `0.1.1`。仓库只维护源码和构建产物；发布走 GitHub Release，不发布到 npm。升级时更新 `package.json`、打 tag、附上新的 `.tgz` 和校验值。

## 许可

插件源码采用 MIT，见 `LICENSE`。`patches/ui-chat-assistant-text-slot.patch` 派生自 MIT 许可的 DeepSeek Harness；上游版权与许可见 `NOTICE`。
