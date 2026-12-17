import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { authService } from '@/services/auth/authService'
import { repositories } from '@/repositories'
import type { AuthCredentials, Session, SignUpPayload, User } from '@/types'

interface AuthContextValue {
  session: Session | null
  user: User | null
  initializing: boolean
  login: (credentials: AuthCredentials) => Promise<Session>
  loginAs: (userId: string) => Promise<Session>
  signUp: (payload: SignUpPayload) => Promise<Session>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [initializing, setInitializing] = useState(true)

  const loadUser = useCallback(async (current: Session) => {
    const found = await repositories.users.getById(current.userId)
    if (!found || found.status === 'suspended') {
      await authService.logout()
      setSession(null)
      setUser(null)
      return
    }
    setUser(found)
  }, [])

  useEffect(() => {
    let active = true
    const restore = async () => {
      const stored = authService.getSession()
      if (stored) {
        try {
          const found = await repositories.users.getById(stored.userId)
          // Efeito cancelado (ex.: dupla execução do StrictMode): não encerra a sessão da execução vigente.
          if (!active) return
          if (found && found.status !== 'suspended') {
            setSession(stored)
            setUser(found)
          } else {
            await authService.logout()
          }
        } catch {
          if (active) await authService.logout()
        }
      }
      if (active) setInitializing(false)
    }
    void restore()
    return () => {
      active = false
    }
  }, [])

  const applySession = useCallback(
    async (next: Session) => {
      setSession(next)
      await loadUser(next)
      return next
    },
    [loadUser],
  )

  const login = useCallback(async (credentials: AuthCredentials) => applySession(await authService.login(credentials)), [applySession])
  const loginAs = useCallback(async (userId: string) => applySession(await authService.loginAs(userId)), [applySession])
  const signUp = useCallback(async (payload: SignUpPayload) => applySession(await authService.signUp(payload)), [applySession])

  const logout = useCallback(async () => {
    await authService.logout()
    setSession(null)
    setUser(null)
  }, [])

  const refreshUser = useCallback(async () => {
    if (session) await loadUser(session)
  }, [session, loadUser])

  const value = useMemo<AuthContextValue>(
    () => ({ session, user, initializing, login, loginAs, signUp, logout, refreshUser }),
    [session, user, initializing, login, loginAs, signUp, logout, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de <AuthProvider>.')
  return ctx
}
