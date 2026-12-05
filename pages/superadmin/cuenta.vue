<script setup lang="ts">
import PageHeader from "~/components/shared/PageHeader.vue";

definePageMeta({ layout: "superadmin", roles: ["superadmin"] });
useHead({ title: "Mi cuenta" });
</script>

<template>
  <div>
    <PageHeader title="Mi cuenta" subtitle="Contraseña y verificación en dos pasos" />
    <AccountSecurity />
  </div>
</template>
