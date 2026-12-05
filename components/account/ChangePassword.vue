<template>
  <v-form ref="formRef" @submit.prevent="save">
    <v-text-field
      v-model="actual"
      :label="temporal ? 'Contraseña temporal' : 'Contraseña actual'"
      type="password"
      variant="outlined"
      density="compact"
      autocomplete="current-password"
      :rules="[r.isRequired]"
    />
    <v-text-field
      v-model="nueva"
      label="Contraseña nueva"
      type="password"
      variant="outlined"
      density="compact"
      autocomplete="new-password"
      hint="Entre 10 y 72 caracteres. Una frase es más fácil de recordar."
      persistent-hint
      class="mb-2"
      :rules="[r.isRequired, r.isPassword]"
    />
    <v-text-field
      v-model="repetida"
      label="Repetir contraseña nueva"
      type="password"
      variant="outlined"
      density="compact"
      autocomplete="new-password"
      :rules="[r.isRequired, igual]"
    />
    <div class="d-flex ga-2">
      <slot name="actions" />
      <v-spacer v-if="$slots.actions" />
      <v-btn color="primary" variant="flat" type="submit" :loading="saving">
        Cambiar contraseña
      </v-btn>
    </div>
  </v-form>
</template>

<script setup lang="ts">
import { useValidations } from "~/composables/useValidations";
import { useAuthStore } from "~/stores/auth";
import { useGeneralStore } from "~/stores/general";

/**
 * Cambio de la propia contraseña. El back corta las demás sesiones (sube la
 * versión del token) y devuelve una sesión nueva para este dispositivo, que se
 * guarda acá: sin eso, la próxima llamada respondería 401 SESSION_REVOKED.
 */
defineProps<{ temporal?: boolean }>();
const emit = defineEmits<{ done: [] }>();

const r = useValidations();
const authStore = useAuthStore();
const generalStore = useGeneralStore();
const { $api } = useNuxtApp();

const formRef = ref<any>(null);
const actual = ref("");
const nueva = ref("");
const repetida = ref("");
const saving = ref(false);

const igual = (v: string) => v === nueva.value || "Las contraseñas no coinciden";

const save = async () => {
  const { valid } = (await formRef.value?.validate()) ?? { valid: false };
  if (!valid) return;
  saving.value = true;
  try {
    const { data } = await $api.post("auth/change-password", {
      passwordCurrent: actual.value,
      passwordNew: nueva.value,
    });
    if (data?.session) await authStore.applySession(data.session);
    generalStore.setSuccessSnackbar(
      "Listo. Cerramos la sesión en los demás dispositivos.",
    );
    formRef.value?.reset();
    emit("done");
  } catch (error: any) {
    generalStore.setErrorSnackbar(error);
  } finally {
    saving.value = false;
  }
};
</script>
