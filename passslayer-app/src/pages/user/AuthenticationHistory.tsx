import React, { useState, useEffect } from 'react'
import { Card, Table, Tag, Typography, Spin, Alert, DatePicker, Select, Space } from 'antd'
import { fido2Api } from '../../services/api'
import { useAuthStore } from '../../stores/authStore'
import dayjs from 'dayjs'
import isBetween from 'dayjs/plugin/isBetween'

dayjs.extend(isBetween)

const { Title, Text } = Typography
const { RangePicker } = DatePicker
const { Option } = Select

interface LogEntry {
  log_type: string
  action: string
  success: boolean
  timestamp: string
  ip_address: string
  user_agent: string
  risk_score?: number
  details: string
}

const AuthenticationHistory: React.FC = () => {
  const [history, setHistory] = useState<LogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filters, setFilters] = useState({
    dateRange: null as any,
    service: 'all',
    status: 'all'
  })
  
  const { user } = useAuthStore()

  const fetchHistory = async () => {
    if (!user?.username) return
    
    try {
      setLoading(true)
      setError(null)
      const logData = await fido2Api.getUserLogs(user.username)
      setHistory(logData)
    } catch (err) {
      setError('获取认证历史失败')
      console.error('Fetch history error:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchHistory()
  }, [user?.username])

  const getServiceName = (logType: string) => {
    const serviceMap: { [key: string]: string } = {
      'auth': 'WebAuthn 应用登录',
      'cert_ssh': 'SSH 服务器访问',
      'cert_eap_tls': 'EAP-TLS 网络接入'
    }
    return serviceMap[logType] || logType
  }

  const getDeviceName = (userAgent: string) => {
    if (userAgent === 'N/A') return '系统操作'
    
    // 简单的设备识别
    if (userAgent.includes('Chrome')) return 'Chrome 浏览器'
    if (userAgent.includes('Firefox')) return 'Firefox 浏览器'
    if (userAgent.includes('Safari')) return 'Safari 浏览器'
    if (userAgent.includes('Edge')) return 'Edge 浏览器'
    if (userAgent.includes('Windows')) return 'Windows 系统'
    if (userAgent.includes('Mac')) return 'Mac 系统'
    if (userAgent.includes('Linux')) return 'Linux 系统'
    if (userAgent.includes('Android')) return 'Android 设备'
    if (userAgent.includes('iPhone')) return 'iPhone 设备'
    
    return '未知设备'
  }

  const filteredHistory = history.filter(log => {
    // 日期过滤
    if (filters.dateRange && filters.dateRange.length === 2) {
      const logDate = dayjs(log.timestamp)
      const startDate = filters.dateRange[0]
      const endDate = filters.dateRange[1]
      if (!logDate.isBetween(startDate, endDate, 'day', '[]')) {
        return false
      }
    }

    // 服务过滤
    if (filters.service !== 'all' && getServiceName(log.log_type) !== filters.service) {
      return false
    }

    // 状态过滤
    if (filters.status !== 'all') {
      const isSuccess = filters.status === 'success'
      if (log.success !== isSuccess) {
        return false
      }
    }

    return true
  })

  const columns = [
    {
      title: '服务',
      dataIndex: 'log_type',
      key: 'log_type',
      width: 180,
      render: (logType: string) => getServiceName(logType)
    },
    {
      title: '时间',
      dataIndex: 'timestamp',
      key: 'timestamp',
      width: 160,
      render: (timestamp: string) => dayjs(timestamp).format('YYYY-MM-DD HH:mm:ss')
    },
    {
      title: 'IP地址',
      dataIndex: 'ip_address',
      key: 'ip_address',
      width: 120,
    },
    {
      title: '设备',
      dataIndex: 'user_agent',
      key: 'user_agent',
      width: 150,
      render: (userAgent: string) => getDeviceName(userAgent)
    },
    {
      title: '状态',
      dataIndex: 'success',
      key: 'success',
      width: 80,
      render: (success: boolean) => (
        <Tag color={success ? 'green' : 'red'}>
          {success ? '成功' : '失败'}
        </Tag>
      )
    },
    {
      title: '风险评分',
      dataIndex: 'risk_score',
      key: 'risk_score',
      width: 100,
      render: (riskScore: number) => {
        if (riskScore === null || riskScore === undefined) return '-'
        const color = riskScore > 0.7 ? 'red' : riskScore > 0.3 ? 'orange' : 'green'
        return <Tag color={color}>{riskScore.toFixed(2)}</Tag>
      }
    },
    {
      title: '详情',
      dataIndex: 'details',
      key: 'details',
      ellipsis: true,
    }
  ]

  return (
    <div>
      <div className="page-header">
        <Title level={3}>认证历史</Title>
        <Text type="secondary">查看您的认证记录</Text>
      </div>

      <Card>
        <Space style={{ marginBottom: 16 }} wrap>
          <RangePicker 
            placeholder={['开始时间', '结束时间']} 
            value={filters.dateRange}
            onChange={(dates) => setFilters(prev => ({ ...prev, dateRange: dates }))}
          />
          <Select 
            placeholder="选择服务" 
            style={{ width: 180 }}
            value={filters.service}
            onChange={(value) => setFilters(prev => ({ ...prev, service: value }))}
          >
            <Option value="all">全部服务</Option>
            <Option value="WebAuthn 应用登录">WebAuthn 应用登录</Option>
            <Option value="SSH 服务器访问">SSH 服务器访问</Option>
            <Option value="EAP-TLS 网络接入">EAP-TLS 网络接入</Option>
          </Select>
          <Select 
            placeholder="选择状态" 
            style={{ width: 120 }}
            value={filters.status}
            onChange={(value) => setFilters(prev => ({ ...prev, status: value }))}
          >
            <Option value="all">全部状态</Option>
            <Option value="success">成功</Option>
            <Option value="failed">失败</Option>
          </Select>
        </Space>

        {error && (
          <Alert
            message="错误"
            description={error}
            type="error"
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}

        <Table
          columns={columns}
          dataSource={filteredHistory}
          loading={loading}
          rowKey={(record, index) => `${record.timestamp}-${index}`}
          pagination={{
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => `共 ${total} 条记录`,
            pageSize: 20,
            pageSizeOptions: ['10', '20', '50']
          }}
          scroll={{ x: 1000 }}
        />
      </Card>
    </div>
  )
}

export default AuthenticationHistory 