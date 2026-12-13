import { useAuth } from "@/context/AuthContext"
import { useRBAC } from "@/hooks/useRBAC"
import type { Ability } from "@/lib/rbac"
import type { Peran } from "@/lib/peran"
import { Navigate, useLocation } from "react-router-dom"
import type { ReactNode } from "react"

type ProtectedRouteProps = {
  children: ReactNode
  ability?: Ability
  anyOf?: Ability[]
  allOf?: Ability[]
  role?: Peran
  anyRole?: Peran[]
  redirectTo?: string
}

export function ProtectedRoute({
  children,
  ability,
  anyOf,
  allOf,
  role,
  anyRole,
  redirectTo = "/unauthorized",
}: ProtectedRouteProps) {
  const { akun, loading } = useAuth()
  const { can, canAny, canAll, hasRole } = useRBAC()
  const location = useLocation()

  if (loading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>
  }

  if (!akun) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (role && !hasRole(role)) {
    return <Navigate to={redirectTo} replace />
  }

  if (anyRole && !anyRole.includes(akun.peran)) {
    return <Navigate to={redirectTo} replace />
  }

  if (ability && !can(ability)) {
    return <Navigate to={redirectTo} replace />
  }

  if (anyOf && !canAny(anyOf)) {
    return <Navigate to={redirectTo} replace />
  }

  if (allOf && !canAll(allOf)) {
    return <Navigate to={redirectTo} replace />
  }

  return <>{children}</>
}
