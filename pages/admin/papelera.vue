<script setup lang="ts">
import PageHeader from "~/components/shared/PageHeader.vue";
import { useGeneralStore } from "~/stores/general";

/**
 * Papelera (auditoría 3.3, G4): lo borrado de la empresa y su recuperación.
 * Cada rol ve sólo lo que puede borrar; el back lo resuelve y lo vuelve a
 * controlar al recuperar (esto es UI).
 */
definePageMeta({
  layout: "admin",
  roles: ["admin", "manager", "dispatcher", "hr", "maintenance"],
});
useHead({ title: "Papelera" });

interface ItemPapelera {
  kind: string;
  id: string;
  label: string;
  detail: string | null;
  deletedAt: string;
  deletedByName: string | null;
}

const TIPOS: Record<string, string> = {
  trucks: "Camiones",
  trailers: "Acoplados",
  fleets: "Flotas",
  drivers: "Choferes",
  employees: "Legajos",
  certifications: "Certificaciones",
  movements: "Movimientos de RRHH",
  documents: "Documentos",
  "maintenance-plans": "Planes de mantenimiento",
  trips: "Viajes",
  fuel: "Combustible",
};

const { get, post } = useApi();
const generalStore = useGeneralStore();

const cargando = ref(true);
const items = ref<ItemPapelera[]>([]);
const tipos = ref<string[]>([]);
const filtro = ref<string | null>(null);
const recuperando = ref<string | null>(null);

const visibles = computed(() =>
  filtro.value ? items.value.filter((i) => i.kind === filtro.value) : items.value,
);

const cargar = async () => {
  cargando.value = true;
  try {
    const r = await get<{ kinds: string[]; items: ItemPapelera[] }>("trash");
    items.value = r.items;
    tipos.value = r.kinds;
  } catch (error) {
    generalStore.setErrorSnackbar(error);
  } finally {
    cargando.value = false;
  }
};

const recuperar = async (item: ItemPapelera) => {
  recuperando.value = `${item.kind}:${item.id}`;
  try {
    const r = await post<{ message: string }>(`trash/${item.kind}/${item.id}/restore`);
    generalStore.setSuccessSnackbar(r.message);
    items.value = items.value.filter((i) => !(i.kind === item.kind && i.id === item.id));
  } catch (error) {
    generalStore.setErrorSnackbar(error);
  } finally {
    recuperando.value = null;
  }
};

const cuando = (v: string) => new Date(v).toLocaleString("es-AR");

onMounted(cargar);
</script>

<template>
  <div>
    <PageHeader title="Papelera" subtitle="Lo que se borró y se puede recuperar" />

    <v-card border flat rounded="lg" class="pa-4">
      <div class="d-flex flex-wrap ga-2 mb-4">
        <v-chip
          :variant="filtro === null ? 'flat' : 'outlined'"
          color="primary"
          @click="filtro = null"
        >
          Todo
        </v-chip>
        <v-chip
          v-for="t in tipos"
          :key="t"
          :variant="filtro === t ? 'flat' : 'outlined'"
          color="primary"
          @click="filtro = t"
        >
          {{ TIPOS[t] ?? t }}
        </v-chip>
      </div>

      <v-progress-linear v-if="cargando" indeterminate color="primary" />

      <div
        v-else-if="!visibles.length"
        class="text-body-2 text-medium-emphasis text-center py-8"
      >
        No hay nada en la papelera.
      </div>

      <v-list v-else lines="two">
        <v-list-item v-for="item in visibles" :key="`${item.kind}:${item.id}`">
          <v-list-item-title>{{ item.label }}</v-list-item-title>
          <v-list-item-subtitle>
            <span v-if="item.detail">{{ item.detail }} · </span>
            Borrado el {{ cuando(item.deletedAt) }}
            <span v-if="item.deletedByName"> por {{ item.deletedByName }}</span>
          </v-list-item-subtitle>
          <template #append>
            <v-btn
              variant="tonal"
              color="primary"
              size="small"
              prepend-icon="mdi-restore"
              :loading="recuperando === `${item.kind}:${item.id}`"
              @click="recuperar(item)"
            >
              Recuperar
            </v-btn>
          </template>
        </v-list-item>
      </v-list>
    </v-card>
  </div>
</template>
