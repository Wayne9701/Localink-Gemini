# Localink · Gemini 网页版个人安装包（macOS，默认只读）

**这是给一台新 Mac、一个人、一个 Gemini 账号的安装入口。** 它使用公开 Localink 的文件模块，让 Gemini 网页端读取**你特意放进 `Shared` 的文件**。不会连接别人电脑或已有的 Localink / ChatGPT，不注册后台服务，不申请整机磁盘权限。装完只能查健康、列目录、读 UTF-8 文本；不写文件、不跑命令、没有 Agent、飞书或业务账号、聊天记录及其他私有数据。它不是已有使用者整套环境的镜像。

## 先发给自己的 AI

> 阅读这份 README。先帮我确认 Gemini 网页有 Add a custom app，再确认你能操作我自己的 Mac 终端。只在新建个人目录按本文安装，跑通隔离自测。使用我自己的独立 HTTPS 地址和 OAuth 身份。登录、密钥、开放公网和授权由我在官方界面操作；不要让我把密码或令牌贴进聊天。不得修改现有 Localink、ChatGPT、Gemini 或其他服务。接好后请在 Gemini 新对话里实际读取我自己改写的 hello.txt，再告诉我哪些通过、哪些未验证。

### 0 · 两个决定，先做再装

1. 打开 [Gemini Connected Apps](https://gemini.google.com/apps)（直链不通就用 Settings → Connected Apps，或 Personal Intelligence → Connected Apps）。**必须能看到 Custom apps / Add a custom app。** [Google 当前说明](https://support.google.com/gemini/answer/17209137)：美国、年满 18 岁、个人 Google 账号、History 已开，功能当前仅英文。工作/学校账号不支持。入口缺失就停在这里，不要改地区、借用账号、代开历史记录或反复安装。
2. 你是否愿意把一个**专用目录**内的文字交给 Gemini，并使用自己的公网 HTTPS 和身份提供方？不愿意就不要开放公网。只有网页聊天、没有电脑执行工具时，网页 AI 不能直接替你装；让有本机终端权限的助手做下一步，浏览器登录和同意由本人完成。不要为了安装申请全盘权限、买域名或付费套餐；如果现有资源不满足，先决定是否继续。

### 1 · 在自己的 Mac 安装（AI 可做）

需要 Node.js ≥22、npm ≥10、网络能访问 GitHub 和 npm（用 ZIP 安装不需要 Git）。将当前**已审核分支或固定提交**下载为 ZIP 并解压，或在新目录 clone。进入**本 README 与 install.sh 所在的目录**。先读安装脚本，再执行；不要把远程脚本直接管道送进 shell。

```sh
sh install.sh --check
sh install.sh
```

脚本只新建 `~/.localink-gemini-personal/`。核心源码固定为 [Localink 9dd1fcb](https://github.com/Wayne9701/Localink/commit/9dd1fcbf203f1268fd42d7c94ca46bf1454b6367). 本仓只独立保留上述提交中 5 个公开文件及其 Apache-2.0 许可证，不下载原项目或原项目 Git 历史。用锁文件安装依赖并编译，自测只使用临时目录、测试身份、临时回环端口。已有专用目录则停止，**不会覆盖**。也不从已有 Localink 查找配置、Token 或用户历史。首次建议保留终端输出最后的 PASS。只复制能分享的 UTF‑8 .txt/.md 到 `~/.localink-gemini-personal/Shared/`；先只用自带 hello.txt。不要用符号链接映射主目录、下载或整个文档盘。不要放密钥、浏览器资料、同事数据。每人独立一套，不互相复制此目录。

### 2 · 建立自己独立的 HTTPS 地址和授权（人工确认）

Google 服务器不能连接你电脑的 localhost。需要两个**各自所有**的地址：你的公网资源地址 `https://<你的专用主机>/mcp/v1`，以及你的 OAuth 签发地址 `https://<你的 Auth0 租户>/`。不要借用别人已经运行的网关、已有 ChatGPT 隧道、共用 OAuth token 或用同 hostname 只改路径冒充独立接入。下面是一条经过本地协议测试的组合；真实账号授权和网络仍要在本人电脑实测。

| 要做什么              | 由谁做、在哪里                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 获得唯一 HTTPS 主机名 | 本人选择已有且获准的带 TLS 隧道，或自己的 [Tailscale Funnel](https://tailscale.com/docs/reference/tailscale-cli/funnel)。如用 Funnel，先 `tailscale status`、`tailscale serve status`、`tailscale funnel status`，确认是本人设备、443 没有被其他服务占用；先知道设备独占的 `.ts.net` 全名。已有路由或主机不是专用的就停，不要覆盖、reset 或占别人的域名。如果需要管理员放行或产生费用，由本人决定。                                                                                                                                                                                     |
| 新建专用 API          | Auth0 Dashboard → Applications → APIs → Create。Identifier = **本人完整资源 URL，包括 /mcp/v1**。签名 RS256、Token 生命周期 300 秒，在 Permissions 只建 `localink:read`。使用 Auth0 默认 Access Token Profile（含 `azp`）；在本人专用租户按 [Auth0 的 MCP 设置](https://support.auth0.com/center/s/article/mcp-audience-error-with-auth0) 开启 Resource Parameter Compatibility Profile，让 Google 的 resource 对应此 API；如果 Google 不发送 resource，仅在本人独立租户把此 API 设为 Default Audience，不能改团队共用租户。不要另开动态注册、客户端凭证或密码授权，亦不要用 ID Token。 |
| 创建独立客户端和用户  | Applications → Create Application → Regular Web Application。使用 Authorization Code + S256 PKCE；需要持续连接可单独配置有到期和轮换的 refresh token。限定只让本人登录，关闭公开注册，不放开所有组织用户。User Management → Users 取自己的完整 User ID 作为 ownerSubject，客户端 Client ID 留作后用。Client Secret 仅本人填 Gemini 的高级设置，不写本地配置，不发给 AI。                                                                                                                                                                                                                |
| 配置本机              | 修改 `~/.localink-gemini-personal/config.json` 四项：resource、issuer（末尾 /）、clientId、ownerSubject。默认端口 47631 已占用则先改**本安装**的端口，不停用别人服务。issuer 必须是本租户的 HTTPS 根地址，JWKS 来自该域同源的 `.well-known/jwks.json`。两个 scope/身份不一致时会拒绝，不要改代码关闭校验。                                                                                                                                                                                                                                                                              |
| 启动并转发            | 单独终端：`node "$HOME/.localink-gemini-personal/app/gateway.mjs"`，只监听 127.0.0.1。确认是专用主机、本人允许公开连接后，若用 Funnel，在另一个终端以前台方式 `tailscale funnel --https=443 http://127.0.0.1:47631`（如修改了端口则替换）。只暴露这个**需要 OAuth**的网关，不暴露 Core、其他本地端口或任意目录。Funnel 本人按提示批准。其他隧道请建立相同的独立 HTTPS → loopback 映射。                                                                                                                                                                                                 |
| Gemini 登录           | 网页 Custom apps 中输入 resource，Advanced features 填本人新建的 Client ID / Secret（仅官方界面），允许的回调从本次界面/授权请求复制，确认是 [Google 官方回调域](https://developers.google.com/connected-apps/mcp/oauth)后**精确**加入 Auth0 Allowed Callback URLs，不使用通配符。再点 Next，用本人对应的身份登录，核对只请求 `localink:read`。                                                                                                                                                                                                                                         |

**安全自检：** 在公网转发开启后，跑 `node "$HOME/.localink-gemini-personal/app/doctor.mjs"`。它只核对你写入的独立资源/issuer、公开元数据、无凭证请求是否返回 401 和 OAuth 发现，不请求 token。某些身份提供方的 discovery 不符合 [Google 发现规则](https://developers.google.com/connected-apps/mcp/oauth)也会导致 Gemini 仍无法连接；不要把本地 PASS 当作 Google 登录成功。

### 3 · 真正验收：你的 Gemini 能读你的测试文件

1. **本人**用编辑器更改 `Shared/hello.txt`，写一个别人不知道的无敏感短句，不把短句告诉 AI。
2. 新建 Gemini 对话，从 `@` 选刚注册的 Localink 应用，问：“先调用健康检查，再列出 Shared，然后用工具读取 hello.txt，原样复述第一行。没有实际调用就告诉我。”
3. 看到实际工具调用且短句一致才算通过。没有看到写文件/运行命令等工具是正确的。换一个 Google 账号也不能靠安装包拿到你的身份凭据。完成后只放入你想让 Gemini 读取的资料。

**常见卡点**

- 没有 Custom apps：先核对第 0 步，不要折腾网络。
- 状态显示回环启动但外网不可达：检查隧道/电脑休眠/防火墙/HTTPS 主机名、转发是否指向你的端口；公网元数据页面不应被额外登录页拦住。不要改成裸公网监听。
- 401：未带 token 是预期；已登录仍 401，核对发行方末尾斜杠、API identifier 完整路径、Token profile、过期时间、授权范围、Client ID、本人 User ID。不要把原始 token 发给同事或 AI。
- 第 1 次成功，第 2 次失败：区分 Mac 休眠/关闭前台进程与授权刷新失败，核对本人 OAuth 客户端 refresh token 设置。
- 连接成功但工具没用：另开新对话手动 `@`。不要删其他已连接应用。读不到文件时核对是不是在本人的 Shared 内、普通 UTF-8 文件、小于 32 KiB，且路径没有隐藏目录、符号链接。
- 想接飞书、业务数据、写文件或其他工具：**本版默认没有**。自有 MCP/provider 的独立接入计划及安全验收见 [扩展指南](EXTENDING.md)，其中模板不会被本程序加载。先用 3 步验证真实需求；需要时另行给该人接本人账号、最小目录与权限，不要导入别人配置。

### 停用、升级、卸载

前台运行，不会随 Mac 开机自动启动；两个终端 Ctrl-C 即可停止。在 Gemini 设置里断开/移除**此应用**，Auth0 撤销该应用的授权和 refresh token。若之前开启了独立隧道路由，仅去掉本安装的那个路由，不 reset 全局。卸载只需备份自己的 Shared，然后用 Finder 移走或删除 `~/.localink-gemini-personal`；不要删除 `~/.localink` 或其他账户目录。升级前先关本实例并将个人专用目录整目录改名保留备份；在新审核的发布上重新运行安装，再只迁移本人已核对的配置和 Shared，复测后再决定是否删除备份。无需迁移 npm 缓存和凭据。

**资料：** [Gemini 自定义应用](https://support.google.com/gemini/answer/17209137) · [Google 的 MCP OAuth 说明](https://developers.google.com/connected-apps/mcp/oauth) · [Auth0 访问令牌](https://auth0.com/docs/secure/tokens/access-tokens/validate-access-tokens) · [Tailscale Funnel](https://tailscale.com/docs/reference/tailscale-cli/funnel)。
