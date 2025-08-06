# PassSlayer 核心服务

## 系统概述

PassSlayer 是一个现代化的零信任网络认证和授权平台，提供基于 FIDO2/WebAuthn 的强身份认证和短期 SSH 证书签发服务。系统采用微服务架构，集成了以下核心组件：

- **FreeRADIUS** - 网络设备认证服务器，支持 RADIUS 协议，集成证书异常检测功能
- **FIDO2/WebAuthn 后端** - 提供无密码认证，支持硬件安全密钥和生物识别
- **SSH 证书颁发服务** - 动态签发短期 SSH 证书，替代静态密钥
- **证书异常检测API** - 实时监控证书滥用行为，提供风险评估和管理接口
- **DUBA风险评估引擎** - 动态用户行为认证系统，提供智能风险评估和自适应认证策略
- **PostgreSQL** - 数据持久化存储

## 项目克隆

```bash
git clone https://github.com/your-repo/passslayer.git
cd passslayer/passslayer-core
```

## 前置条件

### 1. 宿主机环境要求

确保您的系统已安装以下软件：

- **Docker** (推荐版本 20.10+)
- **Docker Compose** (推荐版本 2.0+)

#### 安装 Docker 和 Docker Compose

Ubuntu/Debian 系统：
```bash
# 安装 Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER

# 安装 Docker Compose
sudo apt-get update
sudo apt-get install docker-compose-plugin
```

### 2. 证书准备（重要）

⚠️ **必须手动生成和配置证书文件，否则服务无法正常启动。**

#### FreeRADIUS 证书

需要在 `freeradius/certs/` 目录下放置以下证书：

- `ca.crt` - CA 根证书
- `server.crt` - 服务器证书  
- `server.key` - 服务器私钥

**生成示例（使用 OpenSSL）：**

```bash
# 创建证书目录
mkdir -p freeradius/certs
cd freeradius/certs

# 生成 CA 私钥
openssl genrsa -out ca.key 4096

# 生成 CA 证书
openssl req -new -x509 -days 365 -key ca.key -out ca.crt \
  -subj "/C=CN/ST=Beijing/L=Beijing/O=PassSlayer/OU=IT/CN=PassSlayer-CA"

# 生成服务器私钥
openssl genrsa -out server.key 4096

# 生成服务器证书签名请求
openssl req -new -key server.key -out server.csr \
  -subj "/C=CN/ST=Beijing/L=Beijing/O=PassSlayer/OU=IT/CN=freeradius"

# 签发服务器证书
openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key \
  -CAcreateserial -out server.crt -days 365

# 清理临时文件
rm server.csr ca.srl

cd ../..
```

#### SSH CA 密钥

需要在 `ssh-cert-issuer/ca_keys/` 目录下放置以下文件：

- `ssh_ca` - SSH CA 私钥
- `ssh_ca.pub` - SSH CA 公钥

**生成示例：**

```bash
# 创建 SSH CA 密钥目录
mkdir -p ssh-cert-issuer/ca_keys
cd ssh-cert-issuer/ca_keys

# 生成 SSH CA 密钥对
ssh-keygen -t rsa -b 4096 -f ssh_ca -N "" -C "PassSlayer-SSH-CA"

# 设置适当的权限
chmod 600 ssh_ca
chmod 644 ssh_ca.pub

cd ../..
```

## 配置文件设置

### 1. 环境变量配置

复制环境变量模板并编辑：

```bash
cp env.example .env
```

编辑 `.env` 文件，修改以下配置：

```bash
# PostgreSQL 数据库配置
POSTGRES_DB=passslayer_db
POSTGRES_USER=passslayer_user
POSTGRES_PASSWORD=your_secure_password_here

# 可选：自定义服务端口
# FREERADIUS_AUTH_PORT=1812
# FREERADIUS_ACCT_PORT=1813
# OPA_PORT=8181
# FIDO2_BACKEND_PORT=5000
# SSH_CERT_ISSUER_PORT=8000
```

⚠️ **请务必修改 `POSTGRES_PASSWORD` 为强密码！**

## 启动服务

### 1. 启动所有服务

```bash
docker compose up -d
```

### 2. 查看启动日志

```bash
# 查看所有服务日志
docker compose logs -f

# 查看特定服务日志
docker compose logs -f freeradius
docker compose logs -f fido2-backend
docker compose logs -f ssh-cert-issuer
```

## 服务状态检查

### 1. 检查服务运行状态

```bash
# 查看所有容器状态
docker compose ps

# 查看服务健康状态
docker compose ps --services --filter "status=running"
```

### 2. 服务端口验证

确认以下服务端口正常监听：

- **PostgreSQL**: `5432` （仅调试用，生产环境建议关闭）
- **FreeRADIUS**: `1812/udp`, `1813/udp`
- **DUBA风险评估引擎**: `8181`
- **FIDO2 后端**: `5000`
- **SSH 证书颁发**: `8000`
- **证书异常检测API**: `5001`

```bash
# 检查端口监听
sudo netstat -tulpn | grep -E "(5432|1812|1813|8181|5000|8000)"

# 或使用 ss 命令
ss -tulpn | grep -E "(5432|1812|1813|8181|5000|8000)"
```

### 3. 数据库连接测试

```bash
# 连接数据库测试
docker compose exec db psql -U passslayer_user -d passslayer_db -c "\l"
```

### 4. API 服务测试

```bash
# 测试 FIDO2 后端
curl http://localhost:5000/health

# 测试 SSH 证书颁发服务
curl http://localhost:8000/health

# 测试 DUBA 风险评估引擎
curl http://localhost:8181/health

# 测试证书异常检测API
curl http://localhost:5001/health
```

## 故障排除

### 常见问题

1. **证书文件不存在**
   ```
   错误：找不到证书文件
   解决：确保按照上述步骤生成并放置证书文件
   ```

2. **数据库连接失败**
   ```
   错误：数据库连接超时
   解决：检查 .env 文件中的数据库配置，确保密码正确
   ```

3. **端口冲突**
   ```
   错误：端口已被占用
   解决：修改 .env 文件中的端口配置，或停止冲突的服务
   ```

### 查看详细日志

```bash
# 查看特定服务的详细日志
docker compose logs --tail=100 -f [service_name]

# 例如：
docker compose logs --tail=100 -f freeradius
```

### 重启服务

```bash
# 重启所有服务
docker compose restart

# 重启特定服务
docker compose restart freeradius
```

### 清理和重建

```bash
# 停止并删除所有容器
docker compose down

# 删除数据卷（谨慎操作，会删除数据库数据）
docker compose down -v

# 重建镜像
docker compose build --no-cache

# 重新启动
docker compose up -d
```

## 安全注意事项

1. **生产环境部署**：
   - 关闭数据库的外部端口访问
   - 使用强密码和证书
   - 定期更新证书

2. **网络安全**：
   - 配置防火墙规则
   - 使用 HTTPS/TLS 加密通信
   - 定期审计访问日志

3. **密钥管理**：
   - 安全存储 CA 私钥
   - 定期轮换密钥
   - 备份重要证书文件

## 开发和调试

### 开发模式

```bash
# 使用开发模式启动（带详细日志）
docker compose -f docker-compose.yml up -d

# 进入容器调试
docker compose exec fido2-backend bash
docker compose exec ssh-cert-issuer bash
```

### 数据库管理

```bash
# 进入数据库容器
docker compose exec db psql -U passslayer_user -d passslayer_db

# 查看表结构
\dt

# 查看用户数据
SELECT * FROM users;
```

## 证书异常检测功能

### 功能概述

PassSlayer 集成了先进的证书异常检测系统，能够实时监控和防范证书滥用行为，包括：

#### 检测规则

1. **R1 - 多终端滥用检测**
   - 监控同一证书在多个设备上的使用情况
   - 超过阈值时自动封禁证书

2. **R2 - 频繁认证失败检测**
   - 监控证书在短时间内的认证失败次数
   - 防止暴力破解攻击

3. **R3 - 多证书设备检测**
   - 监控同一设备尝试使用多个证书的行为
   - 识别可疑的证书扫描活动

4. **R4 - 异地登录检测**
   - 基于地理位置的异常登录检测
   - 计算物理移动速度，识别不可能的位置切换

5. **R5 - MAC地址切换检测**
   - 监控证书使用过程中的MAC地址变化
   - 防止MAC地址欺骗攻击

### API接口

证书异常检测API运行在端口 `5001`，提供以下主要接口：

```bash
# 获取证书绑定信息
curl http://localhost:5001/api/cert/bindings

# 查看封禁列表
curl http://localhost:5001/api/cert/banned

# 检查特定证书状态
curl http://localhost:5001/api/cert/check/CERT123456

# 获取滥用统计
curl http://localhost:5001/api/cert/abuse/stats

# 手动封禁证书
curl -X POST http://localhost:5001/api/admin/ban \
  -H "Content-Type: application/json" \
  -d '{"type": "cert", "value": "CERT123456", "reason": "手动封禁"}'
```

### 配置管理

系统支持动态调整检测阈值：

```bash
# 获取当前配置
curl http://localhost:5001/api/config/thresholds

# 更新配置
curl -X POST http://localhost:5001/api/config/thresholds \
  -H "Content-Type: application/json" \
  -d '{
    "A_THRESHOLD": 15,
    "B_THRESHOLD": 3,
    "C_THRESHOLD": 3,
    "TIME_WINDOW": 900,
    "SPEED_THRESHOLD": 0.2
  }'
```

### 数据存储

- **实时数据**: 存储在共享卷 `freeradius_data` 中，JSON格式
- **历史数据**: 存储在PostgreSQL数据库中，用于审计和分析
- **配置数据**: 支持动态配置更新，实时生效

### 监控建议

1. **定期检查滥用统计**
   ```bash
   curl http://localhost:5001/api/cert/abuse/stats
   ```

2. **监控高风险证书**
   ```bash
   # 检查特定证书的风险评分
   curl http://localhost:5001/api/cert/check/{cert_serial}
   ```

3. **审查封禁列表**
       ```bash
    curl http://localhost:5001/api/cert/banned
    ```

## DUBA动态用户行为认证系统

### 系统概述

DUBA (Dynamic User Behavior Authentication) 是PassSlayer集成的智能风险评估引擎，替代传统的OPA策略引擎。DUBA通过机器学习算法分析用户行为模式，动态调整认证策略，在保证安全性的同时提升用户体验。

### 核心特性

#### 智能风险评估
- **多因素分析**: 综合IP地址、设备指纹、地理位置、ISP信息、登录时间等多维度数据
- **行为模式学习**: 自动学习用户的典型行为模式，建立个性化的信任档案
- **概率统计模型**: 使用贝叶斯方法计算每个因素的风险概率

#### 动态权重调整
- **自适应学习**: 根据用户行为动态调整各因素的权重
- **异常惩罚机制**: 对异常行为进行权重惩罚，增强安全性
- **权重边界保护**: 防止攻击者通过单一因素绕过系统

#### 实时决策引擎
- **毫秒级响应**: 单次风险评估在10毫秒内完成
- **三级风险等级**: 低风险（直接访问）、中等风险（需要MFA）、高风险（拒绝访问）
- **自适应阈值**: 基于历史数据自动调整风险阈值

### API接口

DUBA风险评估引擎运行在端口 `8181`，提供以下主要接口：

```bash
# 风险评估接口
curl -X POST http://localhost:8181/api/evaluate \
  -H "Content-Type: application/json" \
  -d '{
    "username": "testuser",
    "ip_address": "192.168.1.100",
    "user_agent": "Mozilla/5.0...",
    "device_fingerprint": "abc123..."
  }'

# 获取用户行为档案
curl http://localhost:8181/api/user/testuser/profile

# 报告MFA结果
curl -X POST http://localhost:8181/api/mfa/result \
  -H "Content-Type: application/json" \
  -d '{
    "username": "testuser",
    "success": true
  }'

# 获取系统统计
curl http://localhost:8181/api/stats
```

### 前端数据采集

Web应用前端自动采集以下用户行为数据：

#### 设备特征
- 用户代理字符串、屏幕分辨率、时区、语言设置
- 浏览器插件、硬件并发数、触控点数量
- 设备像素比、可用屏幕尺寸

#### 网络特征  
- 客户端IP地址（通过WebRTC获取）
- 网络连接类型、下载速度、延迟
- ISP信息、地理位置

#### 行为特征
- 鼠标移动轨迹、点击模式、滚动行为
- 键盘输入节奏、焦点切换模式
- 页面交互时长、访问时间模式

### 算法优势

#### 相比传统方法
- **准确性提升**: AUC值从0.701提升至0.957
- **自适应能力**: 10轮调整后快速适应用户行为
- **抗攻击性**: 即使3个因素被伪造，AUC仍保持0.924

#### 用户体验优化
- **无感知认证**: 低风险用户无需额外认证步骤
- **渐进式安全**: 根据风险等级选择合适的认证强度
- **学习改进**: 系统持续学习，减少误报率

### 配置说明

#### 风险阈值配置
- `DEFAULT_TRUST_THRESHOLD`: 认证决策阈值（默认0.7）
- `MIN_TRUST_FACTORS`: 成功认证所需最小因素数量（默认3）
- `LAMBDA_UPDATE_RATE`: 权重更新速率（默认0.1）

#### 时间窗口配置
- `BEHAVIOR_ANALYSIS_WINDOW`: 行为分析时间窗口（默认30天）
- `RISK_ASSESSMENT_WINDOW`: 风险评估时间窗口（默认24小时）

### 部署和监控

#### 健康检查
```bash
curl http://localhost:8181/health
```

#### 系统监控
```bash
# 查看DUBA服务日志
docker compose logs -f duba-risk-engine

# 查看系统统计
curl http://localhost:8181/api/stats
```

#### 性能调优建议
1. **数据库索引**: 确保认证记录表有适当索引
2. **缓存策略**: 考虑添加Redis缓存热点数据
3. **阈值调整**: 根据实际使用情况调整风险阈值

## 联系和支持

如有问题，请查看项目文档或提交 Issue。

### 相关文档

- [证书异常检测API文档](./cert-abuse-api/README.md)
- [DUBA算法集成说明](./DUBA集成说明.md)
- [证书异常检测集成说明](./证书异常检测集成说明.md)
- [FreeRADIUS集成说明](./freeradius/README.md) 