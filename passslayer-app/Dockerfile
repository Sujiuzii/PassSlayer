# 基于 1Panel 官方 Node 镜像
FROM docker.1panel.live/library/node:18-alpine as builder

WORKDIR /app

# 安装 cnpm 并使用国内镜像源
RUN npm install -g cnpm --registry=https://registry.npmmirror.com

COPY package.json package-lock.json* pnpm-lock.yaml* yarn.lock* ./

# 使用 cnpm 安装依赖
RUN cnpm install

COPY . .

# 构建前端
RUN npm run build

# 生产环境 Nginx 镜像
FROM docker.1panel.live/library/nginx:stable-alpine

# 设置时区为中国上海
ENV TZ=Asia/Shanghai
RUN apk add --no-cache tzdata && \
    cp /usr/share/zoneinfo/Asia/Shanghai /etc/localtime && \
    echo "Asia/Shanghai" > /etc/timezone

WORKDIR /usr/share/nginx/html

# 拷贝构建产物
COPY --from=builder /app/dist .

# 拷贝自定义nginx配置
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"] 