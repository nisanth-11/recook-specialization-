import { createContext, useContext, useEffect, useState } from 'react'
import { api } from './api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined) // undefined = still loading

  useEffect(() => {
    api.me().then(
      (u) => setUser(u || null),
      (err) => {
        setUser(null)
        throw err // shown by ErrorBanner
      }
    )
    const signedOut = () => setUser(null) // the session expired while the app was open
    window.addEventListener('recook:signed-out', signedOut)
    return () => window.removeEventListener('recook:signed-out', signedOut)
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
