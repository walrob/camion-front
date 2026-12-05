<script setup lang="ts">
import PageHeader from "~/components/shared/PageHeader.vue";
import { useGeneralStore } from "~/stores/general";

/**
 * "Mis datos" (auditoría 3.4): la empresa se lleva toda su información.
 *
 * Sin `feature`: no depende del plan, y anda con la cuenta bloqueada o dada de
 * baja (el back la deja pasar). Sólo administradores; cada descarga queda en
 * la auditoría y se avisa por mail a todos los administradores.
 */
definePageMeta({ layout: "admin", roles: ["admin"] });
useHead({ title: "Mis datos" });

const { $api } = useNuxtApp();
const generalStore = useGeneralStore();
const descargando = ref<"datos" | "archivos" | null>(null);

/** Nombre que manda el back en Content-Disposition, o uno por defecto. */
const nombreDeArchivo = (header: string | undefined, porDefecto: string) =>
  /filename="([^"]+)"/.exec(header ?? "")?.[1] ?? porDefecto;

const descargar = async (tipo: "datos" | "archivos") => {
  descargando.value = tipo;
  try {
    const res = await $api.get(`data-export/${tipo}`, {
      responseType: "blob",
      // Un ZIP grande tarda: no cortar a los pocos segundos.
      timeout: 0,
    });
    const url = URL.createObjectURL(res.data as Blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nombreDeArchivo(
      res.headers["content-disposition"],
      `camionex-${tipo}.zip`,
    );
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  } catch (error: any) {
    // Con responseType blob el mensaje del back llega como Blob.
    const data = error?.response?.data;
    if (data instanceof Blob) {
      try {
        const json = JSON.parse(await data.text());
        generalStore.setSnackbar({ color: "error", message: json.message ?? "No se pudo descargar." });
        return;
      } catch {
        // No era JSON: mensaje genérico.
      }
    }
    generalStore.setErrorSnackbar(error);
  } finally {
    descargando.value = null;
  }
};
</script>

<template>
  <div>
    <PageHeader
      title="Mis datos"
      subtitle="Descargá toda la información de tu empresa"
    />

    <v-alert type="info" variant="tonal" rounded="lg" class="mb-4">
      Los datos son de tu empresa: podés llevártelos cuando quieras, con
      cualquier plan, aunque la cuenta esté suspendida. Cada descarga queda
      registrada y les avisamos por mail a todos los administradores.
    </v-alert>

    <v-row>
      <v-col cols="12" md="6">
        <v-card border flat rounded="lg" class="pa-5 h-100 d-flex flex-column">
          <div class="text-subtitle-1 font-weight-medium mb-2">
            <v-icon start>mdi-table</v-icon> Datos
          </div>
          <p class="text-body-2 text-medium-emphasis mb-4">
            Una planilla por cada tabla (Excel y CSV): flota, viajes, choferes,
            legajos, documentos, checklists, OEA, combustible, mantenimiento,
            rendiciones y más. Incluye el PDF de cada liquidación y orden de
            taller.
          </p>
          <v-spacer />
          <v-btn
            color="primary"
            variant="flat"
            prepend-icon="mdi-download"
            :loading="descargando === 'datos'"
            :disabled="!!descargando"
            @click="descargar('datos')"
          >
            Descargar datos (ZIP)
          </v-btn>
        </v-card>
      </v-col>
      <v-col cols="12" md="6">
        <v-card border flat rounded="lg" class="pa-5 h-100 d-flex flex-column">
          <div class="text-subtitle-1 font-weight-medium mb-2">
            <v-icon start>mdi-folder-zip-outline</v-icon> Archivos
          </div>
          <p class="text-body-2 text-medium-emphasis mb-4">
            Los archivos originales que se subieron: documentos,
            certificaciones, fotos de legajo, adjuntos de viajes e incidentes y
            las firmas de las planillas. Puede tardar si son muchos.
          </p>
          <v-spacer />
          <v-btn
            color="primary"
            variant="tonal"
            prepend-icon="mdi-download"
            :loading="descargando === 'archivos'"
            :disabled="!!descargando"
            @click="descargar('archivos')"
          >
            Descargar archivos (ZIP)
          </v-btn>
        </v-card>
      </v-col>
    </v-row>
  </div>
</template>
