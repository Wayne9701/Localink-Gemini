# Localink for Gemini Web · macOS 0.2.0

**装在谁的 Mac，就只桥接谁的目录和已授权的 MCP。** 和 0.1.0 不同，这版不只是读三个文件工具：可复用本人现有飞书、BigQuery、GA4 等 MCP，把**逐个批准的操作**发布给 Gemini；也可在个人 Shared 里新建或更新文本文件。安装后默认只读、没有任何 provider，注册一个 provider 也不会自动开放其工具。没有命令执行、Agent 启动、删除文件、整机授权、他人账号或预装的公司数据。

### 直接转发给自己的本机 AI

> 请按 https://github.com/Wayne9701/Localink-Gemini/blob/v0.2.0/README.md 安装或升级我的 Localink for Gemini。先确认我的 Gemini 网页有 Add a custom app。只用我的独立目录、HTTPS 地址、OAuth 登录，不修改其他已有服务。然后按 EXTENDING.md 盘点我已装的飞书、BigQuery、GA4 MCP；不要重装或搬运凭据。逐个确认本人身份、工具、目录/项目/文档及费用范围，只注册我批准的操作。先在我自己的 Gemini 实际读出我临时改写的 hello.txt，再试一个已批准的业务只读样例。需要写时单独申请授权，让我在本机确认一笔试写并读回；没跑通的项目单独列出，别把发现工具说成接通。

### 1. 安装与升级

前置：自己的 Mac、Node ≥22、npm ≥10、本机终端、本人能使用 [Gemini Custom apps](https://gemini.google.com/apps)。仅能聊天的网页 AI 在连上前不能替你操作电脑。参阅 [网页资格、独立 HTTPS、OAuth 与排障](WEB-SETUP.md)。只使用有权交给 Gemini 的数据。

从 [v0.2.0 Release](https://github.com/Wayne9701/Localink-Gemini/releases/tag/v0.2.0) 下载 **Localink-Gemini-v0.2.0-macOS.zip**，解压，进入 README 同目录。不要直接执行网页返回的脚本：

```sh
shasum -a 256 -c SHA256SUMS
sh install.sh --check && sh install.sh
```

已有 **0.1.0 个人通用版**：不重装，不动其他 Localink。停止这个个人版的前台网关进程后，在新 ZIP 中运行 `sh upgrade.sh`。只换这套程序，保留 Shared、config.json，新增默认空的 provider 注册表；旧程序保留为 `app.previous`。若检测到已有备份则拒绝操作，先自行确认保存位置。初装和升级均用合成样例、临时回环端口自检，不启动常驻服务，不连接实际业务账号。

### 2. 连到自己网页里的 Gemini

跟随 [WEB-SETUP](WEB-SETUP.md) 取得独立 HTTPS 域名和 OAuth（macOS 回环服务 → 本人的 HTTPS 隧道 → Gemini；不复用他人的隧道或授权）。开新终端：

```sh
P="$HOME/.localink-gemini-personal"
node "$P/app/gateway.mjs"
```

完成隧道后另开终端 `node "$HOME/.localink-gemini-personal/app/doctor.mjs"`。在 Gemini 网页添加本人 /mcp/v1、登录授权；新对话 @ 应用：先查健康，列目录，再实际读取你刚刚亲自改过、没告诉 AI 内容的 Shared/hello.txt。三个基础工具可用不等于飞书或数据仓已接好。

### 3. 复用本机已装的飞书、BigQuery、GA4

按 [已有 MCP 接入手册](EXTENDING.md)：盘点自己已有配置 → 单个注册 → 本机发现准确工具名称与参数 → **按工具授权** → 本机受限试读 → Gemini 内再读取同一条允许的样例。无需为了这个版本重装已正常工作的 MCP。支持固定的回环 HTTP、已安装的 Node/Python stdio 入口、部分专用 macOS 原生 MCP 二进制。具体服务需已能以本人身份在本机成功调用，具有 Gemini 账号不等于有数据权限。

### 4. 可选写入，不降低读模式的权限

1. 由本人在独立身份提供方另外开启 API scope **localink:write**；在本机 config.json 内设 `"allowWriteScope": true`，只重启本个人网关。重新授权自己的 Gemini 连接，确认请求 read 与 write；不要把原读 token 当写 token。
2. 对个人 Shared 文件：`node "$HOME/.localink-gemini-personal/app/owner.mjs" workspace-writes on`。对外部 MCP：在手册中单独 grant 一个 write 工具，不会自动开放其他写操作。
3. Gemini 发起写入时只生成一个**5 分钟有效、本地一次性待确认请求**。本人在 Mac 终端 `node "$HOME/.localink-gemini-personal/app/owner.mjs" preview 请求ID` 核对工具、目的地和具体参数；同意才运行 `node "$HOME/.localink-gemini-personal/app/owner.mjs" approve 请求ID 预览指纹`，在交互终端核对并输入 APPROVE。不能由网页自批。返回 pending 不代表已经写入。原工具若另有业务确认或付费票据，仍须走原流程。
4. 让 Gemini 再读回验证。Shared 文件工具只支持根目录的 .txt/.md/.csv/.json：新建 expected=NEW；更新需填上一次读取得到的 sha256，不能盲覆盖、删除、写任意路径。不可同时用其他编辑器改同一文件。业务写失败或回执不确定，先查源，不自动重试。停止 Shared 写：同命令 `workspace-writes off`。撤销单个业务授权用 `revoke`，详见手册。

**验收边界：** 隔离自测使用真实 MCP SDK、模拟身份、两个 mock 业务服务，并非替安装者完成了真实 Google 授权或读取飞书/BQ/GA4。没有 provider 权限、电脑休眠、OAuth 过期、原 MCP 不支持相应契约或公开入口不可达时，请停在具体失败步骤。卸载前备份自己的 Shared；撤销自己的 Gemini 授权、关闭自己的专用隧道、移走个人通用版安装目录即可。升级不改旧版 tag 或其他服务。
