import { useAuth } from "@/context/AuthContext"
import { hasAbility, hasAnyAbility, hasAllAbilities, getAbilities, type Ability } from "@/lib/rbac"

export function useRBAC() {
  const { akun } = useAuth()

  const can = (ability: Ability): boolean => {
    if (!akun) return false
    if (akun.abilities && akun.abilities.length > 0) {
      return akun.abilities.includes(ability)
    }
    return hasAbility(akun.peran, ability)
  }

  const canAny = (abilities: Ability[]): boolean => {
    if (!akun) return false
    if (akun.abilities && akun.abilities.length > 0) {
      return abilities.some((ability) => akun.abilities!.includes(ability))
    }
    return hasAnyAbility(akun.peran, abilities)
  }

  const canAll = (abilities: Ability[]): boolean => {
    if (!akun) return false
    if (akun.abilities && akun.abilities.length > 0) {
      return abilities.every((ability) => akun.abilities!.includes(ability))
    }
    return hasAllAbilities(akun.peran, abilities)
  }

  const abilities = akun?.abilities && akun.abilities.length > 0
    ? akun.abilities
    : (akun ? getAbilities(akun.peran) : [])

  const hasRole = (role: string): boolean => {
    return akun?.peran === role
  }

  return {
    can,
    canAny,
    canAll,
    abilities,
    hasRole,
    peran: akun?.peran,
  }
}
