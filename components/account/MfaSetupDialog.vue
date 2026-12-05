<template>
  <!-- Persistente: hasta configurarla, el back rechaza todo lo demás
       (403 MFA_SETUP_REQUIRED). Es la capa de UI de esa regla. -->
  <v-dialog :model-value="authStore.mfaSetupRequired" persistent max-width="560">
    <v-card rounded="lg" class="pa-6">
      <h2 class="text-h6 font-weight-bold mb-2">Protegé tu cuenta</h2>
      <p class="text-body-2 text-medium-emphasis mb-5">
        Tu cuenta administra todas las empresas de la plataforma. Para seguir,
        activá la verificación en dos pasos.
      </p>
      <AccountTwoFactor @done="onDone" />
      <div class="d-flex justify-end mt-4">
        <v-btn variant="text" size="small" @click="logout">Salir</v-btn>
      </div>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { useAuthStore } from "~/stores/auth";

const authStore = useAuthStore();

// Recién cuando confirmó que guardó los códigos: refrescar la sesión trae el
// flag apagado y cierra el diálogo.
const onDone = () => authStore.fetchSession(true);

const logout = async () => {
  await authStore.logout();
  await navigateTo("/auth/login");
};
</script>
