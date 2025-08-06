import React, { useState, useEffect } from 'react'
import { Row, Col, Card, Statistic, Table, Typography, Space, Tag, Progress, Spin, Alert } from 'antd'
import {
  SafetyCertificateOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  UserOutlined,
  ReloadOutlined
} from '@ant-design/icons'
import { useAuthStore } from '../../stores/authStore'
import { sshApi, authHistoryApi } from '../../services/api'

const { Title, Text } = Typography

interface UserStats {
  totalCertificates: number
  validCertificates: number
  pendingCertificates: number
  expiringCertificates: number
  recentAuths: Array<{
    id: string
    service: string
    time: string
    status: 'success' | 'failed'
    ip: string
  }>
}

const UserDashboard: React.FC = () => {
  const { user } = useAuthStore()
  const [stats, setStats] = useState<UserStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchUserData = async () => {
    if (!user) return

    try {
      setLoading(true)
      setError(null)

      // 并行获取用户数据
      const [userCerts, authHistory] = await Promise.allSettled([
        sshApi.getUserCertificates(user.id),
        authHistoryApi.getHistory(user.id)
      ])

      const certificates = userCerts.status === 'fulfilled' ? userCerts.value : []
      const history = authHistory.status === 'fulfilled' ? authHistory.value.records : []

      const userStats: UserStats = {
        totalCertificates: certificates.length,
        validCertificates: certificates.filter((cert: any) => cert.status === 'active').length,
        pendingCertificates: certificates.filter((cert: any) => cert.status === 'pending').length,
        expiringCertificates: certificates.filter((cert: any) => {
          const expiryDate = new Date(cert.expires_at)
          const now = new Date()
          const daysUntilExpiry = (expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
          return daysUntilExpiry <= 30 && daysUntilExpiry > 0
        }).length,
        recentAuths: history.map((auth: any) => ({
          id: auth.id,
          service: auth.type,
          time: auth.timestamp,
          status: auth.status,
          ip: auth.ip
        }))
      }

      setStats(userStats)
    } catch (err) {
      setError('获取用户数据失败')
      console.error('Fetch user data error:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchUserData()
  }, [user])

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '50px' }}>
        <Spin size="large" />
        <div style={{ marginTop: '16px' }}>加载用户数据...</div>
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
          <ReloadOutlined onClick={fetchUserData} style={{ cursor: 'pointer' }} />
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
      title: '我的证书',
      value: stats.totalCertificates,
      icon: <SafetyCertificateOutlined style={{ fontSize: 24, color: '#1890ff' }} />,
      color: '#1890ff'
    },
    {
      title: '有效证书',
      value: stats.validCertificates,
      icon: <CheckCircleOutlined style={{ fontSize: 24, color: '#52c41a' }} />,
      color: '#52c41a'
    },
    {
      title: '待审核',
      value: stats.pendingCertificates,
      icon: <ClockCircleOutlined style={{ fontSize: 24, color: '#faad14' }} />,
      color: '#faad14'
    },
    {
      title: '即将过期',
      value: stats.expiringCertificates,
      icon: <ExclamationCircleOutlined style={{ fontSize: 24, color: '#ff4d4f' }} />,
      color: '#ff4d4f'
    }
  ]

  const authColumns = [
    {
      title: '服务',
      dataIndex: 'service',
      key: 'service',
      render: (service: string) => {
        const serviceMap: { [key: string]: string } = {
          'WebAuthn': 'WebAuthn 应用登录',
          'SSH': 'SSH 服务器访问',
          'EAP-TLS': 'EAP-TLS 网络接入'
        }
        return serviceMap[service] || service
      }
    },
    {
      title: '时间',
      dataIndex: 'time',
      key: 'time',
      render: (time: string) => new Date(time).toLocaleString()
    },
    {
      title: 'IP地址',
      dataIndex: 'ip',
      key: 'ip',
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Tag color={status === 'success' ? 'success' : 'error'}>
          {status === 'success' ? '成功' : '失败'}
        </Tag>
      )
    }
  ]

  return (
    <div style={{ padding: '24px' }}>
      <div style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Title level={2}>欢迎回来，{user?.username}！</Title>
        <ReloadOutlined 
          onClick={fetchUserData} 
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
                valueStyle={{ color: stat.color }}
              />
            </Card>
          </Col>
        ))}
      </Row>

      <Row gutter={[16, 16]}>
        {/* 用户信息 */}
        <Col xs={24} lg={8}>
          <Card title="个人信息" style={{ height: '300px' }}>
            <div style={{ textAlign: 'center', padding: '20px 0' }}>
              <UserOutlined style={{ fontSize: '48px', color: '#1890ff', marginBottom: '16px' }} />
              <div>
                <Title level={4}>{user?.username}</Title>
                <Text type="secondary">{user?.email}</Text>
              </div>
            </div>
            <div style={{ marginTop: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <Text>角色：</Text>
                <Tag color={user?.role === 'admin' ? 'red' : 'blue'}>
                  {user?.role === 'admin' ? '管理员' : '普通用户'}
                </Tag>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <Text>部门：</Text>
                <Text type="secondary">{user?.department || '未分配'}</Text>
              </div>
            </div>
          </Card>
        </Col>

        {/* 证书状态 */}
        <Col xs={24} lg={8}>
          <Card title="证书状态" style={{ height: '300px' }}>
            <div style={{ marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <Text>有效证书</Text>
                <Text strong>{stats.validCertificates}</Text>
              </div>
              <Progress 
                percent={stats.totalCertificates > 0 ? (stats.validCertificates / stats.totalCertificates) * 100 : 0} 
                strokeColor="#52c41a"
                showInfo={false}
              />
            </div>
            <div style={{ marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <Text>即将过期</Text>
                <Text strong>{stats.expiringCertificates}</Text>
              </div>
              <Progress 
                percent={stats.totalCertificates > 0 ? (stats.expiringCertificates / stats.totalCertificates) * 100 : 0} 
                strokeColor="#faad14"
                showInfo={false}
              />
            </div>
            <div style={{ marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <Text>待审核</Text>
                <Text strong>{stats.pendingCertificates}</Text>
              </div>
              <Progress 
                percent={stats.totalCertificates > 0 ? (stats.pendingCertificates / stats.totalCertificates) * 100 : 0} 
                strokeColor="#1890ff"
                showInfo={false}
              />
            </div>
          </Card>
        </Col>

        {/* 快速操作 */}
        <Col xs={24} lg={8}>
          <Card title="快速操作" style={{ height: '300px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <Card size="small" style={{ cursor: 'pointer' }} onClick={() => window.location.href = '/user/certificates'}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <SafetyCertificateOutlined style={{ marginRight: '8px', color: '#1890ff' }} />
                  <Text>查看我的证书</Text>
                </div>
              </Card>
              <Card size="small" style={{ cursor: 'pointer' }} onClick={() => window.location.href = '/user/apply'}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <SafetyCertificateOutlined style={{ marginRight: '8px', color: '#52c41a' }} />
                  <Text>申请新证书</Text>
                </div>
              </Card>
              <Card size="small" style={{ cursor: 'pointer' }} onClick={() => window.location.href = '/user/history'}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <ClockCircleOutlined style={{ marginRight: '8px', color: '#faad14' }} />
                  <Text>认证历史</Text>
                </div>
              </Card>
              <Card size="small" style={{ cursor: 'pointer' }} onClick={() => window.location.href = '/user/profile'}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <UserOutlined style={{ marginRight: '8px', color: '#722ed1' }} />
                  <Text>个人资料</Text>
                </div>
              </Card>
            </div>
          </Card>
        </Col>
      </Row>

      {/* 最近认证记录 */}
      <Row style={{ marginTop: '24px' }}>
        <Col span={24}>
          <Card title="最近认证记录">
            <Table
              columns={authColumns}
              dataSource={stats.recentAuths}
              rowKey="id"
              pagination={false}
              size="small"
            />
          </Card>
        </Col>
      </Row>
    </div>
  )
}

export default UserDashboard 