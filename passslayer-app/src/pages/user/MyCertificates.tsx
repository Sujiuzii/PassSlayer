import React from 'react'
import { Card, Table, Tag, Typography, Space, Button } from 'antd'
import { DownloadOutlined, EyeOutlined } from '@ant-design/icons'

const { Title, Text } = Typography

const MyCertificates: React.FC = () => {
  const certificates = [
    {
      key: '1',
      name: '我的EAP-TLS证书',
      type: 'EAP-TLS',
      status: 'active',
      issuedDate: '2024-01-01',
      expiryDate: '2025-01-01',
      serialNumber: 'EAP-2024-001'
    },
    {
      key: '2',
      name: '我的WebAuthn证书',
      type: 'WebAuthn',
      status: 'active',
      issuedDate: '2024-01-05',
      expiryDate: '2024-07-05',
      serialNumber: 'WEB-2024-002'
    },
    {
      key: '3',
      name: '我的SSH证书',
      type: 'SSH',
      status: 'expired',
      issuedDate: '2023-06-01',
      expiryDate: '2024-01-01',
      serialNumber: 'SSH-2023-003'
    }
  ]

  const columns = [
    {
      title: '证书名称',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      render: (type: string) => (
        <Tag color={
          type === 'EAP-TLS' ? 'blue' : 
          type === 'WebAuthn' ? 'green' : 
          'purple'
        }>
          {type}
        </Tag>
      )
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Tag color={status === 'active' ? 'green' : 'red'}>
          {status === 'active' ? '有效' : '已过期'}
        </Tag>
      )
    },
    {
      title: '颁发日期',
      dataIndex: 'issuedDate',
      key: 'issuedDate',
    },
    {
      title: '过期日期',
      dataIndex: 'expiryDate',
      key: 'expiryDate',
    },
    {
      title: '操作',
      key: 'action',
      render: () => (
        <Space>
          <Button type="text" icon={<EyeOutlined />}>查看</Button>
          <Button type="text" icon={<DownloadOutlined />}>下载</Button>
        </Space>
      )
    }
  ]

  return (
    <div>
      <div className="page-header">
        <Title level={3}>我的证书</Title>
        <Text type="secondary">查看和管理您的所有证书</Text>
      </div>

      <Card>
        <Table
          columns={columns}
          dataSource={certificates}
          pagination={false}
        />
      </Card>
    </div>
  )
}

export default MyCertificates 