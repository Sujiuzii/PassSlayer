import React, { useState } from 'react'
import { Card, Form, Input, Select, Button, message, Typography, Steps, Space, Alert, Divider } from 'antd'
import { SafetyCertificateOutlined, CheckCircleOutlined, ClockCircleOutlined } from '@ant-design/icons'
import { sshApi, eapTlsApi } from '../../services/api'
import { useAuthStore } from '../../stores/authStore'

const { Title, Text } = Typography
const { Option } = Select
const { TextArea } = Input

const CertificateApplication: React.FC = () => {
  const [currentStep, setCurrentStep] = useState(0)
  const [loading, setLoading] = useState(false)
  const [form] = Form.useForm()
  const { user } = useAuthStore()

  const [certificateType, setCertificateType] = useState('SSH')

  const steps = [
    {
      title: '选择证书类型',
      description: '选择需要的证书类型',
      icon: <SafetyCertificateOutlined />
    },
    {
      title: '填写申请信息',
      description: '填写详细的申请信息',
      icon: <ClockCircleOutlined />
    },
    {
      title: '提交申请',
      description: '确认并提交申请',
      icon: <CheckCircleOutlined />
    }
  ]

  const handleNext = () => {
    form.validateFields().then(() => {
      setCurrentStep(currentStep + 1)
    }).catch(() => {
      // 验证失败，不进行下一步
    })
  }

  const handlePrev = () => {
    setCurrentStep(currentStep - 1)
  }

  const handleSubmit = async (values: any) => {
    if (!user) {
      message.error('用户信息获取失败')
      return
    }

    try {
      setLoading(true)
      
      if (certificateType === 'SSH') {
        // 调用SSH证书申请API
        await sshApi.requestCertificate({
          user_id: user.id,
          public_key: values.publicKey || 'ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQD58ukMnDuYJNx0Iw0G2bAn0R/+zSUqAShCRIQUVfygH8eTqcS6+7vm8KbhSijpiUqk1ejAp2zI1Gs9s5ZhtjWJi70PlN73vKBdI5uNk+vf2w97DL/9Ve8Nk7+LnhBWvmCogGEXA/uGy741YGNdjJkbG8v/69PEUGPCBnUUoTWm3ebQQLXCsnUOm2qMYZi0KklITYIbYY1I4ycUwjD/MCtrcfSSaYxbGxsKwcftsvUUh3PnuaksmMaUZiu5IHX5I71jcJpUVG2IDkECdvNnTnlBvqc88hhb/Evf/CvjbQVQ+Ijo5oH4OCtle4vB9qmLiiWSfQRVCrEUqGu8/GtcgXhT suhui@pass' // 默认公钥
        })
        message.success('SSH证书申请提交成功！')
      } else if (certificateType === 'EAP-TLS') {
        // 调用EAP-TLS证书申请API
        await eapTlsApi.requestCertificate({
          user_id: user.id,
          common_name: values.commonName
        })
        message.success('EAP-TLS证书申请提交成功！')
      }
      
      form.resetFields()
      setCurrentStep(0)
    } catch (error) {
      message.error('申请提交失败，请重试')
      console.error('Certificate application error:', error)
    } finally {
      setLoading(false)
    }
  }

  const renderStepContent = () => {
    switch (currentStep) {
      case 0:
        return (
          <div>
            <Form.Item
              name="certificateType"
              label="证书类型"
              rules={[{ required: true, message: '请选择证书类型' }]}
            >
              <Select 
                placeholder="请选择证书类型"
                onChange={(value) => setCertificateType(value)}
                value={certificateType}
              >
                <Option value="SSH">SSH 短期证书</Option>
                <Option value="EAP-TLS">EAP-TLS 客户端证书</Option>
              </Select>
            </Form.Item>

            {certificateType === 'SSH' && (
              <div>
                <Alert
                  message="SSH证书说明"
                  description="SSH证书用于安全访问服务器，支持短期证书自动轮换，提高安全性。系统将为您生成一个临时的SSH证书。"
                  type="info"
                  showIcon
                  style={{ marginBottom: '24px' }}
                />
                <Form.Item
                  name="publicKey"
                  label="SSH公钥"
                  rules={[{ required: false, message: '请输入SSH公钥（可选）' }]}
                >
                  <TextArea 
                    rows={6}
                    placeholder="请输入您的SSH公钥内容，如果不填写将使用默认公钥。格式如：ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQD58ukMnDuYJNx0Iw0G2bAn0R/+zSUqAShCRIQUVfygH8eTqcS6+7vm8KbhSijpiUqk1ejAp2zI1Gs9s5ZhtjWJi70PlN73vKBdI5uNk+vf2w97DL/9Ve8Nk7+LnhBWvmCogGEXA/uGy741YGNdjJkbG8v/69PEUGPCBnUUoTWm3ebQQLXCsnUOm2qMYZi0KklITYIbYY1I4ycUwjD/MCtrcfSSaYxbGxsKwcftsvUUh3PnuaksmMaUZiu5IHX5I71jcJpUVG2IDkECdvNnTnlBvqc88hhb/Evf/CvjbQVQ+Ijo5oH4OCtle4vB9qmLiiWSfQRVCrEUqGu8/GtcgXhT suhui@pass"
                  />
                </Form.Item>
              </div>
            )}

            {certificateType === 'EAP-TLS' && (
              <div>
                <Alert
                  message="EAP-TLS证书说明"
                  description="EAP-TLS证书用于WiFi网络认证，提供基于证书的安全接入。系统将为您生成客户端证书和私钥。"
                  type="info"
                  showIcon
                  style={{ marginBottom: '24px' }}
                />
                <Form.Item
                  name="commonName"
                  label="证书通用名称"
                  rules={[{ required: false, message: '请输入证书通用名称（可选）' }]}
                >
                  <Input 
                    placeholder="请输入证书通用名称，如果不填写将使用默认格式：用户名.eap-tls.passslayer.local"
                  />
                </Form.Item>
              </div>
            )}
          </div>
        )

      case 1:
        return (
          <div>
            <Alert
              message="申请信息"
              description="请填写证书申请的相关信息，这些信息将用于审核和记录。"
              type="info"
              showIcon
              style={{ marginBottom: '24px' }}
            />
            
            <Form.Item
              name="purpose"
              label="申请用途"
              rules={[{ required: true, message: '请填写申请用途' }]}
            >
              <TextArea 
                rows={4}
                placeholder="请详细描述证书的用途和使用场景，例如：访问开发服务器、部署应用等" 
              />
            </Form.Item>

            <Form.Item
              name="requestReason"
              label="申请理由"
              rules={[{ required: true, message: '请填写申请理由' }]}
            >
              <TextArea 
                rows={3}
                placeholder="请说明为什么需要这个证书，以及如何使用" 
              />
            </Form.Item>
          </div>
        )

      case 2:
        const values = form.getFieldsValue()
        return (
          <div>
            <Alert
              message="申请确认"
              description="请确认以下申请信息，提交后将等待管理员审核。"
              type="warning"
              showIcon
              style={{ marginBottom: '24px' }}
            />
            
            <Card title="申请信息确认" size="small">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div>
                  <Text strong>申请人：</Text>
                  <Text>{user?.username}</Text>
                </div>
                <div>
                  <Text strong>用户ID：</Text>
                  <Text>{user?.id}</Text>
                </div>
                <div>
                  <Text strong>证书类型：</Text>
                  <Text>{certificateType}</Text>
                </div>
                {certificateType === 'SSH' && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <Text strong>SSH公钥：</Text>
                    <Text type="secondary">{values.publicKey ? '已提供' : '使用默认公钥'}</Text>
                  </div>
                )}
                {certificateType === 'EAP-TLS' && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <Text strong>证书通用名称：</Text>
                    <Text type="secondary">{values.commonName || '使用默认格式'}</Text>
                  </div>
                )}
                <div style={{ gridColumn: '1 / -1' }}>
                  <Text strong>申请用途：</Text>
                  <Text>{values.purpose}</Text>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <Text strong>申请理由：</Text>
                  <Text>{values.requestReason}</Text>
                </div>
              </div>
            </Card>
          </div>
        )

      default:
        return null
    }
  }

  return (
    <div style={{ padding: '24px' }}>
      <div style={{ marginBottom: '24px' }}>
        <Title level={2}>证书申请</Title>
        <Text type="secondary">申请SSH短期证书或EAP-TLS客户端证书</Text>
      </div>

      <Card>
        <Steps 
          current={currentStep} 
          items={steps} 
          style={{ marginBottom: '32px' }}
          progressDot
        />
        
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
          initialValues={{
            publicKey: '',
            purpose: '',
            requestReason: ''
          }}
        >
          {renderStepContent()}

          <Divider />

          <div style={{ textAlign: 'center' }}>
            <Space>
              {currentStep > 0 && (
                <Button onClick={handlePrev}>
                  上一步
                </Button>
              )}
              
              {currentStep < steps.length - 1 && (
                <Button type="primary" onClick={handleNext}>
                  下一步
                </Button>
              )}
              
              {currentStep === steps.length - 1 && (
                <Button 
                  type="primary" 
                  htmlType="submit" 
                  loading={loading}
                  size="large"
                >
                  提交申请
                </Button>
              )}
            </Space>
          </div>
        </Form>
      </Card>
    </div>
  )
}

export default CertificateApplication 