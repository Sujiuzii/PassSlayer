# PassSlayer - 零信任多层级无密码认证体系

<div align="center">

![PassSlayer Logo](https://img.shields.io/badge/PassSlayer-Zero%20Trust%20Auth-blue?style=for-the-badge&logo=shield)

**现代化的零信任网络认证和授权平台**

基于 FIDO2/WebAuthn 的强身份认证 + 短期证书签发服务

[![Docker](https://img.shields.io/badge/Docker-Ready-blue?logo=docker)](https://www.docker.com/)
[![React](https://img.shields.io/badge/React-18.0+-blue?logo=react)](https://reactjs.org/)
[![Python](https://img.shields.io/badge/Python-3.11+-green?logo=python)](https://www.python.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15+-blue?logo=postgresql)](https://www.postgresql.org/)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

</div>

## 📖 项目概述

PassSlayer 是一个企业级的零信任网络认证和授权平台，采用微服务架构设计，提供基于 FIDO2/WebAuthn 的强身份认证和短期证书签发服务。系统支持多层级认证体系，包括设备接入、应用登录和服务器访问。

### 🎯 核心特性

- **🔐 无密码认证** - 基于 FIDO2/WebAuthn 标准，支持硬件安全密钥和生物识别
- **📜 短期证书** - 动态签发 SSH 和 EAP-TLS 短期证书，替代静态密钥
- **🤖 智能风险评估** - DUBA 动态用户行为认证系统，提供自适应认证策略
- **🛡️ 异常检测** - 实时监控证书滥用行为，提供风险评估和管理
- **📊 完整审计** - 详细的认证日志和审计记录
- **🎨 现代化界面** - 基于 React + Ant Design 的响应式管理界面

### 🏗️ 系统架构

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   前端应用      │    │   管理界面      │    │   用户界面      │
│  (React + TS)   │    │  (Admin Panel)  │    │  (User Panel)   │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         └───────────────────────┼───────────────────────┘
                                 │
                    ┌─────────────────┐
                    │   FIDO2 后端    │
                    │  (WebAuthn API) │
                    └─────────────────┘
                                 │
         ┌───────────────────────┼───────────────────────┐
         │                       │                       │
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│  DUBA 风险引擎  │    │  SSH 证书服务   │    │ EAP-TLS 服务    │
│ (风险评估)      │    │ (短期证书签发)  │    │ (设备认证)      │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         └───────────────────────┼───────────────────────┘
                                 │
                    ┌─────────────────┐
                    │   PostgreSQL    │
                    │   (数据存储)    │
                    └─────────────────┘
```

## 🚀 快速开始

### 前置条件

- **Docker** (版本 20.10+)
- **Docker Compose** (版本 2.0+)
- **Git**

### 1. 克隆项目

```bash
git clone https://github.com/your-repo/passslayer.git
cd passslayer
```

### 2. 环境配置

```bash
# 复制环境变量模板
cp passslayer-core/env.example passslayer-core/.env

# 编辑环境变量
nano passslayer-core/.env
```

### 3. 证书准备

⚠️ **重要：必须手动生成证书文件**

#### FreeRADIUS 证书

```bash
cd passslayer-core/freeradius/certs

# 生成 CA 证书
openssl genrsa -out ca.key 4096
openssl req -new -x509 -days 365 -key ca.key -out ca.crt \
  -subj "/C=CN/ST=Beijing/L=Beijing/O=PassSlayer/OU=IT/CN=PassSlayer-CA"

# 生成服务器证书
openssl genrsa -out server.key 4096
openssl req -new -key server.key -out server.csr \
  -subj "/C=CN/ST=Beijing/L=Beijing/O=PassSlayer/OU=IT/CN=freeradius"
openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key \
  -CAcreateserial -out server.crt -days 365

rm server.csr ca.srl
```

#### SSH CA 密钥

```bash
cd passslayer-core/ssh-cert-issuer/ca_keys

# 生成 SSH CA 密钥对
ssh-keygen -t rsa -b 4096 -f ssh_ca -N ""
```

### 4. 启动服务

```bash
# 启动核心服务
cd passslayer-core
docker compose up -d

# 启动前端应用
cd ../passslayer-app
docker compose up -d
```

### 5. 访问系统

- **前端应用**: http://localhost:3000
- **管理界面**: http://localhost:3000/admin
- **API 文档**: http://localhost:5000/docs

## 📁 项目结构

```
passslayer/
├── passslayer-core/           # 核心后端服务
│   ├── fido2-backend/        # FIDO2/WebAuthn 认证服务
│   ├── duba-risk-engine/     # DUBA 风险评估引擎
│   ├── ssh-cert-issuer/      # SSH 证书签发服务
│   ├── eap-tls-cert-issuer/  # EAP-TLS 证书签发服务
│   ├── cert-abuse-api/       # 证书异常检测 API
│   ├── freeradius/           # FreeRADIUS 认证服务器
│   ├── db/                   # 数据库初始化脚本
│   ├── docker-compose.yml    # 核心服务编排
│   └── README.md             # 核心服务说明
├── passslayer-app/           # 前端应用
│   ├── src/                  # React 源码
│   ├── public/               # 静态资源
│   ├── Dockerfile            # 前端构建文件
│   ├── docker-compose.yml    # 前端服务编排
│   └── README.md             # 前端说明
└── README.md                 # 项目总览 (本文件)
```

## 🔧 核心服务

### FIDO2/WebAuthn 后端
- **端口**: 5000
- **功能**: 无密码认证、用户管理、管理员接口
- **技术**: Flask + SQLAlchemy + PostgreSQL

### DUBA 风险评估引擎
- **端口**: 8181
- **功能**: 动态用户行为分析、风险评估、自适应认证
- **技术**: Flask + 机器学习算法

### SSH 证书签发服务
- **端口**: 5002
- **功能**: 短期 SSH 证书签发、密钥管理
- **技术**: Flask + OpenSSH

### EAP-TLS 证书签发服务
- **端口**: 5003
- **功能**: EAP-TLS 证书签发、设备认证
- **技术**: Flask + OpenSSL

### 证书异常检测 API
- **端口**: 5001
- **功能**: 证书滥用检测、风险评估
- **技术**: Flask + 异常检测算法

### FreeRADIUS 服务器
- **端口**: 1812 (认证), 1813 (计费)
- **功能**: 网络设备认证、RADIUS 协议支持
- **技术**: FreeRADIUS + PostgreSQL

## 🎨 前端应用

### 技术栈
- **React 18** + **TypeScript**
- **Vite 4** - 构建工具
- **Ant Design 5** - UI 组件库
- **Zustand** - 状态管理
- **React Router 6** - 路由管理

### 主要功能
- **管理员界面**: 用户管理、证书管理、策略配置、审计日志
- **用户界面**: 证书申请、认证历史、个人信息管理
- **响应式设计**: 支持桌面和移动设备

## 🔐 认证流程

### 1. 用户注册
```
用户 → 前端界面 → FIDO2 后端 → 生成注册选项 → 用户操作安全密钥 → 验证并保存凭据
```

### 2. 用户登录
```
用户 → 前端界面 → FIDO2 后端 → DUBA 风险评估 → 生成认证选项 → 用户操作安全密钥 → 验证并登录
```

### 3. 证书申请
```
用户 → 前端界面 → 证书签发服务 → 验证用户身份 → 签发短期证书 → 返回证书
```

### 4. 设备接入
```
设备 → FreeRADIUS → EAP-TLS 验证 → 证书签发服务 → 签发设备证书 → 网络接入
```

## 📊 测试账号

### 管理员账号
- **用户名**: `admin`
- **密码**: `admin123`
- **权限**: 系统管理、用户管理、证书管理、审计日志

### 普通用户账号
- **用户名**: `user1`, `user2`
- **认证方式**: WebAuthn/Passkey
- **权限**: 证书申请、个人信息管理

## 🔍 监控和日志

### 服务健康检查
```bash
# 检查所有服务状态
docker compose ps

# 查看服务日志
docker compose logs -f [service-name]

# 健康检查接口
curl http://localhost:5000/health  # FIDO2 后端
curl http://localhost:8181/health  # DUBA 引擎
```

### 审计日志
- **位置**: 管理员界面 → 审计日志
- **内容**: 用户认证、证书签发、风险评估记录
- **导出**: 支持 CSV 格式导出

## 🛠️ 开发指南

### 本地开发环境

#### 后端开发
```bash
cd passslayer-core
# 安装 Python 依赖
pip install -r fido2-backend/requirements.txt
# 启动开发服务器
python fido2-backend/app.py
```

#### 前端开发
```bash
cd passslayer-app
# 安装依赖
npm install
# 启动开发服务器
npm run dev
```

### API 文档
- **FIDO2 API**: http://localhost:5000/docs
- **DUBA API**: http://localhost:8181/docs
- **证书 API**: http://localhost:5001/docs

## 🔧 配置说明

### 环境变量
主要配置项在 `passslayer-core/.env` 文件中：

```env
# 数据库配置
POSTGRES_DB=passslayer_db
POSTGRES_USER=passslayer_user
POSTGRES_PASSWORD=your_secure_password

# 管理员账号
ADMIN_USERNAME=admin
ADMIN_PASSWORD=admin123

# 服务端口
FIDO2_PORT=5000
DUBA_PORT=8181
SSH_CERT_PORT=5002
EAP_TLS_PORT=5003
CERT_ABUSE_PORT=5001
```

### 安全配置
- **证书有效期**: SSH 证书默认 24 小时，EAP-TLS 证书默认 7 天
- **风险评估**: DUBA 引擎提供 0.05-0.25 的低风险分数
- **审计日志**: 保留所有认证和操作记录

## 🚨 故障排除

### 常见问题

#### 1. 服务启动失败
```bash
# 检查端口占用
netstat -tulpn | grep :5000

# 检查 Docker 日志
docker compose logs [service-name]
```

#### 2. 证书问题
```bash
# 检查证书文件权限
ls -la passslayer-core/freeradius/certs/
ls -la passslayer-core/ssh-cert-issuer/ca_keys/

# 重新生成证书
# 参考 "证书准备" 部分
```

#### 3. 数据库连接问题
```bash
# 检查数据库状态
docker compose exec db psql -U passslayer_user -d passslayer_db -c "SELECT 1;"

# 重新初始化数据库
docker compose down
docker volume rm passslayer-core_postgres_data
docker compose up -d
```

## 📈 性能优化

### 系统要求
- **CPU**: 2 核心以上
- **内存**: 4GB 以上
- **存储**: 20GB 以上可用空间
- **网络**: 稳定的网络连接

### 优化建议
- 使用 SSD 存储提高数据库性能
- 配置适当的 Docker 资源限制
- 定期清理日志和临时文件
- 监控系统资源使用情况

## 🤝 贡献指南

1. Fork 项目
2. 创建功能分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 打开 Pull Request

## 📄 许可证

本项目采用 MIT 许可证 - 查看 [LICENSE](LICENSE) 文件了解详情。

## 🙏 致谢

- [FIDO Alliance](https://fidoalliance.org/) - FIDO2/WebAuthn 标准
- [FreeRADIUS](https://freeradius.org/) - RADIUS 认证服务器
- [Ant Design](https://ant.design/) - React UI 组件库
- [React](https://reactjs.org/) - 前端框架

## 📞 联系我们

- **项目主页**: https://github.com/your-repo/passslayer
- **问题反馈**: https://github.com/your-repo/passslayer/issues
- **文档**: https://github.com/your-repo/passslayer/wiki

---

<div align="center">

**PassSlayer** - 让网络安全更简单

*构建零信任的未来，从 PassSlayer 开始*

</div> 