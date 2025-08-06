import React, { useState } from 'react'
import { Layout, Menu, Avatar, Dropdown, Space, Typography } from 'antd'
import {
  DashboardOutlined,
  UserOutlined,
  SafetyCertificateOutlined,
  FileTextOutlined,
  CloudServerOutlined,
  SettingOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  TeamOutlined
} from '@ant-design/icons'
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'
import AdminDashboard from '../pages/admin/Dashboard'
import UserManagement from '../pages/admin/UserManagement'
import CertificateManagement from '../pages/admin/CertificateManagement'
import PolicyManagement from '../pages/admin/PolicyManagement'
import ServiceManagement from '../pages/admin/ServiceManagement'
import AuditLog from '../pages/admin/AuditLog'
import SystemSettings from '../pages/admin/SystemSettings'

const { Header, Sider, Content } = Layout
const { Text } = Typography

const AdminLayout: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false)
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()

  const menuItems = [
    {
      key: '/admin',
      icon: <DashboardOutlined />,
      label: '仪表盘',
    },
    {
      key: '/admin/users',
      icon: <TeamOutlined />,
      label: '用户管理',
    },
    {
      key: '/admin/certificates',
      icon: <SafetyCertificateOutlined />,
      label: '证书管理',
    },
    {
      key: '/admin/policies',
      icon: <FileTextOutlined />,
      label: '策略管理',
    },
    {
      key: '/admin/services',
      icon: <CloudServerOutlined />,
      label: '服务管理',
    },
    {
      key: '/admin/audit',
      icon: <FileTextOutlined />,
      label: '审计日志',
    },
    {
      key: '/admin/settings',
      icon: <SettingOutlined />,
      label: '系统设置',
    },
  ]

  const userMenuItems = [
    {
      key: 'profile',
      icon: <UserOutlined />,
      label: '个人资料',
    },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: '退出登录',
      onClick: () => {
        logout()
        navigate('/')
      },
    },
  ]

  const handleMenuClick = ({ key }: { key: string }) => {
    navigate(key)
  }

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider 
        trigger={null} 
        collapsible 
        collapsed={collapsed}
        className="dashboard-sider"
      >
        <div style={{ 
          height: 64, 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center',
          color: '#fff',
          fontSize: collapsed ? 16 : 18,
          fontWeight: 'bold'
        }}>
          {collapsed ? 'ZT' : '零信任认证'}
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={handleMenuClick}
        />
      </Sider>
      
      <Layout>
        <Header className="dashboard-header">
          <div style={{ 
            display: 'flex', 
            justifyContent: 'space-between', 
            alignItems: 'center',
            height: '100%'
          }}>
            <Space>
              {React.createElement(
                collapsed ? MenuUnfoldOutlined : MenuFoldOutlined,
                {
                  className: 'trigger',
                  onClick: () => setCollapsed(!collapsed),
                  style: { fontSize: 18 }
                }
              )}
              <Text strong>管理员控制台</Text>
            </Space>
            
            <Space size="large">
              <Dropdown
                menu={{ items: userMenuItems }}
                placement="bottomRight"
              >
                <Space style={{ cursor: 'pointer' }}>
                  <Avatar src={user?.avatar} />
                  <Text>{user?.username}</Text>
                </Space>
              </Dropdown>
            </Space>
          </div>
        </Header>
        
        <Content className="dashboard-content">
          <Routes>
            <Route path="/" element={<AdminDashboard />} />
            <Route path="/users" element={<UserManagement />} />
            <Route path="/certificates" element={<CertificateManagement />} />
            <Route path="/policies" element={<PolicyManagement />} />
            <Route path="/services" element={<ServiceManagement />} />
            <Route path="/audit" element={<AuditLog />} />
            <Route path="/settings" element={<SystemSettings />} />
          </Routes>
        </Content>
      </Layout>
    </Layout>
  )
}

export default AdminLayout 