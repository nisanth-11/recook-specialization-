import { createContext, useContext, useEffect, useState } from 'react'
import { api } from './api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined) // undefined = still loading

  useEffect(() => {
    api.me().then((u) => setUser(u || null))
  }, [])

  const value = {
    user,
    setUser,
    async login(email, password) {
      const { user } = await api.login({ email, password })
      setUser(user)
      return user
    },
    async register(data) {
      const { user } = await api.register(data)
      setUser(user)
      return user
    },
    async logout() {
      await api.logout()
      setUser(null)
    },
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
