<script setup lang="ts">
import PageHeader from "~/components/shared/PageHeader.vue";
import { ref, onMounted } from "vue";
import { storeToRefs } from "pinia";
import { useDebounceFn } from "@vueuse/core";
import { useTripStore } from "~/stores/trip";
import { tripStatusOptions, useTripStatus } from "~/composables/useTripStatus";
import VoiceTextField from "~/components/form/VoiceTextField.vue";
import TablePagination from "~/components/shared/TablePagination.vue";
import TripFormDialog from "~/components/trip/TripFormDialog.vue";
import ModalConfirm from "~/components/modal/Confirm.vue";
import TableExcelActions from "~/components/shared/TableExcelActions.vue";
import type { Trip } from "~/types/trip";

definePageMeta({
  layout: "admin",
  roles: ["admin", "dispatcher", "manager", "auditor"],
});

useHead({ title: "Viajes" });

const route = useRoute();
const tripStore = useTripStore();
const { trips, loading, pagination, driverOptions } = storeToRefs(tripStore);
const { tripStatus } = useTripStatus();
const onSearch = useDebounceFn(() => tripStore.getTrips(), 350);

const dialog = ref(false);
const selected = ref<Trip | null>(null);
const confirm = ref(false);
const action = ref<(() => Promise<any>) | null>(null);
const confirmText = ref("");
const confirmTitle = ref("");
/** Verbo del botón: "Cancelar viaje" / "Eliminar", nunca un "Confirmar" ambiguo. */
const confirmBtn = ref("");

// "Demorado" es un corte del panel (en curso con llegada planificada vencida),
// no un estado del viaje: se ofrece en el mismo selector para que el filtro
// con el que se llega desde el panel se vea y se pueda sacar como cualquier otro.
const opcionesDeEstado = [
  ...tripStatusOptions,
  { value: "delayed", label: "Demorado", color: "warning" },
];

const headers = [
  { title: "Código", value: "code" },
  { title: "Origen", value: "origin" },
  { title: "Destino", value: "destination" },
  { title: "Camión", value: "truck.plate" },
  { title: "Chofer", value: "driverName", sortable: false },
  { title: "Estado", value: "status" },
  { title: "Acciones", value: "actions", sortable: false },
];

const openNew = () => {
  selected.value = null;
  dialog.value = true;
};
const openEdit = (t: Trip) => {
  selected.value = t;
  dialog.value = true;
};
const askCancel = (t: Trip) => {
  confirmTitle.value = "Cancelar viaje";
  confirmBtn.value = "Cancelar viaje";
  confirmText.value = `¿Cancelar el viaje ${t.code}?`;
  action.value = () => tripStore.cancelTrip(t.id);
  confirm.value = true;
};
const askDelete = (t: Trip) => {
  confirmTitle.value = "Eliminar viaje";
  confirmBtn.value = "Eliminar";
  confirmText.value = `¿Eliminar el viaje ${t.code}?`;
  action.value = () => tripStore.deleteTrip(t.id);
  confirm.value = true;
};
const onConfirm = async (payload: { resp: boolean }) => {
  if (payload.resp && action.value) await action.value();
  action.value = null;
};
const changePage = (page: number) => {
  pagination.value.currentPage = page;
  tripStore.getTrips();
};
// Al cambiar un filtro volvemos a la primera página para no quedar en una página
// que ya no existe con el nuevo resultado.
const reload = () => {
  pagination.value.currentPage = 1;
  tripStore.getTrips();
};

onMounted(async () => {
  // Choferes para el filtro. Además, permitimos llegar acá con el chofer ya
  // preseleccionado desde RRHH (?driverId= directo, o ?employeeId= a resolver
  // contra el legajo del chofer).
  if (!driverOptions.value.length) await tripStore.loadFormOptions();

  const { driverId, employeeId, status, from, to } = route.query;
  if (typeof driverId === "string") {
    tripStore.filterDriver = driverId;
  } else if (typeof employeeId === "string") {
    const match = driverOptions.value.find((d) => d.employeeId === employeeId);
    if (match) tripStore.filterDriver = match.id;
  }

  // Desde el panel se llega con el corte ya aplicado (?status=finished&from&to,
  // o ?status=delayed). El rango, si viene, reemplaza al precargado: la
  // pregunta es "los del período", no "los de los últimos 15 días".
  if (typeof status === "string") {
    tripStore.filterStatus = status;
    tripStore.filterFrom = typeof from === "string" ? from : null;
    tripStore.filterTo = typeof to === "string" ? to : null;
  }

  tripStore.getTrips();
});

// Desde el buscador (Ctrl+K): «Nuevo viaje» y un viaje encontrado por código.
useAccionDeQuery("nuevo", openNew);
useAccionDeQuery("buscar", (codigo) => {
  tripStore.search = codigo;
  reload();
});
</script>

<template>
  <div>
    <PageHeader title="Viajes" subtitle="Planificación y asignación de viajes">
      <template #actions>
        <!--
          Solo descarga: un viaje tiene máquina de estados (asignado → en curso
          → finalizado), checklist y bitácora. Crearlos desde una planilla
          saltearía todo eso.
        -->
        <TableExcelActions
          export-url="trips/export/"
          export-name="viajes.xlsx"
          :export-params="{
            search: tripStore.search,
            ...tripStore.statusParams(),
            driverId: tripStore.filterDriver,
            from: tripStore.filterFrom,
            to: tripStore.filterTo,
            sortBy: tripStore.sortBy,
            order: tripStore.sortOrder,
          }"
          :disabled="!trips.length"
        />
        <v-btn color="primary" prepend-icon="mdi-plus" @click="openNew"
          >Nuevo viaje</v-btn
        >
      </template>
    </PageHeader>

    <RetentionNotice />

    <div class="d-flex flex-wrap ga-2 align-center mb-4">
      <VoiceTextField
        v-model="tripStore.search"
        label="Buscar código / destino"
        variant="outlined"
        density="compact"
        hide-details
        style="min-width: 240px; max-width: 360px"
        @update:model-value="onSearch"
      />
      <v-select
        v-model="tripStore.filterStatus"
        :items="opcionesDeEstado"
        item-title="label"
        item-value="value"
        label="Estado"
        variant="outlined"
        density="compact"
        clearable
        hide-details
        style="max-width: 200px"
        @update:model-value="reload"
      />
      <v-autocomplete
        v-model="tripStore.filterDriver"
        :items="driverOptions"
        item-value="id"
        :item-title="(d: any) => driverName(d)"
        label="Chofer"
        variant="outlined"
        density="compact"
        clearable
        hide-details
        style="min-width: 200px; max-width: 240px"
        @update:model-value="reload"
      />
      <v-text-field
        v-model="tripStore.filterFrom"
        label="Desde"
        type="date"
        variant="outlined"
        density="compact"
        hide-details
        style="max-width: 170px"
        @update:model-value="reload"
      />
      <v-text-field
        v-model="tripStore.filterTo"
        label="Hasta"
        type="date"
        variant="outlined"
        density="compact"
        hide-details
        style="max-width: 170px"
        @update:model-value="reload"
      />
    </div>

    <ResponsiveTable
      :headers="headers"
      :items="trips"
      :loading="loading"
      :error="tripStore.error"
      all-items
      sort-server
      @retry="tripStore.getTrips()"
      @sort="tripStore.setSort"
    >
      <template #item.driverName="{ item }">{{
        driverName(item.driver)
      }}</template>
      <template #item.status="{ item }">
        <v-chip :color="tripStatus(item.status).color" size="small" label>
          {{ tripStatus(item.status).label }}
        </v-chip>
      </template>
      <template #item.actions="{ item }">
        <IconBtn
          tooltip="Hoja de ruta (PDF)"
          icon="mdi-map-marker-path"
          size="small"
          variant="text"
          color="indigo"
          @click="tripStore.openRouteSheet(item.id)"
        />
        <IconBtn
          v-if="item.status === 'assigned'"
          tooltip="Editar viaje"
          icon="mdi-pencil"
          size="small"
          variant="text"
          @click="openEdit(item)"
        />
        <IconBtn
          v-if="item.status === 'assigned' || item.status === 'in_progress'"
          tooltip="Cancelar viaje"
          icon="mdi-cancel"
          size="small"
          variant="text"
          color="warning"
          @click="askCancel(item)"
        />
        <!--
          Sólo se borra lo que todavía no pasó. Un viaje en curso o terminado es
          el registro de lo que hizo la unidad —kilómetros, gastos, liquidación—
          así que se cancela, no se elimina. El backend lo rechaza igual.
        -->
        <IconBtn
          v-if="item.status === 'assigned' || item.status === 'canceled'"
          tooltip="Eliminar viaje"
          icon="mdi-delete"
          size="small"
          variant="text"
          color="error"
          @click="askDelete(item)"
        />
      </template>
    </ResponsiveTable>

    <TablePagination
      :page="pagination.currentPage"
      :length="pagination.totalPages"
      @change="changePage"
    />

    <TripFormDialog v-model="dialog" :trip="selected" />
    <ModalConfirm
      v-model="confirm"
      :title="confirmTitle"
      :description="confirmText"
      :confirm-text="confirmBtn"
      cancel-text="Volver"
      @save="onConfirm"
    />
  </div>
</template>
