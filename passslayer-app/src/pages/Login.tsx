import React, { useState } from 'react'
import { Card, Form, Input, Button, message, Typography, Divider, Spin, Modal, Tabs } from 'antd'
import { UserOutlined, SafetyCertificateOutlined, KeyOutlined, PlusCircleOutlined, LockOutlined } from '@ant-design/icons'
import { useAuthStore } from '../stores/authStore'
import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser'

const { Title, Text} = Typography
const { TabPane } = Tabs

const Login: React.FC = () => {
  const [loading, setLoading] = useState(false)
  const { login, adminLogin } = useAuthStore()
  const [form] = Form.useForm()
  const [adminForm] = Form.useForm()
  const [isRegisterModalVisible, setIsRegisterModalVisible] = useState(false)
  const [registerForm] = Form.useForm()

  const handleWebAuthnLogin = async () => {
    const username = form.getFieldValue('username')
    if (!username) {
      message.error('请输入用户名！')
      return
    }

    if (!browserSupportsWebAuthn()) {
      message.error('您的浏览器不支持 WebAuthn！')
      return
    }

    setLoading(true)

    try {
      // 1. 从后端获取认证选项
      const resp = await fetch('/api/login/begin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
      })
      
      const options = await resp.json()
      if (resp.status !== 200) {
        throw new Error(options.message || '获取认证选项失败')
      }

      // 2. 使用 @simplewebauthn/browser 开始认证
      const authResp = await startAuthentication(options)

      // 3. 将认证结果发送到后端进行验证
      const verificationResp = await fetch('/api/login/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, ...authResp }),
      })

      const verificationJSON = await verificationResp.json()

      if (verificationResp.status === 200 && verificationJSON.verified) {
        // 4. 在状态管理中完成登录
        await login(username) // 假设 login 更新为接受 token 或用户信息
        message.success('登录成功！')
      } else {
        throw new Error(verificationJSON.message || 'WebAuthn 认证失败')
      }
    } catch (error) {
      const err = error as Error
      message.error(err.message || '登录过程中发生错误')
    } finally {
      setLoading(false)
    }
  }

  const handleAdminLogin = async () => {
    const values = await adminForm.validateFields()
    const { username, password } = values

    setLoading(true)
    try {
      const success = await adminLogin(username, password)
      if (success) {
        message.success('管理员登录成功！')
      }
    } catch (error) {
      const err = error as Error
      message.error(err.message || '管理员登录失败')
    } finally {
      setLoading(false)
    }
  }
  
  const handleRegister = async () => {
    const values = await registerForm.validateFields();
    const { newUsername } = values;

    if (!newUsername) {
      message.error('请输入新用户名！');
      return;
    }

    setLoading(true);
    try {
      const resp = await fetch('/api/register/begin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: newUsername }),
      });

      const options = await resp.json();
      if (resp.status !== 200) {
        throw new Error(options.error || '注册开始失败');
      }

      const regResp = await startRegistration(options);

      const verificationResp = await fetch('/api/register/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(regResp),
      });

      const verificationJSON = await verificationResp.json();
      if (verificationResp.status === 200 && verificationJSON.verified) {
        message.success('注册成功！现在您可以使用新账户登录了。');
        setIsRegisterModalVisible(false);
      } else {
        throw new Error(verificationJSON.error || '注册验证失败');
      }
    } catch (error) {
      const err = error as Error;
      message.error(err.message || '注册过程中发生错误');
    } finally {
      setLoading(false);
    }
  };


  return (
    <div className="login-container">
      <Spin spinning={loading} tip={isRegisterModalVisible ? "请按提示操作安全密钥..." : "正在处理..."}>
        <Card className="login-card">
          <div style={{ textAlign: 'center', marginBottom: 32 }}>
            <SafetyCertificateOutlined style={{ fontSize: 48, color: '#1890ff', marginBottom: 16 }} />
            <Title level={2} style={{ margin: 0, color: '#1890ff' }}>
              PassSlayer 统一认证
            </Title>
            <Text type="secondary">基于 FIDO2/WebAuthn 的无密码认证</Text>
          </div>

          <Tabs defaultActiveKey="user" centered>
            <TabPane tab="用户登录" key="user">
              <Form form={form} name="login" autoComplete="off" size="large">
                <Form.Item
                  name="username"
                  rules={[{ required: true, message: '请输入您的用户名' }]}
                >
                  <Input
                    prefix={<UserOutlined />}
                    placeholder="用户名"
                    onPressEnter={handleWebAuthnLogin}
                  />
                </Form.Item>

                <Form.Item>
                  <Button
                    type="primary"
                    onClick={handleWebAuthnLogin}
                    loading={loading}
                    icon={<KeyOutlined />}
                    style={{ width: '100%', height: 48 }}
                  >
                    使用安全密钥登录
                  </Button>
                </Form.Item>
              </Form>

              <Divider>还没有账户？</Divider>

              <div style={{ textAlign: 'center' }}>
                <Button
                  type="link"
                  icon={<PlusCircleOutlined />}
                  onClick={() => setIsRegisterModalVisible(true)}
                >
                  注册新用户并绑定安全密钥
                </Button>
              </div>
            </TabPane>

            <TabPane tab="管理员登录" key="admin">
              <Form form={adminForm} name="adminLogin" autoComplete="off" size="large">
                <Form.Item
                  name="username"
                  rules={[{ required: true, message: '请输入管理员用户名' }]}
                >
                  <Input
                    prefix={<UserOutlined />}
                    placeholder="管理员用户名"
                    onPressEnter={handleAdminLogin}
                  />
                </Form.Item>

                <Form.Item
                  name="password"
                  rules={[{ required: true, message: '请输入管理员密码' }]}
                >
                  <Input.Password
                    prefix={<LockOutlined />}
                    placeholder="管理员密码"
                    onPressEnter={handleAdminLogin}
                  />
                </Form.Item>

                <Form.Item>
                  <Button
                    type="primary"
                    onClick={handleAdminLogin}
                    loading={loading}
                    icon={<LockOutlined />}
                    style={{ width: '100%', height: 48 }}
                  >
                    管理员登录
                  </Button>
                </Form.Item>
              </Form>
            </TabPane>
          </Tabs>
        </Card>
      </Spin>

      <Modal
        title="注册新用户"
        visible={isRegisterModalVisible}
        onCancel={() => setIsRegisterModalVisible(false)}
        onOk={handleRegister}
        confirmLoading={loading}
        okText="注册"
        cancelText="取消"
      >
        <Form form={registerForm} layout="vertical">
          <Form.Item
            name="newUsername"
            label="新用户名"
            rules={[{ required: true, message: '请输入一个未被使用的用户名' }]}
          >
            <Input placeholder="例如：zhangsan" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

export default Login 