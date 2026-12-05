import axios from "axios";
import { useAuthStore } from "@/stores/auth";
import { useGeneralStore } from "@/stores/general";

/** La sesión es de antes de un cambio de contraseña, bloqueo o baja del usuario. */
const SESSION_REVOKED = "SESSION_REVOKED";
/** Contraseña temporal sin cambiar: el back rechaza todo hasta cambiarla. */
const PASSWORD_CHANGE_REQUIRED = "PASSWORD_CHANGE_REQUIRED";
/** Superadmin sin verificación en dos pasos: ídem hasta configurarla. */
const MFA_SETUP_REQUIRED = "MFA_SETUP_REQUIRED";

export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig();
  const authStore = useAuthStore();
  const generalStore = useGeneralStore();
  const api = axios.create({
    baseURL: config.public.apiBaseUrl,
    headers: {
      common: {
        ...(axios.defaults.headers.common || {}),
      },
    },
  });

  // REQUEST INTERCEPTOR
  api.interceptors.request.use(
    (config) => {
      const token = authStore.token;
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    },
    (error) => Promise.reject(error)
  );

  // RESPONSE INTERCEPTOR
  api.interceptors.response.use(
    (response) => response,
    async (error) => {
      const status = error.response?.status;
      const code = error.response?.data?.error;
      // Solo redirigir a login por 401 si el usuario tenía una sesión activa.
      // Si es un guest (sin token), no redirigir para no interrumpir el flujo de compra.
      if (status === 401 && authStore.token) {
        await authStore.clearAuth();
        if (code === SESSION_REVOKED) {
          generalStore.setSnackbar({
            color: "info",
            message:
              "Tu sesión se cerró porque cambió la contraseña o el acceso de la cuenta. Ingresá de nuevo.",
          });
        }
        navigateTo("/auth/login");
      }
      // Una sesión guardada de antes no trae los flags: refrescarla los trae y
      // se abre el diálogo que corresponde.
      if (
        status === 403 &&
        ((code === PASSWORD_CHANGE_REQUIRED && !authStore.mustChangePassword) ||
          (code === MFA_SETUP_REQUIRED && !authStore.mfaSetupRequired))
      ) {
        await authStore.fetchSession(true);
      }
      return Promise.reject(error);
    }
  );

  return {
    provide: {
      api,
    },
  };
});
