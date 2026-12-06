<script setup lang="ts">
import { useDisplay } from "vuetify";

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    title: string;
    maxWidth?: number | string;
    /** Estado de guardado (spinner en el botón principal). */
    loading?: boolean;
    saveText?: string;
    cancelText?: string;
    saveDisabled?: boolean;
    /**
     * En celular el formulario ocupa toda la pantalla. Es lo que se espera de
     * un formulario en el teléfono: más lugar para los campos y el teclado no
     * tapa la mitad de una ventanita flotante.
     */
    fullscreenMobile?: boolean;
  }>(),
  {
    maxWidth: 640,
    saveText: "Guardar",
    cancelText: "Cancelar",
    fullscreenMobile: true,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  save: [];
  cancel: [];
}>();

const { xs } = useDisplay();
const pantallaCompleta = computed(() => props.fullscreenMobile && xs.value);
</script>

<template>
  <!--
    Shell reutilizable para diálogos de formulario:
    título fijo + cuerpo scrollable + acciones pegajosas abajo.
    Ideal para formularios largos en mobile (no se pierde el botón Guardar).
  -->
  <v-dialog
    :model-value="modelValue"
    :max-width="pantallaCompleta ? undefined : maxWidth"
    :fullscreen="pantallaCompleta"
    :transition="pantallaCompleta ? 'dialog-bottom-transition' : undefined"
    scrollable
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card :rounded="pantallaCompleta ? 0 : 'lg'">
      <v-card-title class="d-flex align-center ga-2 py-3 pe-2">
        <span class="text-h6 font-weight-bold text-wrap flex-grow-1">{{ title }}</span>
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          aria-label="Cerrar"
          @click="emit('cancel')"
        />
      </v-card-title>
      <v-divider />

      <v-card-text class="py-4">
        <slot />
      </v-card-text>

      <v-divider />
      <v-card-actions>
        <slot name="actions-prepend" />
        <v-spacer />
        <v-btn variant="text" @click="emit('cancel')">{{ cancelText }}</v-btn>
        <v-btn
          color="primary"
          variant="flat"
          :loading="loading"
          :disabled="saveDisabled"
          :class="{ 'flex-grow-1': pantallaCompleta }"
          @click="emit('save')"
        >
          {{ saveText }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
