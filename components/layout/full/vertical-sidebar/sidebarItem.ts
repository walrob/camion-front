import {
  LayoutDashboardIcon,
  TruckIcon,
  UsersIcon,
  UserPlusIcon,
  IdIcon,
  RouteIcon,
  ReceiptIcon,
  AlertTriangleIcon,
  BellIcon,
  ToolIcon,
  FileTextIcon,
  ChartBarIcon,
  MessageIcon,
  GasStationIcon,
  ClipboardCheckIcon,
  CreditCardIcon,
  HelpIcon,
  SettingsIcon,
  DatabaseExportIcon,
  TrashIcon,
} from "vue-tabler-icons";
import { Role } from "~/types/enums";
import { Feature } from "~/types/plan";

export interface menu {
  header?: string;
  title?: string;
  icon?: any;
  to?: string;
  chip?: string;
  chipColor?: string;
  chipVariant?: string;
  chipIcon?: string;
  children?: menu[];
  disabled?: boolean;
  type?: string;
  subCaption?: string;
  external?: boolean;
  roles?: string[];
  /**
   * Marca el ítem activo sólo en su ruta exacta. Vuetify, por defecto, lo
   * considera activo por prefijo: sin esto, el ítem raíz de una sección queda
   * encendido también en todas sus pantallas hijas.
   */
  exact?: boolean;
  /**
   * Feature del plan que habilita el ítem. Si el plan no la incluye, el ítem
   * NO se oculta: se muestra en gris con candado y linkea a la pantalla de
   * upgrade. Es una decisión comercial explícita (MODELO-COMERCIAL §6.2): el
   * cliente tiene que ver todos los días lo que le falta.
   */
  feature?: Feature;
  /**
   * Otras palabras con las que la gente busca esta pantalla en el buscador
   * (Ctrl+K). Ayudan a encontrarla; no cambian el menú.
   */
  keywords?: string;
}

// Menú del backoffice de flota, agrupado por dominio de uso diario:
// Inicio (resumen), Operación (viajes en vivo), Flota (activos),
// Personal (choferes/RRHH) y Administración (finanzas y compliance).
const sidebarItem: menu[] = [
  { header: "Inicio" },
  {
    title: "Panel",
    icon: LayoutDashboardIcon,
    to: "/admin",
    keywords: "inicio resumen tablero dashboard",
    external: false,
    // Si no, queda activo en /admin/viajes, /admin/flota y todas las demás.
    exact: true,
  },
  {
    title: "Indicadores",
    icon: ChartBarIcon,
    to: "/admin/indicadores",
    keywords: "estadisticas reportes kpi costos",
    feature: Feature.INDICATORS,
    roles: [Role.ADMIN, Role.MANAGER, Role.AUDITOR],
  },

  { header: "Operación" },
  {
    title: "Viajes",
    icon: RouteIcon,
    to: "/admin/viajes",
    keywords: "pedidos fletes asignar",
    roles: [Role.ADMIN, Role.DISPATCHER, Role.MANAGER, Role.AUDITOR],
  },
  {
    // La bandeja de Tráfico: planillas firmadas cuya unidad sigue sin liberar.
    // Va en Operación y pegada a Viajes porque es lo que los destraba: mientras
    // una planilla esté ahí, ese camión no sale.
    title: "Validaciones",
    icon: ClipboardCheckIcon,
    to: "/admin/validaciones",
    keywords: "trafico liberar unidad checklist planilla",
    feature: Feature.CHECKLISTS,
    roles: [Role.ADMIN, Role.DISPATCHER, Role.MANAGER],
  },
  {
    title: "Incidentes",
    icon: AlertTriangleIcon,
    to: "/admin/incidentes",
    roles: [Role.ADMIN, Role.DISPATCHER, Role.MANAGER, Role.MAINTENANCE],
  },
  {
    title: "Alertas",
    icon: BellIcon,
    to: "/admin/alertas",
    keywords: "avisos notificaciones",
    roles: [Role.ADMIN, Role.MANAGER, Role.DISPATCHER, Role.HR],
  },
  {
    title: "Mensajes",
    icon: MessageIcon,
    to: "/admin/mensajes",
    keywords: "chat choferes",
    roles: [Role.ADMIN, Role.DISPATCHER, Role.MANAGER],
  },

  { header: "Flota" },
  {
    title: "Flota",
    icon: TruckIcon,
    to: "/admin/flota",
    keywords: "camiones acoplados unidades patentes",
    roles: [Role.ADMIN, Role.MANAGER, Role.DISPATCHER, Role.MAINTENANCE],
  },
  {
    title: "Mantenimiento",
    icon: ToolIcon,
    to: "/admin/mantenimiento",
    keywords: "service taller ordenes de trabajo ot preventivo",
    feature: Feature.MAINTENANCE,
    roles: [Role.ADMIN, Role.MAINTENANCE, Role.MANAGER],
  },
  {
    title: "Combustible",
    icon: GasStationIcon,
    to: "/admin/combustible",
    keywords: "gasoil cargas consumo",
    feature: Feature.FUEL,
    roles: [
      Role.ADMIN,
      Role.MANAGER,
      Role.DISPATCHER,
      Role.MAINTENANCE,
      Role.AUDITOR,
    ],
  },
  {
    title: "Documentos",
    icon: FileTextIcon,
    to: "/admin/documentos",
    keywords: "vencimientos seguros vtv papeles",
    roles: [Role.ADMIN, Role.MAINTENANCE, Role.DISPATCHER, Role.MANAGER],
  },

  { header: "Personal" },
  {
    title: "RRHH",
    icon: IdIcon,
    to: "/admin/rrhh",
    keywords: "empleados personal legajos licencias",
    feature: Feature.HR_BASIC,
    roles: [Role.ADMIN, Role.HR, Role.MANAGER, Role.DISPATCHER],
  },
  {
    title: "Choferes",
    icon: UsersIcon,
    to: "/admin/choferes",
    keywords: "conductores licencias",
    roles: [Role.ADMIN, Role.DISPATCHER, Role.MANAGER, Role.HR],
  },
  {
    // Accesos de gente sin legajo (contador, despachante tercerizado, auditor).
    // El personal en relación de dependencia entra por RRHH.
    title: "Equipo",
    icon: UserPlusIcon,
    to: "/admin/equipo",
    keywords: "usuarios accesos invitar invitaciones",
    roles: [Role.ADMIN, Role.MANAGER],
  },

  { header: "Administración" },
  {
    title: "Rendiciones",
    icon: ReceiptIcon,
    to: "/admin/liquidaciones",
    keywords: "liquidaciones gastos viaticos",
    feature: Feature.SETTLEMENTS,
    roles: [Role.ADMIN, Role.MANAGER, Role.AUDITOR],
  },
  {
    title: "Planillas OEA",
    icon: ClipboardCheckIcon,
    to: "/admin/oea",
    keywords: "operador economico autorizado planillas",
    feature: Feature.OEA,
    roles: [Role.ADMIN, Role.MANAGER, Role.DISPATCHER, Role.AUDITOR],
  },

  { header: "Cuenta" },
  {
    // La suscripción a CamioNex, no la plata de los viajes: por eso va en su
    // propia sección y no en Administración.
    //
    // Sin feature: nunca se bloquea por plan — es la pantalla donde se paga, y
    // sigue accesible incluso con la cuenta suspendida (lista blanca del
    // `AccountStatusGuard`). Los roles son los de `GET billing/quote`, que es lo
    // que la pantalla necesita para cargar.
    title: "Mi plan",
    icon: CreditCardIcon,
    to: "/estado-plan",
    keywords: "suscripcion pagos facturas cuenta",
    roles: [Role.ADMIN, Role.MANAGER],
  },
  {
    // Ajustes de operación: qué exige el sistema antes de que salga un camión,
    // si una rendición cerrada se puede reabrir, etc. Sólo `admin` porque
    // cambian el comportamiento para toda la empresa, choferes incluidos.
    //
    // Sin `feature` a propósito: con el candado, el ítem llevaba a la pantalla
    // de upgrade y el admin no podía ni ver cómo estaba configurada su propia
    // empresa. Leer no se gatea (docs/CONFIGURACION.md §10); el upsell de la
    // escritura lo hace la pestaña de Ajustes, ya adentro.
    title: "Configuración",
    icon: SettingsIcon,
    to: "/configuracion",
    keywords: "ajustes preferencias opciones empresa checklist",
    roles: [Role.ADMIN],
  },
  {
    // Descarga completa de los datos de la empresa (auditoría 3.4). Sin
    // `feature`: no depende del plan.
    title: "Mis datos",
    icon: DatabaseExportIcon,
    to: "/admin/mis-datos",
    keywords: "exportar descargar backup respaldo zip excel csv",
    roles: [Role.ADMIN],
  },
  {
    // Recuperar lo borrado (auditoría 3.3). Cada rol ve sólo lo que puede
    // borrar; el back lo vuelve a controlar.
    title: "Papelera",
    icon: TrashIcon,
    to: "/admin/papelera",
    keywords: "borrados eliminados recuperar restaurar deshacer",
    roles: [Role.ADMIN, Role.MANAGER, Role.DISPATCHER, Role.HR, Role.MAINTENANCE],
  },

  { header: "Ayuda" },
  {
    // Sin `roles` ni `feature`: el manual lo lee cualquiera, con cualquier plan.
    // Va último a propósito — es consulta, no operación —, pero visible todos
    // los días: un manual que hay que pedir por email no lo abre nadie.
    title: "Manual de Usuario",
    icon: HelpIcon,
    to: "/manual-usuario",
    keywords: "ayuda guia como se usa",
    external: false,
  },
];

export default sidebarItem;
