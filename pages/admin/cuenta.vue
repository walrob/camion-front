<script setup lang="ts">
import PageHeader from "~/components/shared/PageHeader.vue";

// Sin roles: cada usuario del backoffice administra su propia cuenta.
definePageMeta({ layout: "admin" });
useHead({ title: "Mi cuenta" });
</script>

<template>
  <div>
    <PageHeader title="Mi cuenta" subtitle="Contraseña y verificación en dos pasos" />
    <AccountSecurity />
  </div>
</template>
