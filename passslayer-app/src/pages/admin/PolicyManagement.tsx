import React, { useState } from 'react'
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
  message,
  Popconfirm,
  Tooltip,
  Badge
} from 'antd'
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  SafetyCertificateOutlined
} from '@ant-design/icons'

const { Title, Text } = Typography
const { Option } = Select
const { TextArea } = Input

interface Policy {
  id: string
  name: string
  type: 'network' | 'application' | 'infrastructure'
  description: string
  status: 'active' | 'inactive'
  priority: 'high' | 'medium' | 'low'
  createdAt: string
  updatedAt: string
  rules: string[]
}

const PolicyManagement: React.FC = () => {
  const [policies, setPolicies] = useState<Policy[]>([
    {
      id: '1',
      name: 'EAP-TLS 设备认证策略',
      type: 'network',
      description: '控制设备通过EAP-TLS进行网络接入的认证策略',
      status: 'active',
      priority: 'high',
      createdAt: '2024-01-01',
      updatedAt: '2024-01-15',
      rules: ['设备证书必须有效', '设备必须来自可信网络', '证书有效期不少于30天']
    },
    {
      id: '2',
      name: 'WebAuthn 单点登录策略',
      type: 'application',
      description: '管理WebAuthn/Passkey单点登录的认证策略',
      status: 'active',
      priority: 'high',
      createdAt: '2024-01-05',
      updatedAt: '2024-01-10',
      rules: ['用户必须注册WebAuthn设备', '支持多因素认证', '会话超时时间30分钟']
    },
    {
      id: '3',
      name: 'SSH 最小权限策略',
      type: 'infrastructure',
      description: 'SSH反向隧道的最小权限访问控制策略',
      status: 'active',
      priority: 'medium',
      createdAt: '2024-01-08',
      updatedAt: '2024-01-12',
      rules: ['基于用户身份的最小权限', '短期证书有效期24小时', '禁止root用户直接登录']
    },
    {
      id: '4',
      name: '测试策略',
      type: 'network',
      description: '用于测试的策略',
      status: 'inactive',
      priority: 'low',
      createdAt: '2024-01-15',
      updatedAt: '2024-01-15',
      rules: ['仅用于测试环境']
    }
  ])

  const [isModalVisible, setIsModalVisible] = useState(false)
  const [editingPolicy, setEditingPolicy] = useState<Policy | null>(null)
  const [form] = Form.useForm()

  const handleAddPolicy = () => {
    setEditingPolicy(null)
    form.resetFields()
    setIsModalVisible(true)
  }

  const handleEditPolicy = (policy: Policy) => {
    setEditingPolicy(policy)
    form.setFieldsValue({
      ...policy,
      rules: policy.rules.join('\n')
    })
    setIsModalVisible(true)
  }

  const handleDeletePolicy = (policyId: string) => {
    setPolicies(policies.filter(policy => policy.id !== policyId))
    message.success('策略删除成功')
  }

  const handleToggleStatus = (policyId: string) => {
    setPolicies(policies.map(policy => 
      policy.id === policyId 
        ? { ...policy, status: policy.status === 'active' ? 'inactive' : 'active' }
        : policy
    ))
    message.success('策略状态更新成功')
  }

  const handleModalOk = async () => {
    try {
      const values = await form.validateFields()
      const rules = values.rules.split('\n').filter((rule: string) => rule.trim())
      
      if (editingPolicy) {
        // 编辑策略
        setPolicies(policies.map(policy => 
          policy.id === editingPolicy.id 
            ? { 
                ...policy, 
                ...values, 
                rules,
                updatedAt: new Date().toISOString().split('T')[0]
              }
            : policy
        ))
        message.success('策略更新成功')
      } else {
        // 新增策略
        const newPolicy: Policy = {
          id: Date.now().toString(),
          ...values,
          rules,
          status: 'active',
          createdAt: new Date().toISOString().split('T')[0],
          updatedAt: new Date().toISOString().split('T')[0]
        }
        setPolicies([...policies, newPolicy])
        message.success('策略创建成功')
      }
      setIsModalVisible(false)
    } catch (error) {
      console.error('表单验证失败:', error)
    }
  }

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'network': return 'blue'
      case 'application': return 'green'
      case 'infrastructure': return 'purple'
      default: return 'default'
    }
  }

  const getTypeText = (type: string) => {
    switch (type) {
      case 'network': return '网络层'
      case 'application': return '应用层'
      case 'infrastructure': return '基础设施层'
      default: return '未知'
    }
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'red'
      case 'medium': return 'orange'
      case 'low': return 'green'
      default: return 'default'
    }
  }

  const columns = [
    {
      title: '策略名称',
      dataIndex: 'name',
      key: 'name',
      render: (name: string, record: Policy) => (
        <div>
          <div>{name}</div>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {record.description}
          </Text>
        </div>
      )
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      render: (type: string) => (
        <Tag color={getTypeColor(type)} icon={<SafetyCertificateOutlined />}>
          {getTypeText(type)}
        </Tag>
      )
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      render: (priority: string) => (
        <Tag color={getPriorityColor(priority)}>
          {priority === 'high' ? '高' : priority === 'medium' ? '中' : '低'}
        </Tag>
      )
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Badge 
          status={status === 'active' ? 'success' : 'default'} 
          text={status === 'active' ? '启用' : '禁用'} 
        />
      )
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      key: 'updatedAt',
    },
    {
      title: '操作',
      key: 'action',
      render: (record: Policy) => (
        <Space size="small">
          <Tooltip title="编辑策略">
            <Button
              type="text"
              icon={<EditOutlined />}
              onClick={() => handleEditPolicy(record)}
            />
          </Tooltip>
          <Tooltip title={record.status === 'active' ? '禁用策略' : '启用策略'}>
            <Button
              type="text"
              icon={record.status === 'active' ? <CloseCircleOutlined /> : <CheckCircleOutlined />}
              onClick={() => handleToggleStatus(record.id)}
            />
          </Tooltip>
          <Popconfirm
            title="确定要删除这个策略吗？"
            onConfirm={() => handleDeletePolicy(record.id)}
            okText="确定"
            cancelText="取消"
          >
            <Tooltip title="删除策略">
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
              />
            </Tooltip>
          </Popconfirm>
        </Space>
      )
    }
  ]

  return (
    <div>
      <div className="page-header">
        <Title level={3}>策略管理</Title>
        <Text type="secondary">管理零信任认证策略和访问控制规则</Text>
      </div>

      <Card>
        <div style={{ marginBottom: 16 }}>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={handleAddPolicy}
          >
            新增策略
          </Button>
        </div>

        <Table
          columns={columns}
          dataSource={policies}
          rowKey="id"
          pagination={{
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => `共 ${total} 条记录`
          }}
        />
      </Card>

      <Modal
        title={editingPolicy ? '编辑策略' : '新增策略'}
        open={isModalVisible}
        onOk={handleModalOk}
        onCancel={() => setIsModalVisible(false)}
        width={700}
      >
        <Form
          form={form}
          layout="vertical"
        >
          <Form.Item
            name="name"
            label="策略名称"
            rules={[{ required: true, message: '请输入策略名称' }]}
          >
            <Input placeholder="请输入策略名称" />
          </Form.Item>

          <Form.Item
            name="type"
            label="策略类型"
            rules={[{ required: true, message: '请选择策略类型' }]}
          >
            <Select placeholder="请选择策略类型">
              <Option value="network">网络层策略</Option>
              <Option value="application">应用层策略</Option>
              <Option value="infrastructure">基础设施层策略</Option>
            </Select>
          </Form.Item>

          <Form.Item
            name="description"
            label="策略描述"
            rules={[{ required: true, message: '请输入策略描述' }]}
          >
            <TextArea 
              rows={3}
              placeholder="请输入策略描述" 
            />
          </Form.Item>

          <Form.Item
            name="priority"
            label="优先级"
            rules={[{ required: true, message: '请选择优先级' }]}
          >
            <Select placeholder="请选择优先级">
              <Option value="high">高</Option>
              <Option value="medium">中</Option>
              <Option value="low">低</Option>
            </Select>
          </Form.Item>

          <Form.Item
            name="rules"
            label="策略规则"
            rules={[{ required: true, message: '请输入策略规则' }]}
          >
            <TextArea 
              rows={4}
              placeholder="请输入策略规则，每行一条规则" 
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

export default PolicyManagement 