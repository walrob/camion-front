<template>
  <!-- Persistente: con la contraseña temporal el back rechaza todo lo demás
       (403 PASSWORD_CHANGE_REQUIRED). Es la capa de UI de esa regla. -->
  <v-dialog :model-value="authStore.mustChangePassword" persistent max-width="460">
    <v-card rounded="lg" class="pa-6">
      <h2 class="text-h6 font-weight-bold mb-2">Elegí tu contraseña</h2>
      <p class="text-body-2 text-medium-emphasis mb-5">
        Ingresaste con una contraseña temporal que te dio un administrador.
        Para seguir, elegí una propia: sólo vos la vas a saber.
      </p>
      <AccountChangePassword temporal>
        <template #actions>
          <v-btn variant="text" @click="logout">Salir</v-btn>
        </template>
      </AccountChangePassword>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { useAuthStore } from "~/stores/auth";

const authStore = useAuthStore();

const logout = async () => {
  await authStore.logout();
  await navigateTo("/auth/login");
};
</script>
