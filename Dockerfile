# Sử dụng image chính thức của Playwright (đã có sẵn Chromium + tất cả dependencies)
FROM mcr.microsoft.com/playwright:v1.48.0-jammy

# Set working directory
WORKDIR /app

# Cài Playwright MCP
RUN npm install -g @playwright/mcp@latest

# Render sẽ inject biến PORT, mặc định fallback 8931
ENV PORT=8931
EXPOSE 8931

# Chạy Playwright MCP ở chế độ headless, lắng nghe trên 0.0.0.0
# Dùng shell form để $PORT được expand
CMD npx @playwright/mcp@latest --port ${PORT} --host 0.0.0.0 --headless --no-sandbox
