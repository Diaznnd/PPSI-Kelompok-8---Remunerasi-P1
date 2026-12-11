import { api, EVENT_SEGARKAN_NOTIFIKASI, HEADER_LATAR } from "@/lib/api"

/** Status notifikasi perangkat (Web Push) di browser ini. */
export type StatusPush = "memuat" | "tidak-didukung" | "server-nonaktif" | "ditolak" | "nonaktif" | "aktif"

const KUNCI_TAWARAN = "siremun:tawaran-push-ditutup"

export function pushDidukung(): boolean {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  )
}

function base64UrlKeUint8(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4)
  const mentah = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"))
  const hasil = new Uint8Array(new ArrayBuffer(mentah.length))
  for (let i = 0; i < mentah.length; i++) hasil[i] = mentah.charCodeAt(i)
  return hasil
}

let pendaftaran: Promise<ServiceWorkerRegistration> | null = null

function daftarkanServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (!pendaftaran) {
    pendaftaran = navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready)
    // Pesan dari service worker saat push masuk ketika tab terbuka: segarkan lonceng.
    navigator.serviceWorker.addEventListener("message", (e) => {
      if (e.data?.jenis === "notifikasi-baru") window.dispatchEvent(new Event(EVENT_SEGARKAN_NOTIFIKASI))
    })
  }
  return pendaftaran
}

async function kunciPublik(): Promise<string | null> {
  const res = await api.get("/push/kunci", { headers: HEADER_LATAR })
  return res.data?.aktif ? (res.data.public_key as string) : null
}

async function kirimLangganan(sub: PushSubscription): Promise<void> {
  await api.post("/push/langganan", sub.toJSON(), { headers: HEADER_LATAR })
}

/**
 * Cek status sekaligus menyinkronkan langganan yang sudah ada ke akun yang sedang login
 * (misal setelah ganti akun di perangkat yang sama).
 */
export async function siapkanPush(): Promise<StatusPush> {
  if (!pushDidukung()) return "tidak-didukung"
  try {
    if (!(await kunciPublik())) return "server-nonaktif"
    if (Notification.permission === "denied") return "ditolak"
    const reg = await daftarkanServiceWorker()
    const sub = await reg.pushManager.getSubscription()
    if (sub && Notification.permission === "granted") {
      await kirimLangganan(sub)
      return "aktif"
    }
    return "nonaktif"
  } catch {
    return "nonaktif"
  }
}

/** Minta izin ke pengguna lalu daftarkan perangkat. Harus dipanggil dari klik pengguna. */
export async function aktifkanPush(): Promise<StatusPush> {
  if (!pushDidukung()) return "tidak-didukung"
  const izin = await Notification.requestPermission()
  if (izin === "denied") return "ditolak"
  if (izin !== "granted") return "nonaktif"

  const kunci = await kunciPublik()
  if (!kunci) return "server-nonaktif"

  const reg = await daftarkanServiceWorker()
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlKeUint8(kunci) })
  }
  await kirimLangganan(sub)
  return "aktif"
}

export async function nonaktifkanPush(): Promise<StatusPush> {
  if (!pushDidukung()) return "tidak-didukung"
  const reg = await daftarkanServiceWorker()
  const sub = await reg.pushManager.getSubscription()
  if (sub) {
    await api.delete("/push/langganan", { data: { endpoint: sub.endpoint }, headers: HEADER_LATAR }).catch(() => {})
    await sub.unsubscribe().catch(() => false)
  }
  return "nonaktif"
}

/**
 * Saat logout: lepaskan perangkat dari akun di server agar pengguna berikutnya di perangkat
 * yang sama tidak menerima notifikasi akun sebelumnya. Izin browser tetap disimpan.
 */
export async function lepasPushSaatLogout(): Promise<void> {
  if (!pushDidukung() || !navigator.serviceWorker.controller) return
  try {
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (sub) {
      await api.delete("/push/langganan", { data: { endpoint: sub.endpoint }, headers: HEADER_LATAR })
    }
  } catch {
    // abaikan: logout tetap dilanjutkan
  }
}

export async function ujiPush(): Promise<number> {
  const res = await api.post("/push/uji", null, { headers: HEADER_LATAR })
  return Number(res.data?.terkirim ?? 0)
}

export const tawaranPushDitutup = () => localStorage.getItem(KUNCI_TAWARAN) === "1"
export const tutupTawaranPush = () => localStorage.setItem(KUNCI_TAWARAN, "1")
