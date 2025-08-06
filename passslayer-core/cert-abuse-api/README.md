# 证书异常检测API服务

## 概述

该服务提供证书滥用检测和管理功能，包括：

- 证书绑定状态查询
- 封禁列表管理  
- 滥用统计信息
- 风险评估
- 配置管理

## API接口文档

### 健康检查

```http
GET /health
```

响应：
```json
{
  "status": "healthy",
  "timestamp": "2023-12-07T10:30:00.000Z"
}
```

### 证书绑定信息

```http
GET /api/cert/bindings
```

获取所有证书与MAC地址的绑定关系。

响应：
```json
{
  "success": true,
  "data": {
    "CERT123456": "aa:bb:cc:dd:ee:ff",
    "CERT789012": "11:22:33:44:55:66"
  },
  "count": 2
}
```

### 封禁列表

```http
GET /api/cert/banned
```

获取所有被封禁的证书和MAC地址。

响应：
```json
{
  "success": true,
  "data": {
    "banned_serials": ["CERT123456"],
    "banned_macs": ["aa:bb:cc:dd:ee:ff"]
  }
}
```

### 认证失败记录

```http
GET /api/cert/failures
```

获取证书认证失败的历史记录。

响应：
```json
{
  "success": true,
  "data": {
    "cert_failures": {
      "CERT123456": {
        "aa:bb:cc:dd:ee:ff": [1701943800, 1701943900]
      }
    },
    "mac_failures": {
      "aa:bb:cc:dd:ee:ff": ["CERT123456", "CERT789012"]
    }
  }
}
```

### 滥用统计

```http
GET /api/cert/abuse/stats
```

获取整体的滥用统计信息。

响应：
```json
{
  "success": true,
  "data": {
    "total_certificates": 100,
    "banned_certificates": 5,
    "banned_devices": 3,
    "total_ap_sessions": 500,
    "abuse_rules_triggered": {
      "R1_multi_device": 2,
      "R2_frequent_failures": 1,
      "R3_multi_cert_mac": 1,
      "R4_location_anomaly": 0,
      "R5_mac_switching": 1
    }
  }
}
```

### 检查特定证书

```http
GET /api/cert/check/{cert_serial}
```

检查特定证书的状态和风险评分。

响应：
```json
{
  "success": true,
  "data": {
    "cert_serial": "CERT123456",
    "is_banned": false,
    "bound_mac": "aa:bb:cc:dd:ee:ff",
    "risk_score": 30,
    "risk_factors": ["多设备使用"],
    "failure_history": {
      "aa:bb:cc:dd:ee:ff": [1701943800]
    },
    "ap_history": {
      "ap001": "1701943800"
    }
  }
}
```

### 手动封禁

```http
POST /api/admin/ban
```

请求体：
```json
{
  "type": "cert",  // 或 "mac"
  "value": "CERT123456",
  "reason": "手动封禁测试"
}
```

响应：
```json
{
  "success": true,
  "message": "cert CERT123456 已被封禁"
}
```

### 解除封禁

```http
POST /api/admin/unban
```

请求体：
```json
{
  "type": "cert",
  "value": "CERT123456"
}
```

响应：
```json
{
  "success": true,
  "message": "cert CERT123456 解封成功"
}
```

### 阈值配置管理

```http
GET /api/config/thresholds
POST /api/config/thresholds
```

GET响应：
```json
{
  "success": true,
  "data": {
    "A_THRESHOLD": 10,
    "B_THRESHOLD": 2,
    "C_THRESHOLD": 2,
    "TIME_WINDOW": 600,
    "SPEED_THRESHOLD": 0.1
  }
}
```

POST请求体：
```json
{
  "A_THRESHOLD": 15,
  "B_THRESHOLD": 3,
  "C_THRESHOLD": 3,
  "TIME_WINDOW": 900,
  "SPEED_THRESHOLD": 0.2
}
```

## 滥用检测规则

### R1 - 多终端滥用
同一证书在多个MAC地址上被使用，超过阈值（默认2台设备）。

### R2 - 认证失败过多  
某证书在一定时间内认证失败次数超过阈值（默认10分钟内失败10次）。

### R3 - 同MAC用多个证书
同一个MAC地址尝试多个证书认证（默认失败证书超过2个）。

### R4 - 异地登录
同一证书在极短时间内出现在地理位置极远的AP（速度超过0.1 km/s）。

### R5 - MAC地址频繁切换
同一证书认证过程中的MAC地址发生变化。

## 环境变量

- `DATABASE_URL`: 数据库连接字符串
- `FREERADIUS_DATA_PATH`: FreeRADIUS数据文件路径
- `PORT`: 服务端口（默认5001）

## 数据文件

服务依赖以下FreeRADIUS数据文件：

- `cert_bindings.json`: 证书绑定关系
- `banned_certs_macs.json`: 封禁列表
- `failures.json`: 认证失败记录
- `mac_failures.json`: MAC失败记录
- `ap_cert.json`: AP使用记录
- `cert_last_mac.json`: 证书最后使用的MAC
- `abuse_config.json`: 配置参数 