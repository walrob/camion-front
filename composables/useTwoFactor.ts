/** Estado de la verificación en dos pasos de la propia cuenta (ver back, auth/two-factor.service). */
export interface TwoFactorStatus {
  /** Falso si el servidor no tiene la clave para cifrar los secretos: no se puede activar. */
  available: boolean
  enabled: boolean
  enabledAt: string | null
  recoveryCodesLeft: number
}

/** Mensaje del back, o uno genérico. */
export const apiErrorMessage = (error: any, fallback = 'Error inesperado'): string => {
  const message = error?.response?.data?.message
  return typeof message === 'string' ? message : Array.isArray(message) ? message[0] : fallback
}

export const useTwoFactor = () => {
  const { $api } = useNuxtApp()

  const getStatus = async (): Promise<TwoFactorStatus> => (await $api.get('auth/2fa')).data

  const setup = async (): Promise<{ secret: string; otpauthUri: string }> =>
    (await $api.post('auth/2fa/setup')).data

  const enable = async (code: string): Promise<{ recoveryCodes: string[] }> =>
    (await $api.post('auth/2fa/enable', { code: code.trim() })).data

  const disable = async (password: string, code: string): Promise<void> => {
    await $api.post('auth/2fa/disable', { password, code: code.trim() })
  }

  return { getStatus, setup, enable, disable }
}
