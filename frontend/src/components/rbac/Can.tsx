import { useRBAC } from "@/hooks/useRBAC"
import type { Ability } from "@/lib/rbac"
import type { ReactNode } from "react"

type CanProps = {
  ability?: Ability
  anyOf?: Ability[]
  allOf?: Ability[]
  children: ReactNode
  fallback?: ReactNode
}

export function Can({ ability, anyOf, allOf, children, fallback = null }: CanProps) {
  const { can, canAny, canAll } = useRBAC()

  let hasPermission = false

  if (ability) {
    hasPermission = can(ability)
  } else if (anyOf) {
    hasPermission = canAny(anyOf)
  } else if (allOf) {
    hasPermission = canAll(allOf)
  }

  return hasPermission ? <>{children}</> : <>{fallback}</>
}
