import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface User {
  id: string
  username: string
  email: string
  role: 'admin' | 'user'
  department?: string
  avatar?: string
}

interface AuthState {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
  userRole: 'admin' | 'user' | null
}

interface AuthActions {
  login: (username: string) => Promise<boolean>
  adminLogin: (username: string, password: string) => Promise<boolean>
  logout: () => void
  setLoading: (loading: boolean) => void
  updateUser: (user: Partial<User>) => void
  checkAuthStatus: () => Promise<void>
}

type AuthStore = AuthState & AuthActions

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: true, // 初始加载状态设为 true，由 checkAuthStatus 改变
      userRole: null,

      checkAuthStatus: async () => {
        try {
          const resp = await fetch('/api/me', {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' },
          });

          if (!resp.ok) {
            throw new Error('用户未登录');
          }

          const userData = await resp.json();
          
          const user: User = {
            id: userData.id,
            username: userData.username,
            email: userData.email || '',
            role: userData.roles.includes('admin') ? 'admin' : 'user',
            avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${userData.username}`
          };

          set({
            user,
            isAuthenticated: true,
            userRole: user.role,
          });
        } catch (error) {
          // 如果获取失败，则认为用户未登录，重置状态
          set({
            user: null,
            token: null,
            isAuthenticated: false,
            userRole: null,
          });
        } finally {
          // 无论成功与否，都要结束加载状态
          set({ isLoading: false });
        }
      },

      login: async (username: string) => {
        set({ isLoading: true })
        
        try {
          // WebAuthn 认证成功后，我们认为用户已通过强认证
          // 在这里，我们从后端获取用户的详细信息和会话 token
          const resp = await fetch('/api/me', {
            method: 'GET', // 假设后端通过 cookie/session 管理会话
            headers: { 'Content-Type': 'application/json' },
          });

          if (!resp.ok) {
            throw new Error('获取用户信息失败')
          }
          
          const userData = await resp.json()

          const user: User = {
            id: userData.id,
            username: userData.username,
            email: userData.email || '', // 确保 email 字段存在
            role: userData.roles.includes('admin') ? 'admin' : 'user',
            avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${userData.username}`
          }

          const token = userData.token // 假设后端返回一个 token
          
          set({
            user,
            token,
            isAuthenticated: true,
            userRole: user.role,
            isLoading: false
          })
          
          return true
        } catch (error) {
          set({ isLoading: false })
          // 登录失败时也重置状态
          set({ user: null, token: null, isAuthenticated: false, userRole: null });
          throw error
        }
      },

      adminLogin: async (username: string, password: string) => {
        set({ isLoading: true })
        
        try {
          // 管理员登录接口
          const resp = await fetch('/api/admin/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password }),
          });

          if (!resp.ok) {
            const errorData = await resp.json()
            throw new Error(errorData.message || '管理员登录失败')
          }
          
          const userData = await resp.json()

          const user: User = {
            id: userData.id,
            username: userData.username,
            email: userData.email || '',
            role: 'admin', // 管理员登录直接设置为admin角色
            avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${userData.username}`
          }

          const token = userData.token
          
          set({
            user,
            token,
            isAuthenticated: true,
            userRole: 'admin',
            isLoading: false
          })
          
          return true
        } catch (error) {
          set({ isLoading: false })
          // 登录失败时也重置状态
          set({ user: null, token: null, isAuthenticated: false, userRole: null });
          throw error
        }
      },

      logout: async () => {
        try {
          // 调用后端登出接口
          await fetch('/api/logout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
          });
        } catch (error) {
          console.error('登出请求失败:', error);
        } finally {
          // 无论后端请求是否成功，都清除本地状态
          set({
            user: null,
            token: null,
            isAuthenticated: false,
            userRole: null
          });
        }
      },

      setLoading: (loading: boolean) => {
        set({ isLoading: loading })
      },

      updateUser: (userData: Partial<User>) => {
        const currentUser = get().user
        if (currentUser) {
          set({
            user: { ...currentUser, ...userData }
          })
        }
      }
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
        userRole: state.userRole
      })
    }
  )
) 