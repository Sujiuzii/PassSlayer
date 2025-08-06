import React, { useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from './stores/authStore'
import Login from './pages/Login'
import AdminLayout from './layouts/AdminLayout'
import UserLayout from './layouts/UserLayout'
import LoadingSpinner from './components/LoadingSpinner'

const App: React.FC = () => {
  const { isAuthenticated, userRole, isLoading, checkAuthStatus } = useAuthStore()

  useEffect(() => {
    checkAuthStatus()
  }, [checkAuthStatus])

  if (isLoading) {
    return <LoadingSpinner />
  }

  if (!isAuthenticated) {
    return <Login />
  }

  return (
    <Routes>
      <Route
        path="/admin/*"
        element={
          userRole === 'admin' ? (
            <AdminLayout />
          ) : (
            <Navigate to="/user" replace />
          )
        }
      />
      <Route
        path="/user/*"
        element={
          userRole === 'user' ? (
            <UserLayout />
          ) : (
            <Navigate to="/admin" replace />
          )
        }
      />
      <Route
        path="/"
        element={
          <Navigate
            to={userRole === 'admin' ? '/admin' : '/user'}
            replace
          />
        }
      />
    </Routes>
  )
}

export default App 