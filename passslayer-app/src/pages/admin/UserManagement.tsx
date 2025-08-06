import React, { useState, useEffect } from 'react'
import { 
  Card, 
  Table, 
  Button, 
  Space, 
  Modal, 
  Form, 
  Input, 
  Select, 
  Tag, 
  Avatar, 
  Typography,
  message,
  Popconfirm,
  Tooltip,
  Spin,
  Alert
} from 'antd'
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  UserOutlined,
  LockOutlined,
  UnlockOutlined,
  ReloadOutlined
} from '@ant-design/icons'
import { fido2Api } from '../../services/api'

const { Title, Text } = Typography
const { Option } = Select

interface User {
  id: string
  username: string
  email: string
  department?: string
  role: 'admin' | 'user'
  status: 'active' | 'inactive' | 'locked'
  lastLogin?: string
  createdAt?: string
  avatar?: string
}

const UserManagement: React.FC = () => {
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isModalVisible, setIsModalVisible] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [form] = Form.useForm()

  const fetchUsers = async () => {
    try {
      setLoading(true)
      setError(null)
      const userData = await fido2Api.getUsers()
      
      // 转换后端数据格式为前端格式
      const formattedUsers: User[] = userData.map((user: any) => ({
        id: user.id,
        username: user.username,
        email: user.email || `${user.username}@example.com`,
        department: user.department || '未分配',
        role: Array.isArray(user.roles) && user.roles.includes('admin') ? 'admin' : 'user',
        status: user.status || 'active',
        lastLogin: user.last_login || '从未登录',
        createdAt: user.created_at || new Date().toISOString(),
        avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.username}`
      }))
      
      setUsers(formattedUsers)
    } catch (err) {
      setError('获取用户列表失败')
      console.error('Fetch users error:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchUsers()
  }, [])

  const handleAddUser = () => {
    setEditingUser(null)
    form.resetFields()
    setIsModalVisible(true)
  }

  const handleEditUser = (user: User) => {
    setEditingUser(user)
    form.setFieldsValue({
      username: user.username,
      email: user.email,
      department: user.department,
      role: user.role
    })
    setIsModalVisible(true)
  }

  const handleDeleteUser = async (userId: string) => {
    try {
      await fido2Api.deleteUser(userId)
      message.success('用户删除成功')
      fetchUsers()
    } catch (err) {
      message.error('用户删除失败')
      console.error('Delete user error:', err)
    }
  }

  const handleToggleStatus = async (userId: string) => {
    try {
      const user = users.find(u => u.id === userId)
      if (!user) return

      const newStatus = user.status === 'active' ? 'locked' : 'active'
      await fido2Api.updateUser(userId, { status: newStatus })
      
      message.success(`用户${newStatus === 'active' ? '解锁' : '锁定'}成功`)
      fetchUsers()
    } catch (err) {
      message.error('状态更新失败')
      console.error('Toggle status error:', err)
    }
  }

  const handleModalOk = async () => {
    try {
      const values = await form.validateFields()
      
      if (editingUser) {
        // 更新用户
        await fido2Api.updateUser(editingUser.id, values)
        message.success('用户更新成功')
      } else {
        // 创建用户
        await fido2Api.createUser({
          ...values,
          roles: [values.role]
        })
        message.success('用户创建成功')
      }
      
      setIsModalVisible(false)
      fetchUsers()
    } catch (err) {
      message.error(editingUser ? '用户更新失败' : '用户创建失败')
      console.error('Save user error:', err)
    }
  }

  const columns = [
    {
      title: '用户',
      key: 'user',
      render: (record: User) => (
        <Space>
          <Avatar src={record.avatar} icon={<UserOutlined />} />
          <div>
            <div><Text strong>{record.username}</Text></div>
            <div><Text type="secondary">{record.email}</Text></div>
          </div>
        </Space>
      )
    },
    {
      title: '部门',
      dataIndex: 'department',
      key: 'department',
    },
    {
      title: '角色',
      dataIndex: 'role',
      key: 'role',
      render: (role: string) => (
        <Tag color={role === 'admin' ? 'red' : 'blue'}>
          {role === 'admin' ? '管理员' : '普通用户'}
        </Tag>
      )
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => {
        const statusConfig = {
          active: { color: 'success', text: '正常' },
          inactive: { color: 'default', text: '未激活' },
          locked: { color: 'error', text: '已锁定' }
        }
        const config = statusConfig[status as keyof typeof statusConfig] || statusConfig.inactive
        return <Tag color={config.color}>{config.text}</Tag>
      }
    },
    {
      title: '最后登录',
      dataIndex: 'lastLogin',
      key: 'lastLogin',
      render: (lastLogin: string) => (
        <Text type="secondary">{lastLogin}</Text>
      )
    },
    {
      title: '操作',
      key: 'actions',
      render: (record: User) => (
        <Space>
          <Tooltip title="编辑用户">
            <Button
              type="text"
              icon={<EditOutlined />}
              onClick={() => handleEditUser(record)}
            />
          </Tooltip>
          <Tooltip title={record.status === 'active' ? '锁定用户' : '解锁用户'}>
            <Button
              type="text"
              icon={record.status === 'active' ? <LockOutlined /> : <UnlockOutlined />}
              onClick={() => handleToggleStatus(record.id)}
            />
          </Tooltip>
          <Popconfirm
            title="确定要删除这个用户吗？"
            description="删除后无法恢复，请谨慎操作。"
            onConfirm={() => handleDeleteUser(record.id)}
            okText="确定"
            cancelText="取消"
          >
            <Tooltip title="删除用户">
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
          <ReloadOutlined onClick={fetchUsers} style={{ cursor: 'pointer' }} />
        }
      />
    )
  }

  return (
    <div style={{ padding: '24px' }}>
      <div style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Title level={2}>用户管理</Title>
        <Space>
          <Button
            icon={<ReloadOutlined />}
            onClick={fetchUsers}
            loading={loading}
          >
            刷新
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={handleAddUser}
          >
            添加用户
          </Button>
        </Space>
      </div>

      <Card>
        <Table
          columns={columns}
          dataSource={users}
          rowKey="id"
          pagination={{
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total, range) => `第 ${range[0]}-${range[1]} 条，共 ${total} 条`,
          }}
        />
      </Card>

      <Modal
        title={editingUser ? '编辑用户' : '添加用户'}
        open={isModalVisible}
        onOk={handleModalOk}
        onCancel={() => setIsModalVisible(false)}
        width={600}
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{ role: 'user' }}
        >
          <Form.Item
            name="username"
            label="用户名"
            rules={[
              { required: true, message: '请输入用户名' },
              { min: 3, message: '用户名至少3个字符' }
            ]}
          >
            <Input placeholder="请输入用户名" />
          </Form.Item>

          <Form.Item
            name="email"
            label="邮箱"
            rules={[
              { required: true, message: '请输入邮箱' },
              { type: 'email', message: '请输入有效的邮箱地址' }
            ]}
          >
            <Input placeholder="请输入邮箱" />
          </Form.Item>

          <Form.Item
            name="department"
            label="部门"
            rules={[{ required: true, message: '请选择部门' }]}
          >
            <Select placeholder="请选择部门">
              <Option value="IT部门">IT部门</Option>
              <Option value="研发部门">研发部门</Option>
              <Option value="市场部门">市场部门</Option>
              <Option value="财务部门">财务部门</Option>
              <Option value="人事部门">人事部门</Option>
            </Select>
          </Form.Item>

          <Form.Item
            name="role"
            label="角色"
            rules={[{ required: true, message: '请选择角色' }]}
          >
            <Select placeholder="请选择角色">
              <Option value="user">普通用户</Option>
              <Option value="admin">管理员</Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

export default UserManagement 