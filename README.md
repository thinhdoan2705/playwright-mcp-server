# Playwright MCP Server (Render Deployment)

Triển khai [Playwright MCP](https://github.com/microsoft/playwright-mcp) lên Render.com để có URL cố định, dùng được từ Claude Desktop / Cursor / n8n / chatbot...

## Deploy lên Render

1. Push repo này lên GitHub.
2. Vào https://dashboard.render.com → **New +** → **Web Service**.
3. Connect GitHub, chọn repo này.
4. Render tự nhận diện `Dockerfile`. Chọn:
   - **Region:** Singapore
   - **Plan:** Starter ($7/tháng) — Free tier có thể thiếu RAM cho Chromium
5. Click **Create Web Service**.
6. Sau ~5 phút, bạn sẽ có URL dạng: `https://playwright-mcp-xxxx.onrender.com`

## Cấu hình Claude Desktop

Mở file `claude_desktop_config.json` và thêm:

```json
{
  "mcpServers": {
    "playwright": {
      "url": "https://playwright-mcp-xxxx.onrender.com/sse"
    }
  }
}
```

Restart Claude Desktop.

## Bảo mật

⚠️ URL này public — bất kỳ ai biết link đều dùng được. Cách bảo vệ:

- Đặt tên service khó đoán
- Hoặc thêm tầng auth bằng Cloudflare Workers / Nginx proxy riêng
- Hoặc dùng Render's **IP Allow List** (plan Pro+)

## Troubleshooting

- **Crash do hết RAM:** Nâng plan lên Standard, hoặc thêm flag `--browser-args="--single-process,--no-zygote"` vào CMD.
- **Service sleep (free tier):** Nâng lên Starter, hoặc dùng cron-job.org ping mỗi 10 phút.
