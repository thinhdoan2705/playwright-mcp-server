# Sử dụng image chính thức của Playwright (đã có sẵn Chromium + tất cả dependencies)
FROM mcr.microsoft.com/playwright:v1.48.0-jammy

WORKDIR /app

# Cài Playwright MCP
RUN npm install -g @playwright/mcp@latest

# Copy wrapper script - dùng để bypass localhost-only restriction của Playwright MCP
COPY wrapper.js /app/wrapper.js

# Render sẽ inject biến PORT (thường là 10000)
ENV PORT=10000
ENV INTERNAL_PORT=8931
EXPOSE 10000

# Chạy wrapper thay vì playwright-mcp trực tiếp
# Wrapper sẽ start playwright-mcp ở 127.0.0.1:8931, rồi proxy request từ 0.0.0.0:$PORT vào
# kèm rewrite Host header để bypass security check
CMD ["node", "/app/wrapper.js"]
