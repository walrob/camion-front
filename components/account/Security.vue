<template>
  <div>
    <v-card border flat rounded="lg" class="pa-5 mb-4">
      <div class="text-subtitle-1 font-weight-medium mb-1">Contraseña</div>
      <p class="text-body-2 text-medium-emphasis mb-4">
        Al cambiarla se cierra la sesión en todos los demás dispositivos.
      </p>
      <div style="max-width: 420px">
        <AccountChangePassword />
      </div>
    </v-card>

    <v-card border flat rounded="lg" class="pa-5">
      <div class="text-subtitle-1 font-weight-medium mb-3">
        Verificación en dos pasos
      </div>
      <AccountTwoFactor />
    </v-card>
  </div>
</template>

<script setup lang="ts">
/** Seguridad de la propia cuenta: contraseña y verificación en dos pasos. */
</script>
