import React from 'react'
import { Spin } from 'antd'
import { LoadingOutlined } from '@ant-design/icons'

const LoadingSpinner: React.FC = () => {
  return (
    <div style={{
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      height: '100vh',
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
    }}>
      <Spin
        indicator={<LoadingOutlined style={{ fontSize: 48, color: '#fff' }} spin />}
        tip="加载中..."
      />
    </div>
  )
}

export default LoadingSpinner 