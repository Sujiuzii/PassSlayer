// API 服务层 - 统一管理所有后端接口

// 基础配置
const API_BASE = {
  FIDO2: '/api',
  SSH: '/ssh-api',
  EAP_TLS: '/eap-tls-api',
  CERT_ABUSE: '/cert-abuse-api',
  DUBA: '/duba-api',
}

// 通用请求函数
const request = async (url: string, options: RequestInit = {}) => {
  const config: RequestInit = {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    credentials: 'include', // 包含 cookies
    ...options,
  }

  try {
    const response = await fetch(url, config)
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      throw new Error(errorData.error || `HTTP ${response.status}`)
    }
    
    return await response.json()
  } catch (error) {
    console.error('API request failed:', error)
    throw error
  }
}

// FIDO2/WebAuthn API
export const fido2Api = {
  // 用户认证
  registerBegin: (username: string) =>
    request(`${API_BASE.FIDO2}/register/begin`, {
      method: 'POST',
      body: JSON.stringify({ username }),
    }),

  registerComplete: (data: any) =>
    request(`${API_BASE.FIDO2}/register/complete`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  loginBegin: (username: string) =>
    request(`${API_BASE.FIDO2}/login/begin`, {
      method: 'POST',
      body: JSON.stringify({ username }),
    }),

  loginComplete: (data: any) =>
    request(`${API_BASE.FIDO2}/login/complete`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  logout: () => request(`${API_BASE.FIDO2}/logout`, { method: 'POST' }),

  getMe: () => request(`${API_BASE.FIDO2}/me`),

  // 用户管理
  getUsers: async () => {
    const response = await request(`${API_BASE.FIDO2}/users`)
    return response.data || response
  },
  
  createUser: (userData: any) =>
    request(`${API_BASE.FIDO2}/users`, {
      method: 'POST',
      body: JSON.stringify(userData),
    }),

  updateUser: (userId: string, userData: any) =>
    request(`${API_BASE.FIDO2}/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(userData),
    }),

  deleteUser: (userId: string) =>
    request(`${API_BASE.FIDO2}/users/${userId}`, {
      method: 'DELETE',
    }),

  // 证书管理
  getCertificates: async () => {
    const response = await request(`${API_BASE.FIDO2}/certificates`)
    return response.data || response
  },

  getCertificate: async () => {
    const response = await request(`${API_BASE.FIDO2}/certificate`)
    return response.data || response
  },

  getBannedCerts: async () => {
    const response = await request(`${API_BASE.FIDO2}/certs/banned`)
    return response.data || response
  },

  getSshCertificates: async () => {
    const response = await request(`${API_BASE.FIDO2}/certificates/ssh`)
    return response.data || response
  },

  getEapTlsCertificates: async () => {
    const response = await request(`${API_BASE.FIDO2}/certificates/eap-tls`)
    return response.data || response
  },

  // 统计信息
  getStats: async () => {
    const response = await request(`${API_BASE.FIDO2}/stats`)
    return response.data || response
  },

  // 日志管理
  getLogs: async () => {
    const response = await request(`${API_BASE.FIDO2}/logs`)
    return response.data || response
  },

  getUserLogs: async (username: string) => {
    const response = await request(`${API_BASE.FIDO2}/logs/user/${username}`)
    return response.data || response
  },
}

// SSH 证书 API
export const sshApi = {
  // 证书管理
  getCertificates: () => request(`${API_BASE.SSH}/certificates`),
  
  getCertificate: (id: string) => request(`${API_BASE.SSH}/certificates/${id}`),
  
  createCertificate: (certData: any) =>
    request(`${API_BASE.SSH}/certificates`, {
      method: 'POST',
      body: JSON.stringify(certData),
    }),

  revokeCertificate: (id: string) =>
    request(`${API_BASE.SSH}/certificates/${id}/revoke`, {
      method: 'POST',
    }),

  // 用户证书
  getUserCertificates: (userId: string) =>
    request(`${API_BASE.SSH}/users/${userId}/certificates`),

  requestCertificate: (requestData: any) =>
    request(`${API_BASE.SSH}/issue_cert`, {
      method: 'POST',
      body: JSON.stringify({
        user_id: requestData.user_id,
        public_key: requestData.public_key || 'ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQD58ukMnDuYJNx0Iw0G2bAn0R/+zSUqAShCRIQUVfygH8eTqcS6+7vm8KbhSijpiUqk1ejAp2zI1Gs9s5ZhtjWJi70PlN73vKBdI5uNk+vf2w97DL/9Ve8Nk7+LnhBWvmCogGEXA/uGy741YGNdjJkbG8v/69PEUGPCBnUUoTWm3ebQQLXCsnUOm2qMYZi0KklITYIbYY1I4ycUwjD/MCtrcfSSaYxbGxsKwcftsvUUh3PnuaksmMaUZiu5IHX5I71jcJpUVG2IDkECdvNnTnlBvqc88hhb/Evf/CvjbQVQ+Ijo5oH4OCtle4vB9qmLiiWSfQRVCrEUqGu8/GtcgXhT suhui@pass' // 默认公钥
      }),
    }),

  // 系统状态
  getHealth: () => request(`${API_BASE.SSH}/health`),
  getStats: () => request(`${API_BASE.SSH}/stats`),
}

// EAP-TLS 证书 API
export const eapTlsApi = {
  // 证书管理
  getCertificates: (userId: string) => request(`${API_BASE.EAP_TLS}/certificates?user_id=${userId}`),
  
  getCertificate: (serial: string) => request(`${API_BASE.EAP_TLS}/certificates/${serial}`),
  
  revokeCertificate: (serial: string) =>
    request(`${API_BASE.EAP_TLS}/certificates/${serial}/revoke`, {
      method: 'POST',
    }),

  // 申请证书
  requestCertificate: (requestData: any) =>
    request(`${API_BASE.EAP_TLS}/issue_cert`, {
      method: 'POST',
      body: JSON.stringify({
        user_id: requestData.user_id,
        common_name: requestData.common_name
      }),
    }),

  // 系统状态
  getHealth: () => request(`${API_BASE.EAP_TLS}/health`),
  getCaInfo: () => request(`${API_BASE.EAP_TLS}/ca_info`),
}

// 证书异常检测 API
export const certAbuseApi = {
  // 证书绑定信息
  getBindings: () => request(`${API_BASE.CERT_ABUSE}/cert/bindings`),
  
  // 封禁列表
  getBanned: () => request(`${API_BASE.CERT_ABUSE}/cert/banned`),
  
  // 证书检查
  checkCertificate: (certId: string) =>
    request(`${API_BASE.CERT_ABUSE}/cert/check/${certId}`),
  
  // 滥用统计
  getAbuseStats: () => request(`${API_BASE.CERT_ABUSE}/cert/abuse/stats`),
  
  // 手动封禁
  banCertificate: (banData: any) =>
    request(`${API_BASE.CERT_ABUSE}/admin/ban`, {
      method: 'POST',
      body: JSON.stringify(banData),
    }),

  // 配置管理
  getThresholds: () => request(`${API_BASE.CERT_ABUSE}/config/thresholds`),
  
  updateThresholds: (thresholds: any) =>
    request(`${API_BASE.CERT_ABUSE}/config/thresholds`, {
      method: 'POST',
      body: JSON.stringify(thresholds),
    }),

  // 系统状态
  getHealth: () => request(`${API_BASE.CERT_ABUSE}/health`),
}

// DUBA 风险评估 API
export const dubaApi = {
  // 风险评估
  evaluate: (evaluationData: any) =>
    request(`${API_BASE.DUBA}/evaluate`, {
      method: 'POST',
      body: JSON.stringify(evaluationData),
    }),

  // 用户档案
  getUserProfile: (username: string) =>
    request(`${API_BASE.DUBA}/user/${username}/profile`),

  // MFA 结果报告
  reportMfaResult: (mfaData: any) =>
    request(`${API_BASE.DUBA}/mfa/result`, {
      method: 'POST',
      body: JSON.stringify(mfaData),
    }),

  // 系统统计
  getStats: () => request(`${API_BASE.DUBA}/stats`),

  // 系统状态
  getHealth: () => request(`${API_BASE.DUBA}/health`),
}

// 认证历史 API (模拟数据)
export const authHistoryApi = {
  getHistory: (userId: string, page = 1, pageSize = 10) => {
    // 模拟认证历史数据
    const mockData = {
      records: [
        {
          id: 1,
          timestamp: new Date().toISOString(),
          type: 'WebAuthn',
          status: 'success',
          ip: '192.168.1.100',
          userAgent: 'Mozilla/5.0...',
          location: '北京',
        },
        {
          id: 2,
          timestamp: new Date(Date.now() - 86400000).toISOString(),
          type: 'SSH',
          status: 'success',
          ip: '192.168.1.101',
          userAgent: 'SSH-2.0-OpenSSH_8.2p1',
          location: '上海',
        },
      ],
      total: 2,
      page,
      pageSize,
    }
    return Promise.resolve(mockData)
  },
}

// 审计日志 API (模拟数据)
export const auditLogApi = {
  getLogs: (page = 1, pageSize = 10, filters = {}) => {
    // 模拟审计日志数据
    const mockData = {
      records: [
        {
          id: 1,
          timestamp: new Date().toISOString(),
          user: 'admin',
          action: '用户创建',
          target: 'user123',
          ip: '192.168.1.100',
          status: 'success',
        },
        {
          id: 2,
          timestamp: new Date(Date.now() - 3600000).toISOString(),
          user: 'admin',
          action: '证书签发',
          target: 'cert-001',
          ip: '192.168.1.100',
          status: 'success',
        },
      ],
      total: 2,
      page,
      pageSize,
    }
    return Promise.resolve(mockData)
  },
}

// 系统设置 API (模拟数据)
export const systemApi = {
  getSettings: () => {
    // 模拟系统设置数据
    const mockData = {
      general: {
        systemName: 'PassSlayer',
        version: '1.0.0',
        timezone: 'Asia/Shanghai',
      },
      security: {
        sessionTimeout: 3600,
        maxLoginAttempts: 5,
        passwordPolicy: 'strong',
      },
      notification: {
        emailEnabled: true,
        smsEnabled: false,
      },
    }
    return Promise.resolve(mockData)
  },

  updateSettings: (settings: any) => {
    console.log('更新系统设置:', settings)
    return Promise.resolve({ success: true })
  },
} 