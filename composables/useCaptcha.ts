/**
 * reCAPTCHA v3 en los formularios públicos (login, alta de empresa y recuperar
 * contraseña; auditoría 1.x). Es invisible: no le pide nada a la persona.
 *
 * Se activa con NUXT_PUBLIC_RECAPTCHA_SITE_KEY; sin ella no se carga el script
 * y no se manda token (desarrollo). En producción va junto con
 * RECAPTCHA_SECRET_KEY en el back: si el back la tiene y el front no, esos
 * formularios quedan rechazados.
 */

interface Grecaptcha {
  ready(cb: () => void): void
  execute(siteKey: string, options: { action: string }): Promise<string>
}

declare global {
  interface Window {
    grecaptcha?: Grecaptcha
  }
}

let loading: Promise<Grecaptcha> | null = null

function loadScript(siteKey: string): Promise<Grecaptcha> {
  if (loading) return loading
  loading = new Promise<Grecaptcha>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(siteKey)}`
    script.async = true
    script.onload = () => {
      const g = window.grecaptcha
      if (!g) return reject(new Error('reCAPTCHA no se cargó'))
      g.ready(() => resolve(g))
    }
    script.onerror = () => reject(new Error('reCAPTCHA no se cargó'))
    document.head.appendChild(script)
  }).catch((error) => {
    // Se puede reintentar en el próximo envío (p. ej. si se cortó la conexión).
    loading = null
    throw error
  })
  return loading
}

export const useCaptcha = () => {
  const siteKey = String(useRuntimeConfig().public.recaptchaSiteKey ?? '').trim()

  /** Carga el script antes del envío, para que el primer intento no espere. */
  const preload = () => {
    if (siteKey && import.meta.client) loadScript(siteKey).catch(() => {})
  }

  /**
   * Header con el token para la acción (tiene que coincidir con la del back).
   * Si el captcha no está configurado, o Google no responde, va vacío: en el
   * segundo caso el back responde con un mensaje claro.
   */
  const captchaHeaders = async (action: string): Promise<Record<string, string>> => {
    if (!siteKey || !import.meta.client) return {}
    try {
      const g = await loadScript(siteKey)
      const token = await g.execute(siteKey, { action })
      return { 'x-captcha-token': token }
    } catch {
      return {}
    }
  }

  return { enabled: !!siteKey, preload, captchaHeaders }
}
