<template>
  <v-dialog v-model="dialog" max-width="420">
    <UiModalCard :title="title">
      <!-- Texto, nunca HTML: puede traer nombres cargados por usuarios (auditoría 2.1). -->
      <p
        v-for="(parrafo, i) in parrafos"
        :key="i"
        class="text-body-1"
        :class="i < parrafos.length - 1 ? 'mb-3' : 'mb-0'"
      >
        {{ parrafo }}
      </p>

      <template #footer>
        <v-btn variant="text" @click="response(false)">{{ cancelText }}</v-btn>
        <v-btn
          :color="esPeligroso ? 'error' : 'primary'"
          variant="flat"
          @click="response(true)"
        >
          {{ textoConfirmar }}
        </v-btn>
      </template>
    </UiModalCard>
  </v-dialog>
</template>

<script setup lang="ts">
import UiModalCard from "@/components/shared/UiModalCard.vue";
import type { PropType } from "vue";
import type { ResponseConfirm } from "~/types/enums";

const props = defineProps({
  title: {
    type: String,
    default: "Confirmar",
  },
  /** Texto plano; un array es un párrafo por elemento. */
  description: {
    type: [String, Array] as PropType<string | string[]>,
    default: () => [
      "¿Está seguro de realizar la operación?",
      "No se podrá revertir el cambio",
    ],
  },
  /**
   * Texto del botón que confirma. Conviene que sea el verbo de la acción
   * ("Eliminar", "Cancelar viaje"): un "Confirmar" obliga a releer la pregunta.
   * Si se omite y el título empieza con "Eliminar", el botón dice "Eliminar".
   */
  confirmText: { type: String, default: "" },
  /**
   * Texto del botón que cierra sin hacer nada. Cuando la acción es justamente
   * "cancelar algo", pasar "Volver": dos botones "Cancelar" con sentidos
   * opuestos son la receta de un clic equivocado.
   */
  cancelText: { type: String, default: "Cancelar" },
  /**
   * Botón de confirmar en rojo. Si no se pasa, se deduce del título: eliminar
   * o cancelar algo es destructivo.
   */
  danger: { type: Boolean as PropType<boolean | undefined>, default: undefined },
  detail: {
    type: String,
    default: "Aplicar a todos los profesionales",
  },
});

const parrafos = computed(() =>
  Array.isArray(props.description) ? props.description : [props.description],
);

const esPeligroso = computed(
  () => props.danger ?? /^(eliminar|cancelar|borrar|quitar)\b/i.test(props.title),
);

const textoConfirmar = computed(
  () =>
    props.confirmText ||
    (/^eliminar\b/i.test(props.title) ? "Eliminar" : "Confirmar"),
);

const dialog = defineModel<boolean>();

const emit = defineEmits(["save"]);

const response = (value: boolean) => {
  const payload: ResponseConfirm = {
    resp: value,
  };
  emit("save", payload);
  dialog.value = false;
};
</script>
