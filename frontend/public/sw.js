/* Service worker SIREMUN-P1: menampilkan Web Push notification dari server. */

self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()))

self.addEventListener("push", (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { pesan: event.data ? event.data.text() : "" }
  }

  const judul = data.judul || "SIREMUN-P1"
  const url = data.url || "/"

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((tab) => {
      // Tab aplikasi sedang dibuka & difokuskan: lonceng di aplikasi sudah menampilkan toast.
      const fokus = tab.some((c) => c.focused)
      tab.forEach((c) => c.postMessage({ jenis: "notifikasi-baru" }))
      if (fokus) return undefined

      return self.registration.showNotification(judul, {
        body: data.pesan || "",
        icon: "/logo_unand.png",
        badge: "/logo_unand.png",
        tag: data.tag,
        data: { url },
      })
    }),
  )
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const tujuan = new URL(event.notification.data?.url || "/", self.location.origin).href

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((tab) => {
      const ada = tab.find((c) => c.url.startsWith(self.location.origin))
      if (ada) {
        return ada.focus().then((c) => (c && "navigate" in c ? c.navigate(tujuan) : c))
      }
      return self.clients.openWindow(tujuan)
    }),
  )
})
