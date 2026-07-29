const BASE = '/api/v1'

// The backend silently re-issues a fresh token on every authenticated
// request (see REFRESHED_TOKEN_HEADER in backend/app/api/dependencies/auth.py)
// so the session only expires after real inactivity, not a fixed TTL from
// login. Every call site that attaches an Authorization header — including
// the raw fetch() calls that bypass this file for file uploads — must pass
// its response through captureRefreshedToken() to keep that alive.
const REFRESH_HEADER = 'X-Refreshed-Token'

export function captureRefreshedToken(res: Response) {
  const refreshed = res.headers.get(REFRESH_HEADER)
  if (refreshed) sessionStorage.setItem('access_token', refreshed)
}

function getToken(): string | null {
  return sessionStorage.getItem('access_token')
}

export function clearToken() {
  sessionStorage.removeItem('access_token')
}

async function request<T>(path: string, options: RequestInit = {}, skipContentType = false): Promise<T> {
  const token = getToken()
  const headers: Record<string, string> = {
    ...(skipContentType ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string>),
  }
  if (token) headers['Authorization'] = `Bearer ${token}`

  const res = await fetch(`${BASE}${path}`, { ...options, headers })
  captureRefreshedToken(res)
  if (!res.ok) {
    const text = await res.text()
    let detail = text
    try {
      const json = JSON.parse(text)
      detail = json.detail ?? text
    } catch { /* ignore */ }
    if (res.status === 403 && detail === 'account_on_hold') {
      clearToken()
      window.location.href = '/account-locked'
      throw new Error('account_on_hold')
    }
    throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail))
  }
  return res.json() as Promise<T>
}

async function requestBlob(path: string): Promise<{ blob: Blob; filename: string | null }> {
  const token = getToken()
  const headers: Record<string, string> = {}
  if (token) headers['Authorization'] = `Bearer ${token}`
  const res = await fetch(`${BASE}${path}`, { headers })
  captureRefreshedToken(res)
  if (!res.ok) {
    const text = await res.text()
    let detail = text
    try { detail = JSON.parse(text).detail ?? text } catch { /* ignore */ }
    throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail))
  }
  const disposition = res.headers.get('Content-Disposition') ?? ''
  const match = disposition.match(/filename="?([^"]+)"?/)
  return { blob: await res.blob(), filename: match ? match[1] : null }
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body !== undefined ? JSON.stringify(body) : undefined }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PUT', body: body !== undefined ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PATCH', body: body !== undefined ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  postForm: <T>(path: string, body: FormData) =>
    request<T>(path, { method: 'POST', body }, true),
  downloadFile: async (path: string, fallbackFilename: string) => {
    const { blob, filename } = await requestBlob(path)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename ?? fallbackFilename
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  },
}
