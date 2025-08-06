import React from 'react'
import { Card, Form, Input, Button, Typography, Switch, Select, Space } from 'antd'
import { SettingOutlined } from '@ant-design/icons'

const { Title, Text } = Typography
const { Option } = Select
const { TextArea } = Input

const SystemSettings: React.FC = () => {
  const [form] = Form.useForm()

  const handleSubmit = (values: any) => {
    console.log('Settings updated:', values)
  }

  return (
    <div>
      <div className="page-header">
        <Title level={3}>系统设置</Title>
        <Text type="secondary">配置零信任认证系统参数</Text>
      </div>

      <Card>
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
        >
          <Title level={4}>认证设置</Title>
          
          <Form.Item
            name="sessionTimeout"
            label="会话超时时间（分钟）"
            initialValue={30}
          >
            <Input type="number" />
          </Form.Item>

          <Form.Item
            name="maxLoginAttempts"
            label="最大登录尝试次数"
            initialValue={5}
          >
            <Input type="number" />
          </Form.Item>

          <Form.Item
            name="enableMFA"
            label="启用多因素认证"
            initialValue={true}
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>

          <Title level={4}>证书设置</Title>
          
          <Form.Item
            name="defaultCertValidity"
            label="默认证书有效期（天）"
            initialValue={365}
          >
            <Input type="number" />
          </Form.Item>

          <Form.Item
            name="certRenewalThreshold"
            label="证书续期提醒阈值（天）"
            initialValue={30}
          >
            <Input type="number" />
          </Form.Item>

          <Title level={4}>通知设置</Title>
          
          <Form.Item
            name="emailNotifications"
            label="启用邮件通知"
            initialValue={true}
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>

          <Form.Item
            name="smtpServer"
            label="SMTP服务器"
            initialValue="smtp.example.com"
          >
            <Input />
          </Form.Item>

          <Form.Item>
            <Button type="primary" htmlType="submit">
              保存设置
            </Button>
          </Form.Item>
        </Form>
      </Card>
    </div>
  )
}

export default SystemSettings 