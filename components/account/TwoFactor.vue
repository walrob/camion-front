<template>
  <div>
    <v-progress-linear v-if="step === 'loading'" indeterminate color="primary" />

    <template v-else-if="step === 'off'">
      <p class="text-body-2 text-medium-emphasis mb-4">
        Además de la contraseña, al entrar te vamos a pedir un código de 6 dígitos de una app de autenticación
        (Google Authenticator, Microsoft Authenticator, Authy…). Si alguien consigue tu contraseña, igual no puede
        entrar.
      </p>
      <v-alert v-if="!available" type="info" variant="tonal" density="compact" class="mb-4">
        La verificación en dos pasos no está disponible en este momento.
      </v-alert>
      <v-btn color="primary" variant="flat" :loading="busy" :disabled="!available" @click="startSetup">
        Activar verificación en dos pasos
      </v-btn>
    </template>

    <template v-else-if="step === 'scan'">
      <p class="text-body-2 mb-3">1. Escaneá este código con la app de autenticación de tu celular.</p>
      <div class="d-flex flex-wrap ga-4 align-center mb-4">
        <img :src="qr" alt="Código QR para la app de autenticación" width="200" height="200" >
        <div class="text-body-2 text-medium-emphasis">
          ¿No podés escanearlo? Cargá esta clave a mano:
          <div class="font-weight-bold text-high-emphasis mt-1 secret">{{ secretGrouped }}</div>
        </div>
      </div>
      <p class="text-body-2 mb-2">2. Escribí el código de 6 dígitos que muestra la app.</p>
      <v-text-field
        v-model="code"
        label="Código"
        variant="outlined"
        density="compact"
        inputmode="numeric"
        autocomplete="one-time-code"
        maxlength="7"
        style="max-width: 220px"
        :error-messages="error"
        @keyup.enter="confirmSetup"
      />
      <div class="d-flex ga-2">
        <v-btn variant="text" :disabled="busy" @click="step = 'off'">Cancelar</v-btn>
        <v-btn
          color="primary"
          variant="flat"
          :loading="busy"
          :disabled="code.trim().length < 6"
          @click="confirmSetup"
        >
          Confirmar
        </v-btn>
      </div>
    </template>

    <template v-else-if="step === 'codes'">
      <v-alert type="warning" variant="tonal" class="mb-4">
        Guardá estos códigos de recuperación en un lugar seguro. Si perdés el celular, cada uno te deja entrar una
        vez. <strong>No se van a volver a mostrar.</strong>
      </v-alert>
      <div class="codes mb-4">
        <code v-for="c in recoveryCodes" :key="c">{{ c }}</code>
      </div>
      <div class="d-flex flex-wrap ga-2">
        <v-btn variant="tonal" prepend-icon="mdi-content-copy" class="text-none" @click="copyCodes">
          {{ copied ? 'Copiados' : 'Copiar códigos' }}
        </v-btn>
        <v-btn color="primary" variant="flat" class="text-none" @click="finish">Ya los guardé</v-btn>
      </div>
    </template>

    <template v-else-if="step === 'on'">
      <div class="d-flex align-center ga-2 mb-2">
        <v-icon color="success">mdi-shield-check</v-icon>
        <span class="text-body-1 font-weight-medium">Verificación en dos pasos activa</span>
      </div>
      <p class="text-body-2 text-medium-emphasis mb-4">
        Te quedan {{ codesLeft }} códigos de recuperación sin usar.
        <span v-if="codesLeft <= 2">
          Si se te acaban, desactivala y volvé a activarla para tener códigos nuevos.
        </span>
      </p>
      <v-btn v-if="authStore.user?.role !== 'superadmin'" variant="text" color="error" @click="step = 'disable'">
        Desactivar
      </v-btn>
      <p v-else class="text-caption text-medium-emphasis">
        La cuenta de superadmin tiene que tenerla siempre activa.
      </p>
    </template>

    <template v-else-if="step === 'disable'">
      <p class="text-body-2 mb-3">
        Para desactivarla, confirmá tu contraseña y un código de la app (o uno de recuperación).
      </p>
      <div style="max-width: 320px">
        <v-text-field
          v-model="password"
          label="Contraseña"
          type="password"
          variant="outlined"
          density="compact"
          autocomplete="current-password"
        />
        <v-text-field
          v-model="code"
          label="Código"
          variant="outlined"
          density="compact"
          autocomplete="one-time-code"
          :error-messages="error"
        />
      </div>
      <div class="d-flex ga-2">
        <v-btn variant="text" :disabled="busy" @click="step = 'on'">Cancelar</v-btn>
        <v-btn
          color="error"
          variant="flat"
          :loading="busy"
          :disabled="!password || code.trim().length < 6"
          @click="confirmDisable"
        >
          Desactivar
        </v-btn>
      </div>
    </template>

    <p v-if="error && (step === 'off' || step === 'on')" class="text-error text-body-2 mt-2">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
import QRCode from 'qrcode'
import { apiErrorMessage, useTwoFactor } from '~/composables/useTwoFactor'
import { useAuthStore } from '~/stores/auth'

/**
 * Verificación en dos pasos de la propia cuenta: alta (QR + primer código),
 * códigos de recuperación y baja. La usan Mi perfil y el diálogo obligatorio
 * del superadmin (AccountMfaSetupDialog). Portada de DataHilo.
 *
 * Emite `done` cuando el usuario confirma que guardó los códigos: recién ahí
 * se refresca la sesión, porque en el diálogo del superadmin refrescar lo
 * cierra y los códigos no se verían más.
 */
const emit = defineEmits<{ done: [] }>()
const authStore = useAuthStore()
const twoFactor = useTwoFactor()

type Step = 'loading' | 'off' | 'scan' | 'codes' | 'on' | 'disable'
const step = ref<Step>('loading')
const available = ref(true)
const codesLeft = ref(0)
const secret = ref('')
const qr = ref('')
const code = ref('')
const password = ref('')
const recoveryCodes = ref<string[]>([])
const error = ref('')
const busy = ref(false)
const copied = ref(false)

const run = async (action: () => Promise<void>) => {
  error.value = ''
  busy.value = true
  try {
    await action()
  } catch (e: any) {
    error.value = apiErrorMessage(e)
  } finally {
    busy.value = false
  }
}

onMounted(() =>
  run(async () => {
    try {
      const status = await twoFactor.getStatus()
      available.value = status.available
      codesLeft.value = status.recoveryCodesLeft
      step.value = status.enabled ? 'on' : 'off'
    } catch (e) {
      step.value = 'off'
      throw e
    }
  }),
)

const startSetup = () =>
  run(async () => {
    const res = await twoFactor.setup()
    secret.value = res.secret
    qr.value = await QRCode.toDataURL(res.otpauthUri, { width: 200, margin: 1 })
    code.value = ''
    step.value = 'scan'
  })

const confirmSetup = () =>
  run(async () => {
    if (code.value.trim().length < 6) return
    const res = await twoFactor.enable(code.value)
    recoveryCodes.value = res.recoveryCodes
    secret.value = ''
    qr.value = ''
    code.value = ''
    step.value = 'codes'
  })

const copyCodes = async () => {
  await navigator.clipboard.writeText(recoveryCodes.value.join('\n'))
  copied.value = true
}

const finish = () => {
  codesLeft.value = recoveryCodes.value.length
  recoveryCodes.value = []
  copied.value = false
  step.value = 'on'
  emit('done')
}

const confirmDisable = () =>
  run(async () => {
    await twoFactor.disable(password.value, code.value)
    password.value = ''
    code.value = ''
    step.value = 'off'
    await authStore.fetchSession(true)
  })

// El secreto agrupado de a 4 se lee y se tipea mejor si no se puede escanear.
const secretGrouped = computed(() => secret.value.replace(/(.{4})/g, '$1 ').trim())
</script>

<style scoped>
.secret {
  font-family: monospace;
  letter-spacing: 1px;
  word-break: break-all;
}
.codes {
  display: grid;
  grid-template-columns: repeat(2, max-content);
  gap: 6px 24px;
  font-size: 15px;
}
</style>
