import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { isSupabaseActive } from '@/config/env'
import { tryGetSupabaseClient } from '@/lib/supabase'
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
      try {
        const restored = await authService.restoreSession()
        if (!active) return
        if (restored) {
          setSession(restored.session)
          setUser(restored.user)
        } else {
          setSession(null)
          setUser(null)
        }
      } catch {
        if (active) {
          await authService.logout()
          setSession(null)
          setUser(null)
        }
      } finally {
        if (active) setInitializing(false)
      }
    }
    void restore()

    const sb = isSupabaseActive() ? tryGetSupabaseClient() : null
    const subscription = sb?.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && active) {
        setSession(null)
        setUser(null)
      }
    }).data.subscription

    return () => {
      active = false
      subscription?.unsubscribe()
    }
  }, [])

  const applySession = useCallback(async (next: Session) => {
    const found = await repositories.users.getById(next.userId)
    if (!found || found.status !== 'active') {
      await authService.logout()
      setSession(null)
      setUser(null)
      throw new Error('Sua conta está inativa ou não foi encontrada. Fale com o administrador.')
    }
    // Atualiza session e user juntos no mesmo ciclo de renderização para evitar
    // redirecionamento em loop entre LoginPage e RequireAuth.
    setSession(next)
    setUser(found)
    return next
  }, [])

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
