import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ApiError, apiRequest, setAuthToken, setUnauthorizedHandler } from './api'
import { AuthContext, type AuthContextValue, type AuthStatus, type User } from './authContext'

/**
 * The token lives in localStorage so a login survives reloads. Trade-off: a
 * script injected into the page (XSS) could read it; React escapes output and
 * tokens expire after 7 days. Cookies aren't an option across two domains.
 */
const TOKEN_KEY = 'playkeys.token'

function readStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null // storage blocked (private mode settings)
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [token, setToken] = useState<string | null>(() => {
    const stored = readStoredToken()
    setAuthToken(stored) // before the first request goes out
    return stored
  })

  const saveToken = useCallback(
    (next: string | null) => {
      setAuthToken(next)
      try {
        if (next) localStorage.setItem(TOKEN_KEY, next)
        else localStorage.removeItem(TOKEN_KEY)
      } catch {
        // storage blocked: the login lasts until the tab closes
      }
      setToken(next)
      if (!next) {
        queryClient.removeQueries({ queryKey: ['me'] })
        queryClient.removeQueries({ queryKey: ['cart'] })
        // Orders hold key codes: don't keep them in memory after logout.
        queryClient.removeQueries({ queryKey: ['orders'] })
        queryClient.removeQueries({ queryKey: ['order'] })
      }
    },
    [queryClient],
  )

  // Any request that finds the token expired logs the user out.
  useEffect(() => {
    setUnauthorizedHandler(() => saveToken(null))
    return () => setUnauthorizedHandler(null)
  }, [saveToken])

  // Logging in or out in another tab applies here too.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== TOKEN_KEY) return
      setAuthToken(event.newValue)
      setToken(event.newValue)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const me = useQuery<User>({
    queryKey: ['me', token],
    queryFn: async ({ signal }) => {
      try {
        return (await apiRequest<{ user: User }>('/auth/me', { signal })).user
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) saveToken(null)
        throw error
      }
    },
    enabled: token !== null,
    staleTime: Infinity,
    retry: false,
  })

  const status: AuthStatus =
    token === null ? 'guest' : me.isSuccess ? 'authenticated' : me.isError ? 'error' : 'loading'

  const signIn = useCallback(
    (result: { user: User; token: string }) => {
      queryClient.setQueryData(['me', result.token], result.user)
      saveToken(result.token)
    },
    [queryClient, saveToken],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      user: status === 'authenticated' ? (me.data ?? null) : null,
      status,
      login: async (email, password) =>
        signIn(await apiRequest('/auth/login', { method: 'POST', body: { email, password } })),
      register: async (input) => signIn(await apiRequest('/auth/register', { method: 'POST', body: input })),
      logout: async () => {
        try {
          await apiRequest('/auth/logout', { method: 'POST' })
        } catch {
          // already invalid on the server: logging out locally is enough
        }
        saveToken(null)
      },
    }),
    [status, me.data, signIn, saveToken],
  )

  return <AuthContext value={value}>{children}</AuthContext>
}
