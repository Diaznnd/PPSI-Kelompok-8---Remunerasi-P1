import axios from "axios"

let activeGetCount = 0
const listeners = new Set<() => void>()

function notifyListeners() {
  listeners.forEach((fn) => fn())
}

export function subscribeApiLoading(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getActiveGetCount() {
  return activeGetCount
}

export const URL_SESI_BERAKHIR = "/login?sesi=berakhir"

export const HEADER_LATAR = { "X-Aktivitas-Latar": "1", "X-Silent-Load": "1" } as const

export const EVENT_SEGARKAN_NOTIFIKASI = "notifikasi:segarkan"
export const EVENT_NOTIFIKASI_BARU = "notifikasi:baru"

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  headers: { Accept: "application/json" },
})

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("token")
  if (token) config.headers.Authorization = `Bearer ${token}`
  const method = (config.method ?? "get").toLowerCase()
  const isSilent = Boolean((config.headers as Record<string, unknown> | undefined)?.["X-Silent-Load"])
  if (method === "get" && !isSilent) {
    ;(config as any)._trackedGet = true
    activeGetCount += 1
    notifyListeners()
  }
  return config
})

api.interceptors.response.use(
  (res) => {
    if ((res.config as any)?._trackedGet) {
      activeGetCount = Math.max(0, activeGetCount - 1)
      notifyListeners()
    }
    const metode = (res.config?.method ?? "get").toLowerCase()
    if (metode !== "get" && !String(res.config?.url ?? "").includes("/notifikasi")) {
      window.dispatchEvent(new Event(EVENT_SEGARKAN_NOTIFIKASI))
    }
    return res
  },
  (err) => {
    if ((err.config as any)?._trackedGet) {
      activeGetCount = Math.max(0, activeGetCount - 1)
      notifyListeners()
    }
    const url: string = err.config?.url ?? ""
    if (err.response?.status === 401 && !url.includes("/login")) {
      sessionStorage.removeItem("token")
      window.location.href = URL_SESI_BERAKHIR
    }
    return Promise.reject(err)
  }
)