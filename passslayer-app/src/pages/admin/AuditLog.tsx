import React, { useState, useEffect } from 'react'
import { Card, Table, Tag, Typography, DatePicker, Select, Button, Space, Spin, Alert, Input } from 'antd'
import { SearchOutlined, DownloadOutlined, ReloadOutlined } from '@ant-design/icons'
import { fido2Api } from '../../services/api'
import dayjs from 'dayjs'

const { Title, Text } = Typography
const { RangePicker } = DatePicker
const { Option } = Select

interface LogEntry {
  id: string
  log_type: string
  username: string
  action: string
  success: boolean
  timestamp: string
  ip_address: string
  user_agent: string
  risk_score?: number
  details: string
}

const AuditLog: React.FC = () => {
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filters, setFilters] = useState({
    dateRange: null as any,
    service: 'all',
    status: 'all',
    search: ''
  })

  const fetchLogs = async () => {
    try {
      setLoading(true)
      setError(null)
      const logData = await fido2Api.getLogs()
      setLogs(logData)
    } catch (err) {
      setError('获取日志失败')
      console.error('Fetch logs error:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchLogs()
  }, [])

  const getServiceName = (logType: string) => {
    const serviceMap: { [key: string]: string } = {
      'auth': 'WebAuthn',
      'cert_ssh': 'SSH',
      'cert_eap_tls': 'EAP-TLS'
    }
    return serviceMap[logType] || logType
  }

  const getActionName = (action: string) => {
    const actionMap: { [key: string]: string } = {
      'WebAuthn认证': '用户登录',
      'SSH证书签发': '证书申请',
      'EAP-TLS证书签发': '证书申请'
    }
    return actionMap[action] || action
  }

  const filteredLogs = logs.filter(log => {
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

    // 搜索过滤
    if (filters.search) {
      const searchLower = filters.search.toLowerCase()
      return (
        log.username.toLowerCase().includes(searchLower) ||
        log.action.toLowerCase().includes(searchLower) ||
        log.ip_address.toLowerCase().includes(searchLower) ||
        log.details.toLowerCase().includes(searchLower)
      )
    }

    return true
  })

  const handleExport = () => {
    const csvContent = [
      ['用户', '操作', '服务', 'IP地址', '时间', '状态', '详情'].join(','),
      ...filteredLogs.map(log => [
        log.username,
        getActionName(log.action),
        getServiceName(log.log_type),
        log.ip_address,
        dayjs(log.timestamp).format('YYYY-MM-DD HH:mm:ss'),
        log.success ? '成功' : '失败',
        log.details
      ].join(','))
    ].join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `audit_logs_${dayjs().format('YYYY-MM-DD')}.csv`
    link.click()
  }

  const columns = [
    {
      title: '用户',
      dataIndex: 'username',
      key: 'username',
      width: 120,
    },
    {
      title: '操作',
      dataIndex: 'action',
      key: 'action',
      width: 120,
      render: (action: string) => getActionName(action)
    },
    {
      title: '服务',
      dataIndex: 'log_type',
      key: 'log_type',
      width: 100,
      render: (logType: string) => getServiceName(logType)
    },
    {
      title: 'IP地址',
      dataIndex: 'ip_address',
      key: 'ip_address',
      width: 120,
    },
    {
      title: '时间',
      dataIndex: 'timestamp',
      key: 'timestamp',
      width: 160,
      render: (timestamp: string) => dayjs(timestamp).format('YYYY-MM-DD HH:mm:ss')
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
        <Title level={3}>审计日志</Title>
        <Text type="secondary">查看系统操作审计记录</Text>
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
            style={{ width: 150 }}
            value={filters.service}
            onChange={(value) => setFilters(prev => ({ ...prev, service: value }))}
          >
            <Option value="all">全部服务</Option>
            <Option value="EAP-TLS">EAP-TLS</Option>
            <Option value="WebAuthn">WebAuthn</Option>
            <Option value="SSH">SSH</Option>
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
          <Input
            placeholder="搜索用户、操作、IP等"
            style={{ width: 200 }}
            value={filters.search}
            onChange={(e) => setFilters(prev => ({ ...prev, search: e.target.value }))}
            prefix={<SearchOutlined />}
          />
          <Button 
            type="primary" 
            icon={<ReloadOutlined />}
            onClick={fetchLogs}
            loading={loading}
          >
            刷新
          </Button>
          <Button 
            icon={<DownloadOutlined />}
            onClick={handleExport}
            disabled={filteredLogs.length === 0}
          >
            导出
          </Button>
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
          dataSource={filteredLogs}
          loading={loading}
          rowKey="id"
          pagination={{
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => `共 ${total} 条记录`,
            pageSize: 20,
            pageSizeOptions: ['10', '20', '50', '100']
          }}
          scroll={{ x: 1200 }}
        />
      </Card>
    </div>
  )
}

export default AuditLog 