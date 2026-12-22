# 连接每个人自己的 MCP（可选，默认不开）

首装 3 个工具是真实 Localink 公开文件模块，本应用没有通用 provider 转发或隐藏的开关。需要业务数据时，优先在 Gemini Connected Apps **单独添加**经过组织批准的官方/自托管 MCP 地址，用**自己的账号**登录，仅选择只读所需权限，这与文件应用是两条独立连接。没有对方提供的 Google 兼容 OAuth/HTTPS MCP 地址，则不能只粘贴飞书文档 URL，也不要尝试让 AI 复制团队成员的服务和凭据。

若要开发聚合 provider（不是首装的必要步骤）：

1. 由本人/组织管理员确认允许将哪些资料交给个人 Gemini。开一个独立开发 checkout 和专用测试目录；保持原应用不变，不连接生产业务测试。
2. 为本人或组织批准的应用注册独立 OAuth 客户端，以本人授权的 API scope、空间/文档白名单起步。产品数据、OAuth client secret、token、私网 URL 仅存在部署者自选安全储存中，不进 git 或聊天；采用官方 SDK。
3. 明确列出要公开的**每一个**只读工具，固定其 schemas 和转发的字段、对象/目录限制、超时、响应上限。不能暴露“任意 HTTP 请求”、通用命令、任意注册/调用其他工具、自动审批或代理启动。新增写入需单独的授权、scope、操作确认和测试，不得继承只读通道。
4. 使用测试资料确认：未授权/不同用户拒绝，能读获批样例，不能跨用户/跨空间，不包含 token 或堆栈输出。只有在本人 Gemini 中真正读到新写的样例才算接好。先暂停旧试验实例再测试新实例；回滚只影响自己的扩展。

给本机 AI 的最小需求模板（**不是运行配置**，不含任何 secret）：

```json
{
  "mode": "design-only",
  "provider": "my-approved-provider",
  "identity": "interactive-per-user",
  "read_only_tools": ["get_one_approved_document"],
  "allowed_objects": ["sample-document-only"],
  "output_limit_bytes": 8192,
  "requires_owner_and_admin_review": true
}
```

目前没有默认注册飞书、广告、数据分析或聊天历史 provider；安装本应用不会让任何人继承其他账号或权限。
