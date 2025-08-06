import React, { useState, useEffect } from 'react'
import { 
  Card, 
  Table, 
  Button, 
  Space, 
  Tag, 
  Typography, 
  Modal, 
  Form, 
  Input, 
  Select, 
  DatePicker,
  message,
  Popconfirm,
  Tooltip,
  Badge,
  Spin,
  Alert,
  Tabs,
  Descriptions
} from 'antd'
import {
  PlusOutlined,
  DownloadOutlined,
  StopOutlined,
  EyeOutlined,
  SafetyCertificateOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  ReloadOutlined,
  WarningOutlined
} from '@ant-design/icons'
import { fido2Api, certAbuseApi } from '../../services/api'
import dayjs from 'dayjs'

const { Title, Text } = Typography
const { Option } = Select
const { TabPane } = Tabs

interface Certificate {
  id: string
  name: string
  type: 'SSH' | 'EAP-TLS'
  user: string
  status: 'active' | 'expired' | 'revoked' | 'pending'
  issuedDate: string
  expiryDate: string
  serialNumber: string
  issuer: string
  publicKey?: string
  keyId?: string
}

interface AbuseRecord {
  id: string
  certificateId: string
  type: string
  description: string
  timestamp: string
  status: 'active' | 'resolved'
}

const CertificateManagement: React.FC = () => {
  const [certificates, setCertificates] = useState<Certificate[]>([])
  const [abuseRecords, setAbuseRecords] = useState<AbuseRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isModalVisible, setIsModalVisible] = useState(false)
  const [selectedCertificate, setSelectedCertificate] = useState<Certificate | null>(null)
  const [form] = Form.useForm()

  const fetchCertificates = async () => {
    try {
      setLoading(true)
      setError(null)
      const certData = await fido2Api.getCertificates()
      
      // 转换后端数据格式为前端格式
      const formattedCerts: Certificate[] = certData.map((cert: any) => ({
        id: cert.id,
        name: cert.cert_type === 'ssh' ? `${cert.user_username}的SSH证书` : `${cert.user_username}的EAP-TLS证书`,
        type: cert.cert_type === 'ssh' ? 'SSH' : 'EAP-TLS',
        user: cert.user_username || '未知用户',
        status: cert.revoked_at ? 'revoked' : (new Date(cert.expires_at) < new Date() ? 'expired' : 'active'),
        issuedDate: cert.issued_at || new Date().toISOString(),
        expiryDate: cert.expires_at || new Date(Date.now() + 86400000).toISOString(),
        serialNumber: cert.cert_serial || `CERT-${cert.id}`,
        issuer: cert.cert_type === 'ssh' ? 'PassSlayer-SSH-CA' : 'PassSlayer-EAP-TLS-CA',
        publicKey: cert.public_key_fingerprint,
        keyId: cert.id
      }))
      
      setCertificates(formattedCerts)
    } catch (err) {
      setError('获取证书列表失败')
      console.error('Fetch certificates error:', err)
    } finally {
      setLoading(false)
    }
  }

  const fetchAbuseRecords = async () => {
    try {
      const abuseData = await certAbuseApi.getBanned()
      setAbuseRecords(abuseData.map((record: any) => ({
        id: record.id,
        certificateId: record.certificate_id,
        type: record.type,
        description: record.reason,
        timestamp: record.timestamp,
        status: record.status
      })))
    } catch (err) {
      console.error('Fetch abuse records error:', err)
    }
  }

  useEffect(() => {
    fetchCertificates()
    fetchAbuseRecords()
  }, [])

  const handleIssueCertificate = () => {
    form.resetFields()
    setIsModalVisible(true)
  }

  const handleViewCertificate = async (cert: Certificate) => {
    try {
      setSelectedCertificate(cert)
    } catch (err) {
      message.error('获取证书详情失败')
      console.error('Get certificate detail error:', err)
    }
  }

  const handleRevokeCertificate = async (certId: string) => {
    try {
      // TODO: 实现证书吊销功能
      message.success('证书吊销功能待实现')
      fetchCertificates()
    } catch (err) {
      message.error('证书吊销失败')
      console.error('Revoke certificate error:', err)
    }
  }

  const handleDownloadCertificate = async (certId: string) => {
    try {
      const cert = certificates.find(c => c.id === certId)
      if (!cert) return

      // 创建下载链接
      const blob = new Blob([cert.publicKey || ''], { type: 'text/plain' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${cert.name}-${cert.serialNumber}.pub`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      
      message.success('证书下载成功')
    } catch (err) {
      message.error('证书下载失败')
      console.error('Download certificate error:', err)
    }
  }

  const handleModalOk = async () => {
    try {
      const values = await form.validateFields()
      
      // TODO: 实现证书签发功能
      message.success('证书签发功能待实现')
      setIsModalVisible(false)
      fetchCertificates()
    } catch (err) {
      message.error('证书签发失败')
      console.error('Issue certificate error:', err)
    }
  }

  const getStatusColor = (status: string) => {
    const statusMap = {
      active: 'success',
      expired: 'error',
      revoked: 'error',
      pending: 'processing'
    }
    return statusMap[status as keyof typeof statusMap] || 'default'
  }

  const getStatusText = (status: string) => {
    const statusMap = {
      active: '有效',
      expired: '已过期',
      revoked: '已吊销',
      pending: '待审核'
    }
    return statusMap[status as keyof typeof statusMap] || status
  }

  const certificateColumns = [
    {
      title: '证书名称',
      dataIndex: 'name',
      key: 'name',
      render: (name: string, record: Certificate) => (
        <Space>
          <SafetyCertificateOutlined />
          <div>
            <div><Text strong>{name}</Text></div>
            <div><Text type="secondary">序列号: {record.serialNumber}</Text></div>
          </div>
        </Space>
      )
    },
    {
      title: '用户',
      dataIndex: 'user',
      key: 'user',
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      render: (type: string) => (
        <Tag color={type === 'SSH' ? 'blue' : 'green'}>{type}</Tag>
      )
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Badge 
          status={getStatusColor(status) as any} 
          text={getStatusText(status)} 
        />
      )
    },
    {
      title: '签发时间',
      dataIndex: 'issuedDate',
      key: 'issuedDate',
      render: (date: string) => (
        <Text>{dayjs(date).format('YYYY-MM-DD HH:mm')}</Text>
      )
    },
    {
      title: '过期时间',
      dataIndex: 'expiryDate',
      key: 'expiryDate',
      render: (date: string) => (
        <Text type={dayjs(date).isBefore(dayjs()) ? 'danger' : 'secondary'}>
          {dayjs(date).format('YYYY-MM-DD HH:mm')}
        </Text>
      )
    },
    {
      title: '操作',
      key: 'actions',
      render: (record: Certificate) => (
        <Space>
          <Tooltip title="查看详情">
            <Button
              type="text"
              icon={<EyeOutlined />}
              onClick={() => handleViewCertificate(record)}
            />
          </Tooltip>
          <Tooltip title="下载证书">
            <Button
              type="text"
              icon={<DownloadOutlined />}
              onClick={() => handleDownloadCertificate(record.id)}
            />
          </Tooltip>
          {record.status === 'active' && (
            <Popconfirm
              title="确定要吊销这个证书吗？"
              description="吊销后无法恢复，请谨慎操作。"
              onConfirm={() => handleRevokeCertificate(record.id)}
              okText="确定"
              cancelText="取消"
            >
              <Tooltip title="吊销证书">
                <Button
                  type="text"
                  danger
                  icon={<StopOutlined />}
                />
              </Tooltip>
            </Popconfirm>
          )}
        </Space>
      )
    }
  ]

  const abuseColumns = [
    {
      title: '证书ID',
      dataIndex: 'certificateId',
      key: 'certificateId',
    },
    {
      title: '异常类型',
      dataIndex: 'type',
      key: 'type',
      render: (type: string) => (
        <Tag color="red" icon={<WarningOutlined />}>{type}</Tag>
      )
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
    },
    {
      title: '时间',
      dataIndex: 'timestamp',
      key: 'timestamp',
      render: (timestamp: string) => (
        <Text>{dayjs(timestamp).format('YYYY-MM-DD HH:mm:ss')}</Text>
      )
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Tag color={status === 'active' ? 'red' : 'green'}>
          {status === 'active' ? '活跃' : '已解决'}
        </Tag>
      )
    }
  ]

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '50px' }}>
        <Spin size="large" />
        <div style={{ marginTop: '16px' }}>加载证书数据...</div>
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
          <ReloadOutlined onClick={fetchCertificates} style={{ cursor: 'pointer' }} />
        }
      />
    )
  }

  return (
    <div style={{ padding: '24px' }}>
      <div style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Title level={2}>证书管理</Title>
        <Space>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => {
              fetchCertificates()
              fetchAbuseRecords()
            }}
            loading={loading}
          >
            刷新
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={handleIssueCertificate}
          >
            签发证书
          </Button>
        </Space>
      </div>

      <Tabs defaultActiveKey="certificates">
        <TabPane tab="证书列表" key="certificates">
          <Card>
            <Table
              columns={certificateColumns}
              dataSource={certificates}
              rowKey="id"
              pagination={{
                showSizeChanger: true,
                showQuickJumper: true,
                showTotal: (total, range) => `第 ${range[0]}-${range[1]} 条，共 ${total} 条`,
              }}
            />
          </Card>
        </TabPane>

        <TabPane tab="异常检测" key="abuse">
          <Card>
            <Table
              columns={abuseColumns}
              dataSource={abuseRecords}
              rowKey="id"
              pagination={{
                showSizeChanger: true,
                showQuickJumper: true,
                showTotal: (total, range) => `第 ${range[0]}-${range[1]} 条，共 ${total} 条`,
              }}
            />
          </Card>
        </TabPane>
      </Tabs>

      {/* 签发证书模态框 */}
      <Modal
        title="签发SSH证书"
        open={isModalVisible}
        onOk={handleModalOk}
        onCancel={() => setIsModalVisible(false)}
        width={600}
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{ keyType: 'rsa', validHours: 24 }}
        >
          <Form.Item
            name="username"
            label="用户名"
            rules={[{ required: true, message: '请输入用户名' }]}
          >
            <Input placeholder="请输入用户名" />
          </Form.Item>

          <Form.Item
            name="keyType"
            label="密钥类型"
            rules={[{ required: true, message: '请选择密钥类型' }]}
          >
            <Select placeholder="请选择密钥类型">
              <Option value="rsa">RSA</Option>
              <Option value="ecdsa">ECDSA</Option>
              <Option value="ed25519">Ed25519</Option>
            </Select>
          </Form.Item>

          <Form.Item
            name="validHours"
            label="有效期（小时）"
            rules={[{ required: true, message: '请输入有效期' }]}
          >
            <Input type="number" placeholder="请输入有效期（小时）" />
          </Form.Item>

          <Form.Item
            name="principals"
            label="主体（逗号分隔）"
          >
            <Input placeholder="例如: user,admin,root" />
          </Form.Item>

          <Form.Item
            name="extensions"
            label="扩展（逗号分隔）"
          >
            <Input placeholder="例如: permit-pty,permit-port-forwarding" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 证书详情模态框 */}
      <Modal
        title="证书详情"
        open={!!selectedCertificate}
        onCancel={() => setSelectedCertificate(null)}
        footer={null}
        width={800}
      >
        {selectedCertificate && (
          <Descriptions bordered column={2}>
            <Descriptions.Item label="证书名称">{selectedCertificate.name}</Descriptions.Item>
            <Descriptions.Item label="序列号">{selectedCertificate.serialNumber}</Descriptions.Item>
            <Descriptions.Item label="用户">{selectedCertificate.user}</Descriptions.Item>
            <Descriptions.Item label="类型">{selectedCertificate.type}</Descriptions.Item>
            <Descriptions.Item label="状态">
              <Badge status={getStatusColor(selectedCertificate.status) as any} text={getStatusText(selectedCertificate.status)} />
            </Descriptions.Item>
            <Descriptions.Item label="签发者">{selectedCertificate.issuer}</Descriptions.Item>
            <Descriptions.Item label="签发时间">{dayjs(selectedCertificate.issuedDate).format('YYYY-MM-DD HH:mm:ss')}</Descriptions.Item>
            <Descriptions.Item label="过期时间">{dayjs(selectedCertificate.expiryDate).format('YYYY-MM-DD HH:mm:ss')}</Descriptions.Item>
            <Descriptions.Item label="公钥" span={2}>
              <Input.TextArea
                value={selectedCertificate.publicKey}
                rows={4}
                readOnly
              />
            </Descriptions.Item>
          </Descriptions>
        )}
      </Modal>
    </div>
  )
}

export default CertificateManagement 