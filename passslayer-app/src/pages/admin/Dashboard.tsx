import React, { useState, useEffect } from 'react'
import { Row, Col, Card, Statistic, Table, Progress, Typography, Space, Tag, List, Spin, Alert } from 'antd'
import {
  UserOutlined,
  SafetyCertificateOutlined,
  CloudServerOutlined,
  AlertOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  ReloadOutlined
} from '@ant-design/icons'
import { sshApi, certAbuseApi, dubaApi, fido2Api } from '../../services/api'
import { useAuthStore } from '../../stores/authStore'

const { Title, Text } = Typography

interface SystemStats {
  totalUsers: number
  activeCertificates: number
  onlineServices: number
  securityAlerts: number
  certificateStats: {
    valid: number
    expiring: number
    expired: number
    pending: number
  }
  recentActivities: Array<{
    id: string
    user: string
    action: string
    service: string
    time: string
    status: 'success' | 'pending' | 'failed'
  }>
}

const AdminDashboard: React.FC = () => {
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<SystemStats | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { user } = useAuthStore()

  const fetchDashboardData = async () => {
    try {
      setLoading(true)
      setError(null)

      // 并行获取所有数据
      const [sshStats, certAbuseStats, dubaStats, users] = await Promise.allSettled([
        sshApi.getStats(),
        certAbuseApi.getAbuseStats(),
        dubaApi.getStats(),
        fido2Api.getUsers()
      ])

      // 构建统计数据
      const dashboardStats: SystemStats = {
        totalUsers: users.status === 'fulfilled' ? users.value.length : 0,
        activeCertificates: sshStats.status === 'fulfilled' ? sshStats.value.active || 0 : 0,
        onlineServices: 5, // 固定值，表示5个核心服务
        securityAlerts: certAbuseStats.status === 'fulfilled' ? certAbuseStats.value.alerts || 0 : 0,
        certificateStats: {
          valid: sshStats.status === 'fulfilled' ? sshStats.value.valid || 0 : 0,
          expiring: sshStats.status === 'fulfilled' ? sshStats.value.expiring || 0 : 0,
          expired: sshStats.status === 'fulfilled' ? sshStats.value.expired || 0 : 0,
          pending: sshStats.status === 'fulfilled' ? sshStats.value.pending || 0 : 0,
        },
        recentActivities: [
          {
            id: '1',
            user: user?.username || 'admin',
            action: '系统登录',
            service: 'WebAuthn',
            time: new Date().toLocaleString(),
            status: 'success'
          }
        ]
      }

      setStats(dashboardStats)
    } catch (err) {
      setError('获取仪表盘数据失败')
      console.error('Dashboard data fetch error:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDashboardData()
  }, [])

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '50px' }}>
        <Spin size="large" />
        <div style={{ marginTop: '16px' }}>加载仪表盘数据...</div>
      </div>
    )
  }

  if (error) {
    return (
      <Alert
        message="数据加载失败"
        description={error}
        type="error"
        action={
          <ReloadOutlined onClick={fetchDashboardData} style={{ cursor: 'pointer' }} />
        }
      />
    )
  }

  if (!stats) {
    return <Alert message="暂无数据" type="info" />
  }

  // 统计卡片数据
  const statCards = [
    {
      title: '总用户数',
      value: stats.totalUsers,
      icon: <UserOutlined style={{ fontSize: 24, color: '#1890ff' }} />,
      color: '#1890ff',
      trend: '+12%',
      trendIcon: <ArrowUpOutlined style={{ color: '#52c41a' }} />
    },
    {
      title: '活跃证书',
      value: stats.activeCertificates,
      icon: <SafetyCertificateOutlined style={{ fontSize: 24, color: '#52c41a' }} />,
      color: '#52c41a',
      trend: '+8%',
      trendIcon: <ArrowUpOutlined style={{ color: '#52c41a' }} />
    },
    {
      title: '在线服务',
      value: stats.onlineServices,
      icon: <CloudServerOutlined style={{ fontSize: 24, color: '#722ed1' }} />,
      color: '#722ed1',
      trend: '100%',
      trendIcon: <CheckCircleOutlined style={{ color: '#52c41a' }} />
    },
    {
      title: '安全告警',
      value: stats.securityAlerts,
      icon: <AlertOutlined style={{ fontSize: 24, color: '#ff4d4f' }} />,
      color: '#ff4d4f',
      trend: stats.securityAlerts > 0 ? `+${stats.securityAlerts}` : '0',
      trendIcon: stats.securityAlerts > 0 ? 
        <ExclamationCircleOutlined style={{ color: '#ff4d4f' }} /> :
        <CheckCircleOutlined style={{ color: '#52c41a' }} />
    }
  ]

  // 证书状态分布
  const certificateData = [
    { 
      type: '有效', 
      value: stats.certificateStats.valid, 
      color: '#52c41a', 
      percentage: `${((stats.certificateStats.valid / (stats.certificateStats.valid + stats.certificateStats.expiring + stats.certificateStats.expired + stats.certificateStats.pending)) * 100).toFixed(1)}%` 
    },
    { 
      type: '即将过期', 
      value: stats.certificateStats.expiring, 
      color: '#faad14', 
      percentage: `${((stats.certificateStats.expiring / (stats.certificateStats.valid + stats.certificateStats.expiring + stats.certificateStats.expired + stats.certificateStats.pending)) * 100).toFixed(1)}%` 
    },
    { 
      type: '已过期', 
      value: stats.certificateStats.expired, 
      color: '#ff4d4f', 
      percentage: `${((stats.certificateStats.expired / (stats.certificateStats.valid + stats.certificateStats.expiring + stats.certificateStats.expired + stats.certificateStats.pending)) * 100).toFixed(1)}%` 
    },
    { 
      type: '待审核', 
      value: stats.certificateStats.pending, 
      color: '#1890ff', 
      percentage: `${((stats.certificateStats.pending / (stats.certificateStats.valid + stats.certificateStats.expiring + stats.certificateStats.expired + stats.certificateStats.pending)) * 100).toFixed(1)}%` 
    }
  ]

  const getStatusTag = (status: string) => {
    const statusMap = {
      success: { color: 'success', icon: <CheckCircleOutlined /> },
      pending: { color: 'processing', icon: <ClockCircleOutlined /> },
      failed: { color: 'error', icon: <ExclamationCircleOutlined /> }
    }
    const config = statusMap[status as keyof typeof statusMap] || statusMap.pending
    return <Tag color={config.color} icon={config.icon}>{status}</Tag>
  }

  return (
    <div style={{ padding: '24px' }}>
      <div style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Title level={2}>系统仪表盘</Title>
        <ReloadOutlined 
          onClick={fetchDashboardData} 
          style={{ fontSize: '18px', cursor: 'pointer' }}
          spin={loading}
        />
      </div>

      {/* 统计卡片 */}
      <Row gutter={[16, 16]} style={{ marginBottom: '24px' }}>
        {statCards.map((stat, index) => (
          <Col xs={24} sm={12} lg={6} key={index}>
            <Card>
              <Statistic
                title={stat.title}
                value={stat.value}
                prefix={stat.icon}
                suffix={
                  <Space>
                    <Text type="secondary" style={{ fontSize: '12px' }}>
                      {stat.trend}
                    </Text>
                    {stat.trendIcon}
                  </Space>
                }
              />
            </Card>
          </Col>
        ))}
      </Row>

      <Row gutter={[16, 16]}>
        {/* 证书状态分布 */}
        <Col xs={24} lg={12}>
          <Card title="证书状态分布" style={{ height: '400px' }}>
            <div style={{ marginBottom: '16px' }}>
              {certificateData.map((item, index) => (
                <div key={index} style={{ marginBottom: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <Text>{item.type}</Text>
                    <Text strong>{item.value} ({item.percentage})</Text>
                  </div>
                  <Progress 
                    percent={parseFloat(item.percentage)} 
                    strokeColor={item.color}
                    showInfo={false}
                    size="small"
                  />
                </div>
              ))}
            </div>
          </Card>
        </Col>

        {/* 最近活动 */}
        <Col xs={24} lg={12}>
          <Card title="最近活动" style={{ height: '400px' }}>
            <List
              dataSource={stats.recentActivities}
              renderItem={(item) => (
                <List.Item>
                  <List.Item.Meta
                    title={
                      <Space>
                        <Text strong>{item.user}</Text>
                        <Text type="secondary">{item.action}</Text>
                      </Space>
                    }
                    description={
                      <Space>
                        <Text type="secondary">{item.service}</Text>
                        <Text type="secondary">{item.time}</Text>
                        {getStatusTag(item.status)}
                      </Space>
                    }
                  />
                </List.Item>
              )}
            />
          </Card>
        </Col>
      </Row>

      {/* 系统状态 */}
      <Row gutter={[16, 16]} style={{ marginTop: '24px' }}>
        <Col span={24}>
          <Card title="系统服务状态">
            <Row gutter={[16, 16]}>
              <Col xs={24} sm={12} md={6}>
                <Card size="small">
                  <Statistic
                    title="FIDO2 后端"
                    value="运行中"
                    valueStyle={{ color: '#52c41a' }}
                    prefix={<CheckCircleOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={24} sm={12} md={6}>
                <Card size="small">
                  <Statistic
                    title="SSH 证书服务"
                    value="运行中"
                    valueStyle={{ color: '#52c41a' }}
                    prefix={<CheckCircleOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={24} sm={12} md={6}>
                <Card size="small">
                  <Statistic
                    title="证书异常检测"
                    value="运行中"
                    valueStyle={{ color: '#52c41a' }}
                    prefix={<CheckCircleOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={24} sm={12} md={6}>
                <Card size="small">
                  <Statistic
                    title="DUBA 风险评估"
                    value="运行中"
                    valueStyle={{ color: '#52c41a' }}
                    prefix={<CheckCircleOutlined />}
                  />
                </Card>
              </Col>
            </Row>
          </Card>
        </Col>
      </Row>
    </div>
  )
}

export default AdminDashboard 