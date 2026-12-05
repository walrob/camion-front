<template>
  <v-dialog v-model="dialog" max-width="400">
    <UiModalCard :title="title">
      <v-row>
        <v-col cols="12">
          <!-- Texto, nunca HTML: puede traer nombres cargados por usuarios (auditoría 2.1). -->
          <p
            v-for="(parrafo, i) in parrafos"
            :key="i"
            :class="i < parrafos.length - 1 ? 'mb-3' : 'mb-0'"
          >
            {{ parrafo }}
          </p>
        </v-col>
      </v-row>

      <template #footer>
        <v-btn text="Cancelar" variant="text" @click="response(false)"></v-btn>
        <v-btn
          color="primary"
          variant="tonal"
          text="Confirmar"
          @click="response(true)"
        ></v-btn>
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
  detail: {
    type: String,
    default: "Aplicar a todos los profesionales",
  },
});

const parrafos = computed(() =>
  Array.isArray(props.description) ? props.description : [props.description],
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
