// Client for the Flask backend (backend/app.py).
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5000").replace(/\/$/, "")

const TOKEN_KEY = "retina.token"
const USER_KEY = "retina.user"

export type User = { id: number; name: string; email: string; role: "clinician" | "researcher" }

export type Probability = { code: string; label: string; value: number }

export type Scan = {
  id: string
  patientRef: string | null
  filename: string
  createdAt: number
  imageUrl: string
  prediction: {
    code: "CNV" | "DME" | "DRUSEN" | "NORMAL"
    label: string
    severity: "urgent" | "routine" | "none"
    advice: string
    confidence: number
  }
  probabilities: Probability[]
}

export type Metrics = {
  dataset: string
  model: string
  classes: string[]
  train_counts: number[]
  test_images: number
  test_accuracy: number
  macro_f1: number
  roc_auc: Record<string, number>
  confusion_matrix: number[][]
  history: { loss: number[]; accuracy: number[]; val_loss: number[]; val_accuracy: number[] }
  classDetails: { code: string; label: string; severity: string; advice: string }[]
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    return null
  }
}

export function getToken(): string | null {
  return storage()?.getItem(TOKEN_KEY) ?? null
}

export function getUser(): User | null {
  const raw = storage()?.getItem(USER_KEY)
  try {
    return raw ? (JSON.parse(raw) as User) : null
  } catch {
    return null
  }
}

export function saveSession(token: string, user: User) {
  storage()?.setItem(TOKEN_KEY, token)
  storage()?.setItem(USER_KEY, JSON.stringify(user))
}

export function clearSession() {
  storage()?.removeItem(TOKEN_KEY)
  storage()?.removeItem(USER_KEY)
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const token = getToken()
  if (token) headers.set("Authorization", `Bearer ${token}`)
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json")
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers })
  } catch {
    throw new ApiError(`Cannot reach the analysis server at ${API_URL}. Is the backend running?`, 0)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 401) clearSession()
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status)
  }
  return data as T
}

export const api = {
  signup: (body: { name: string; email: string; password: string; role: string }) =>
    request<{ token: string; user: User }>("/api/auth/signup", { method: "POST", body: JSON.stringify(body) }),
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  me: () => request<{ user: User }>("/api/auth/me"),
  analyse: (file: File, patientRef: string) => {
    const form = new FormData()
    form.append("image", file)
    if (patientRef) form.append("patientRef", patientRef)
    return request<Scan>("/api/scans", { method: "POST", body: form })
  },
  scans: () => request<{ scans: Scan[] }>("/api/scans"),
  scan: (id: string) => request<Scan>(`/api/scans/${encodeURIComponent(id)}`),
  metrics: () => request<Metrics>("/api/metrics"),
  health: () => request<{ status: string; model_status: string; detail: string | null }>("/api/health"),
}

export function imageSrc(scan: Scan): string {
  return `${API_URL}${scan.imageUrl}?token=${encodeURIComponent(getToken() || "")}`
}

export const SEVERITY_STYLE: Record<string, { badge: string; ring: string; text: string }> = {
  urgent: { badge: "bg-red-100 text-red-800", ring: "border-red-200 bg-red-50", text: "Refer urgently" },
  routine: { badge: "bg-amber-100 text-amber-800", ring: "border-amber-200 bg-amber-50", text: "Routine follow-up" },
  none: { badge: "bg-emerald-100 text-emerald-800", ring: "border-emerald-200 bg-emerald-50", text: "No action" },
}

export function formatDate(ts: number): string {
  return new Date(ts * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}
