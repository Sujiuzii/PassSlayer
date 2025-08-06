import React from 'react'
import { Card, Table, Tag, Typography, Space, Button, Progress } from 'antd'
import { CloudServerOutlined, CheckCircleOutlined, CloseCircleOutlined } from '@ant-design/icons'

const { Title, Text } = Typography

const ServiceManagement: React.FC = () => {
  const services = [
    {
      key: '1',
      name: 'EAP-TLS 认证服务',
      type: 'Network',
      status: 'running',
      uptime: '99.5%',
      connections: 1256,
      health: 95
    },
    {
      key: '2',
      name: 'WebAuthn 认证服务',
      type: 'Application',
      status: 'running',
      uptime: '98.8%',
      connections: 892,
      health: 88
    },
    {
      key: '3',
      name: 'SSH 隧道服务',
      type: 'Infrastructure',
      status: 'running',
      uptime: '99.2%',
      connections: 445,
      health: 92
    }
  ]

  const columns = [
    {
      title: '服务名称',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      render: (type: string) => (
        <Tag color={
          type === 'Network' ? 'blue' : 
          type === 'Application' ? 'green' : 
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
        <Tag color="green" icon={<CheckCircleOutlined />}>
          运行中
        </Tag>
      )
    },
    {
      title: '运行时间',
      dataIndex: 'uptime',
      key: 'uptime',
    },
    {
      title: '连接数',
      dataIndex: 'connections',
      key: 'connections',
    },
    {
      title: '健康度',
      dataIndex: 'health',
      key: 'health',
      render: (health: number) => (
        <Progress percent={health} size="small" />
      )
    },
    {
      title: '操作',
      key: 'action',
      render: () => (
        <Space>
          <Button type="text" size="small">重启</Button>
          <Button type="text" size="small">配置</Button>
        </Space>
      )
    }
  ]

  return (
    <div>
      <div className="page-header">
        <Title level={3}>服务管理</Title>
        <Text type="secondary">管理零信任认证体系的核心服务</Text>
      </div>

      <Card>
        <Table
          columns={columns}
          dataSource={services}
          pagination={false}
        />
      </Card>
    </div>
  )
}

export default ServiceManagement 