import React from 'react'
import { Card, Form, Input, Button, Typography, Avatar, Space } from 'antd'
import { UserOutlined } from '@ant-design/icons'
import { useAuthStore } from '../../stores/authStore'

const { Title, Text } = Typography

const UserProfile: React.FC = () => {
  const { user } = useAuthStore()
  const [form] = Form.useForm()

  const handleSubmit = (values: any) => {
    console.log('Profile updated:', values)
  }

  return (
    <div>
      <div className="page-header">
        <Title level={3}>个人资料</Title>
        <Text type="secondary">管理您的个人信息</Text>
      </div>

      <Card>
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
          <div style={{ textAlign: 'center' }}>
            <Avatar size={64} src={user?.avatar} icon={<UserOutlined />} />
            <div style={{ marginTop: 16 }}>
              <Title level={4}>{user?.username}</Title>
              <Text type="secondary">{user?.email}</Text>
            </div>
          </div>

          <Form
            form={form}
            layout="vertical"
            initialValues={user}
            onFinish={handleSubmit}
          >
            <Form.Item
              name="username"
              label="用户名"
              rules={[{ required: true, message: '请输入用户名' }]}
            >
              <Input />
            </Form.Item>

            <Form.Item
              name="email"
              label="邮箱"
              rules={[
                { required: true, message: '请输入邮箱' },
                { type: 'email', message: '请输入有效的邮箱地址' }
              ]}
            >
              <Input />
            </Form.Item>

            <Form.Item
              name="department"
              label="部门"
            >
              <Input />
            </Form.Item>

            <Form.Item>
              <Button type="primary" htmlType="submit">
                保存修改
              </Button>
            </Form.Item>
          </Form>
        </Space>
      </Card>
    </div>
  )
}

export default UserProfile 