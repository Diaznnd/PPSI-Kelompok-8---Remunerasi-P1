import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"
import { api, URL_SESI_BERAKHIR } from "@/lib/api"
import { PengawasSesi } from "@/components/PengawasSesi"
import { lepasPushSaatLogout } from "@/lib/webPush"
import type { Peran } from "@/lib/peran"
import { getAbilities, type Ability } from "@/lib/rbac"

export type PeranUnit = {
  peran: string
  unit_id: number | null
  unit_nama: string | null
}

export type Akun = {
  id: number
  username: string
  email?: string | null
  login_at?: string | null
  peran: Peran
  pegawai_id?: number
  NIP?: string
  nama?: string
  unit_nama?: string
  daftar_peran?: PeranUnit[]
  abilities?: Ability[]
  /** Batas sesi tanpa aktivitas (menit) dari server; 0 = tanpa batas. */
  sesi_tanpa_aktivitas_menit?: number
}

const BATAS_SESI_BAWAAN = 30

type AuthCtx = {
  akun: Akun | null
  loading: boolean
  login: (username: string, password: string) => Promise<Akun>
  logout: () => void
}

const Ctx = createContext<AuthCtx>(null!)
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [akun, setAkun] = useState<Akun | null>(null)
  const [loading, setLoading] = useState<boolean>(() => !!sessionStorage.getItem("token"))

  useEffect(() => {
    const token = sessionStorage.getItem("token")
    if (!token) {
      setLoading(false)
      return
    }

    // Ambil data identitas dan abilities dari API Backend (/api/me)
    api.get("/me")
      .then((r) => {
        const data = r.data
        setAkun({
          id: data.id,
          username: data.username,
          email: data.email,
          login_at: data.login_at,
          peran: data.peran,
          nama: data.nama,
          unit_nama: data.unit_nama,
          pegawai_id: data.pegawai_id,
          NIP: data.NIP,
          daftar_peran: data.daftar_peran,
          abilities: data.abilities && data.abilities.length > 0 ? data.abilities : getAbilities(data.peran),
          sesi_tanpa_aktivitas_menit: data.sesi_tanpa_aktivitas_menit ?? BATAS_SESI_BAWAAN,
        })
      })
      .catch(() => {
        sessionStorage.removeItem("token")
        setAkun(null)
      })
      .finally(() => setLoading(false))
  }, [])

  const login = async (username: string, password: string): Promise<Akun> => {
    // Autentikasi langsung ke database melalui POST /api/login
    const { data } = await api.post("/login", { username, password })
    sessionStorage.setItem("token", data.token)
    sessionStorage.setItem("aktivitas_terakhir", String(Date.now()))

    const user: Akun = {
      id: data.akun.id,
      username: data.akun.username,
      email: data.akun.email,
      login_at: data.akun.login_at,
      peran: data.akun.peran,
      nama: data.akun.nama,
      unit_nama: data.akun.unit_nama,
      pegawai_id: data.akun.pegawai_id,
      NIP: data.akun.NIP,
      daftar_peran: data.akun.daftar_peran,
      abilities: data.abilities && data.abilities.length > 0 ? data.abilities : getAbilities(data.akun.peran),
      sesi_tanpa_aktivitas_menit: data.sesi_tanpa_aktivitas_menit ?? BATAS_SESI_BAWAAN,
    }

    setAkun(user)
    return user
  }

  const logout = () => {
    // Logout dengan menghapus token di backend dan session storage
    lepasPushSaatLogout()
      .then(() => api.post("/logout"))
      .catch(() => {})
      .finally(() => {
        sessionStorage.removeItem("token")
        setAkun(null)
        window.location.href = "/login"
      })
  }

  /** Sesi berakhir karena tidak ada aktivitas: hapus token di server lalu kembali ke login dengan pesan. */
  const akhiriSesi = useCallback(() => {
    lepasPushSaatLogout()
      .then(() => api.post("/logout"))
      .catch(() => {})
      .finally(() => {
        sessionStorage.removeItem("token")
        sessionStorage.removeItem("aktivitas_terakhir")
        setAkun(null)
        window.location.href = URL_SESI_BERAKHIR
      })
  }, [])

  const batasSesi = akun?.sesi_tanpa_aktivitas_menit ?? BATAS_SESI_BAWAAN

  return (
    <Ctx.Provider value={{ akun, loading, login, logout }}>
      {children}
      {akun && batasSesi > 0 && <PengawasSesi batasMenit={batasSesi} onBerakhir={akhiriSesi} />}
    </Ctx.Provider>
  )
}
