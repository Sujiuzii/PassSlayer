# 零信任多层级无密码认证体系前端

本项目为园区级零信任统一认证路径的前端实现，支持多层级无密码认证体系，包含管理员与用户界面。

## 主要功能
- **管理员界面**：服务管理、权限管理、策略调整、证书管理、审计日志、系统设置等
- **用户界面**：证书申请、认证、个人信息等
- **多层级认证**：EAP-TLS 设备接入、WebAuthn/Passkey 单点登录、SSH 反向隧道与短期证书
- **美观易用**：基于 Ant Design 设计，响应式布局

## 技术栈
- React 18 + TypeScript
- Vite 4
- Ant Design 5
- Zustand 状态管理
- React Router 6

## 快速开始
### 本地开发
```bash
# 安装依赖
npm install
# 启动开发环境
npm run dev
```

### 生产构建
```bash
npm run build
```

### Docker 部署
1. 构建镜像并启动服务：
```bash
docker compose up --build -d
```
2. 访问 http://localhost 即可。

#### 镜像说明
- 基础镜像：`docker.1panel.live/library/node:18-alpine` + `docker.1panel.live/library/nginx:stable-alpine`
- 使用 cnpm 和国内镜像源，适配国内网络环境
- 时区设置为中国上海
- 构建产物自动拷贝至 Nginx 静态目录
- 包含优化的 nginx 配置，支持 React Router

#### Nginx 配置特性
- 支持 React Router HTML5 History API
- 启用 gzip 压缩
- 静态资源长期缓存
- 安全头配置
- 404 错误重定向到 index.html

## 测试账号
- 管理员：admin / admin123
- 普通用户：user / user123

## 目录结构
```
├── src/                # 前端源码
├── public/             # 公共资源
├── dist/               # 构建产物
├── Dockerfile          # Docker 构建文件
├── docker-compose.yml  # Docker Compose
├── nginx.conf          # Nginx 配置文件
├── README.md           # 项目说明
```

## 后端说明
当前所有接口为占位/模拟，后续可对接实际后端API。

## 许可证
MIT License 