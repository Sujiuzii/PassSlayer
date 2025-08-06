import React, { useState } from 'react'
import { Layout, Menu, Avatar, Dropdown, Space, Typography } from 'antd'
import {
  DashboardOutlined,
  UserOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  FileTextOutlined,
  ClockCircleOutlined
} from '@ant-design/icons'
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'
import UserDashboard from '../pages/user/Dashboard'
import CertificateApplication from '../pages/user/CertificateApplication'
import MyCertificates from '../pages/user/MyCertificates'
import AuthenticationHistory from '../pages/user/AuthenticationHistory'
import UserProfile from '../pages/user/UserProfile'

const { Header, Sider, Content } = Layout
const { Text } = Typography

const UserLayout: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false)
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()

  const menuItems = [
    {
      key: '/user',
      icon: <DashboardOutlined />,
      label: '仪表盘',
    },
    {
      key: '/user/certificates',
      icon: <FileTextOutlined />,
      label: '我的证书',
    },
    {
      key: '/user/apply',
      icon: <FileTextOutlined />,
      label: '证书申请',
    },
    {
      key: '/user/history',
      icon: <ClockCircleOutlined />,
      label: '认证历史',
    },
    {
      key: '/user/profile',
      icon: <UserOutlined />,
      label: '个人资料',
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
              <Text strong>用户控制台</Text>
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
            <Route path="/" element={<UserDashboard />} />
            <Route path="/certificates" element={<MyCertificates />} />
            <Route path="/apply" element={<CertificateApplication />} />
            <Route path="/history" element={<AuthenticationHistory />} />
            <Route path="/profile" element={<UserProfile />} />
          </Routes>
        </Content>
      </Layout>
    </Layout>
  )
}

export default UserLayout 