# 星核文本对话接入

默认网页直接访问星核开放平台，不需要部署 Worker。用户输入自己的员工 Key，目录和对话仅请求 `https://ai-tools.xingyao-mcn.cn/openapi/text/` 下的文本接口。刷新后仅记住上次选择的线路及模型标识。请勿把员工 Key 写进源码、查询参数或预置工程。

## 统一服务端模式

技术入口在 [ai-config.js](../director-studio/ai-config.js)。把 `directorEndpoint` 从空字符串改为自有 HTTPS 地址（含 `/api/director`），重新发布前端。此时网页不再显示员工 Key 输入框。

- GET 返回 `{"models":[{"route":"supplier-11","name":"线路名","model":"模型ID"}],"failed":0}`。示例值仅用于说明，正式值由星核目录决定。
- POST 接受 `{route, model, text, history, scene}`。返回 `{"command":"聚焦小林"}` 或 `{"reply":"你希望谁走过去？"}`，可带 task。模型输出由前端受限指令解析器处理，禁止任意脚本和 DOM 操作。
- [worker.mjs](worker.mjs) 是可选的 Cloudflare Workers 参考实现。按实际网页来源设置 wrangler.toml 的 SITE_ORIGIN 和 ALLOWED_MODELS 数组，每项格式为 `线路ID/模型ID`。空数组不授权任何模型。进入 server 目录后用 `npx wrangler secret put MODEL_KEY` 安全写入员工 Key，用 `npx wrangler deploy` 部署。其他后端可复用 [xinghe-text.js](../director-studio/xinghe-text.js)。
- 共享 Key 会消耗统一账户积分。示例只有来源检查、模型白名单和按 IP 限流，不能代替身份验证。正式开放前在业务网关增加用户鉴权、配额和总预算，限制直接访问 Worker。禁止记录请求密钥和完整对话。
- 只调用 routes、线路 models 和非流式 chat/completions。每次新提交生成独立 Idempotency-Key，失败不自动重试。超时后先核对平台任务记录再发送。浏览器能读取 X-Text-Task-Id 时会在对话栏显示。
- 保存或清除模型配置后，右侧栏保留本页显示的记录，下一次请求不再带上之前的对话。模型不支持的指令会提示错误，不会执行模型返回的代码。

## 验证

仓库根目录执行 `node tests/commands.mjs` 和 `node tests/director-api.mjs`。后者模拟星核响应，不消耗积分。上线前用获授权的 Key 选定线路和模型，输入「聚焦角色A」，检查画布与平台任务记录。
