<script setup lang="ts">
import { useAuthStore } from "~/stores/auth";

definePageMeta({ layout: "driver" });
useHead({ title: "Mi cuenta" });
useDriverPage({ title: "Mi cuenta", subtitle: "Contraseña y seguridad", back: "/chofer" });

const authStore = useAuthStore();
const logout = async () => {
  await authStore.logout();
  await navigateTo("/auth/login");
};
</script>

<template>
  <div>
    <AccountSecurity />
    <v-btn block variant="tonal" color="error" class="mt-4" prepend-icon="mdi-logout" @click="logout">
      Cerrar sesión
    </v-btn>
  </div>
</template>
