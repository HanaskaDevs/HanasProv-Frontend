import { ROLES } from '../../modules/auth/types';
import type { NombreIconoModulo } from '../components/IconoModulo';

export interface SubMenuItem {
  to: string;
  label: string;
  /** Ícono del panel agrupado. Sin ícono, la fila se dibuja sin él. */
  icono?: NombreIconoModulo;
  /** Una línea de contexto, para no tener que adivinar qué hay detrás. */
  descripcion?: string;
}

export interface MenuItem {
  label: string;
  to?: string;
  children?: SubMenuItem[];
}

/**
 * ORGANIZACIÓN DEL MENÚ PRINCIPAL
 *
 * Los roles internos llegaron a tener demasiados módulos para una barra
 * horizontal: Sistemas mostraba 14 ítems de primer nivel y Admin 11, así que
 * la barra se saturaba y se partía en dos líneas.
 *
 * Ahora esos roles agrupan sus módulos en ÁREAS (Proveedores, Operación,
 * Calidad, Administración y Reportes), cada una con un panel que lista sus
 * módulos con ícono y una línea de descripción, en vez de una barra
 * horizontal saturada de ítems sueltos.
 *
 * Compras y Calidad (27-ago-2026, pedido explícito del usuario: "organicemos
 * similar como tiene organizado el de Sistemas") también quedaron
 * agrupados, aunque con menos áreas -> el criterio es el mismo, solo cambia
 * cuántas áreas les tocan según lo que pueden hacer. Guardia y Proveedor SÍ
 * siguen PLANOS a propósito: Guardia tiene un solo ítem (agruparlo no
 * ganaría nada) y Proveedor ve su propio flujo, no módulos administrativos.
 */

// ---------------------------------------------------------------------------
// Módulos individuales, definidos una sola vez y reusados en cada menú
// ---------------------------------------------------------------------------

const PEDIDOS_ITEM: SubMenuItem = {
  to: '/pedidos',
  label: 'Pedidos',
  icono: 'camion',
  descripcion: 'Pedidos de compra y % de entrega',
};

const RECLAMOS_ABIERTOS: SubMenuItem = {
  to: '/reclamos/abiertos',
  label: 'Reclamos abiertos',
  icono: 'reclamo',
  descripcion: 'En curso, esperando respuesta',
};

const RECLAMOS_CERRADOS: SubMenuItem = {
  to: '/reclamos/cerrados',
  label: 'Reclamos cerrados',
  icono: 'reclamo',
  descripcion: 'Historial de reclamos resueltos',
};

const CAMBIOS_PRECIO_ITEM: SubMenuItem = {
  to: '/cambios-precio',
  label: 'Cambios de precio',
  icono: 'etiqueta',
  descripcion: 'Solicitudes pendientes de aprobar',
};

// Nombre en paralelo con AUDITORIAS_RECEPCIONES: los dos son
// "Calificación de X", así que en el menú se leen como dos variantes de lo
// mismo (que es lo que son) y no como dos módulos distintos.
const AUDITORIAS_CALIFICACION: SubMenuItem = {
  to: '/auditorias',
  label: 'Calificación de auditorías',
  icono: 'portapapeles',
  descripcion: 'Formulario completo por clase de proveedor',
};

const AUDITORIAS_RECEPCIONES: SubMenuItem = {
  to: '/auditorias/recepciones',
  label: 'Calificación de recepciones',
  icono: 'recepcion',
  descripcion: 'Evaluación de calidad en la recepción',
};

const POLITICAS_ITEM: SubMenuItem = {
  to: '/politicas',
  label: 'Políticas',
  icono: 'documento',
  descripcion: 'Políticas vigentes del portal',
};

/**
 * Productos por proveedor: la ficha de productos de CUALQUIER proveedor,
 * manejada por personal interno. Aparece para Compras (el "comprador", que
 * es quien pidió la pantalla), Admin y Sistemas -> los mismos tres roles
 * que deja pasar ProductoService::verificarAccesoInterno en el backend.
 *
 * No reemplaza a "Catálogo de productos": ese muestra TODOS los productos
 * de la empresa juntos y de solo lectura, para asignar el código de BC.
 * Este entra a UN proveedor a cargarle y corregirle la ficha.
 */
/**
 * Bandeja del primer paso del circuito de aprobación de productos
 * (23-sep-2026): lo que el proveedor envió y espera a Compras. Va ANTES
 * que "Productos por proveedor" en el menú porque es trabajo entrante -lo
 * que hay que atender hoy-, mientras que el otro es una herramienta de
 * carga que se usa cuando hace falta.
 */
const PRODUCTOS_POR_REVISAR: SubMenuItem = {
  to: '/productos-revision',
  label: 'Productos por revisar',
  icono: 'checklist',
  descripcion: 'Lo que los proveedores enviaron a aprobación',
};

const PRODUCTOS_POR_PROVEEDOR: SubMenuItem = {
  to: '/productos-proveedor',
  label: 'Productos por proveedor',
  icono: 'caja',
  descripcion: 'Cargar y editar la ficha de productos de un proveedor',
};

const CALENDARIO_HORARIOS: SubMenuItem = {
  to: '/calendario',
  label: 'Calendario de horarios',
  icono: 'calendario',
  descripcion: 'Día, andén y hora de entrega por proveedor',
};

// Pedidos fuera de planificación (19-nov-2026): turnos sueltos de la semana
// que Compras agenda en Business Central. Mismos roles que el calendario
// (HorarioEntregaService::verificarAccesoLectura): va siempre al lado.
const FUERA_PLANIFICACION: SubMenuItem = {
  to: '/calendario/fuera-planificacion',
  label: 'Pedidos fuera de planificación',
  icono: 'calendario',
  descripcion: 'Turnos extra de esta semana por clasificación',
};

// ---------------------------------------------------------------------------
// Menús planos (roles con pocos módulos)
// ---------------------------------------------------------------------------

const PEDIDOS: MenuItem = { label: 'Pedidos', to: '/pedidos' };

// Facturas del proveedor (15-dic-2026, pedido del usuario): sus facturas y
// notas de crédito, pendientes de pago y pagadas. Solo en los menús del
// proveedor: los roles internos no tienen facturas propias que consultar.
const FACTURAS: MenuItem = { label: 'Facturas', to: '/facturas' };

// Noticias (28-dic-2026, pedido del usuario): la revista del portal con las
// piezas del banner informativo. Todos los roles menos el Guardia (el
// backend lo bloquea en NoticiaService). Va al lado de Inicio en todos los
// menús para que se encuentre igual sin importar el rol.
const NOTICIAS: MenuItem = { label: 'Noticias', to: '/noticias' };
const INICIO: MenuItem = { label: 'Inicio', to: '/panel' };

const RECLAMOS: MenuItem = {
  label: 'Reclamos',
  children: [RECLAMOS_ABIERTOS, RECLAMOS_CERRADOS],
};

// ---------------------------------------------------------------------------
// Áreas agrupadas (Sistemas y Admin)
// ---------------------------------------------------------------------------

/**
 * Centro de aprobación (15-dic-2026): la bandeja única de quien califica.
 * Junta todo lo que espera revisión (fichas, documentos y productos) y lo
 * ordena por lo cerca que deja a cada proveedor de quedar aprobado. Va
 * primero en el área porque es por donde conviene empezar el día.
 *
 * Calidad, Admin y Sistemas ven todo; Compras, las fichas (lo mismo que el
 * backend: CentroAprobacionService::permisos).
 */
const CENTRO_APROBACION: SubMenuItem = {
  to: '/centro-aprobacion',
  label: 'Centro de aprobación',
  icono: 'portapapeles',
  descripcion: 'Todo lo que espera revisión, en orden',
};

const AREA_PROVEEDORES: MenuItem = {
  label: 'Proveedores',
  children: [
    CENTRO_APROBACION,
    {
      to: '/proveedores/detalle',
      label: 'Detalle de proveedores',
      icono: 'usuarios',
      descripcion: 'Ficha completa de cada proveedor',
    },
    {
      to: '/proveedores',
      label: 'Calificación de proveedores',
      icono: 'checklist',
      descripcion: 'Revisar ficha, documentos y productos',
    },
    {
      to: '/usuarios/proveedores',
      label: 'Cuentas de proveedores',
      icono: 'llave',
      descripcion: 'Accesos al portal y activaciones',
    },
    {
      to: '/catalogo-productos',
      label: 'Catálogo de productos',
      icono: 'caja',
      descripcion: 'Todos los productos con su código BC',
    },
    PRODUCTOS_POR_REVISAR,
    PRODUCTOS_POR_PROVEEDOR,
  ],
};

// Seguimiento de hoy: Sistemas, Guardia y Calidad (Calidad desde el
// 23-oct-2026; antes solo Sistemas y Guardia, pedido del 27-ago-2026).
// Admin y Compras no lo ven: por eso NO va en AREA_OPERACION (compartida
// con Admin), sino en la de Sistemas y en la de Calidad.
const SEGUIMIENTO_HOY_ITEM: SubMenuItem = {
  to: '/calendario/seguimiento',
  label: 'Seguimiento de hoy',
  icono: 'recepcion',
  descripcion: 'Arribo, recepción y entrega en vivo de hoy',
};

// Aprobaciones de arribo: desde el 18-dic-2026 las resuelve Bodega según la
// clasificación (y quien tenga hoy una delegación), con Sistemas de respaldo
// (ver AprobadoresArriboService en el backend). Sistemas lo lleva fijo en
// su menú; a los demás se les agrega con conAprobacionesArribo() solo si el
// backend dice que hoy resuelven (usuario.resuelve_aprobaciones_arribo).
const APROBACIONES_ARRIBO_ITEM: SubMenuItem = {
  to: '/calendario/aprobaciones',
  label: 'Aprobaciones de arribo',
  icono: 'recepcion',
  descripcion: 'Solicitudes de arribo tardío pendientes',
};

// Reclamos ya no va en Operación: pasó al área Calidad (22-oct-2026).
const AREA_OPERACION: MenuItem = {
  label: 'Operación',
  children: [PEDIDOS_ITEM, CAMBIOS_PRECIO_ITEM],
};

// Sistemas SÍ ve Seguimiento de hoy y resuelve aprobaciones de arribo (ver
// verificarAccesoOperativo/verificarAccesoResolverAprobacion) -> su
// Operación lleva 2 ítems más que la de Admin.
const AREA_OPERACION_SISTEMAS: MenuItem = {
  label: 'Operación',
  children: [PEDIDOS_ITEM, SEGUIMIENTO_HOY_ITEM, APROBACIONES_ARRIBO_ITEM, CAMBIOS_PRECIO_ITEM],
};

// Auditorías y Calificación de Recepciones: Sistemas, Admin y Calidad
// (AuditoriaService::verificarAcceso y CalificacionRecepcionService::
// verificarAcceso). Admin había quedado fuera de las dos (26-ago y
// 1-sep-2026) y vuelve con acceso completo el 16-oct-2026.
//
// Reclamos abiertos y cerrados viven acá y no en Operación (pedido del
// usuario, 22-oct-2026).
const AREA_CALIDAD_SISTEMAS: MenuItem = {
  label: 'Calidad',
  children: [AUDITORIAS_CALIFICACION, AUDITORIAS_RECEPCIONES, RECLAMOS_ABIERTOS, RECLAMOS_CERRADOS, POLITICAS_ITEM],
};

const AREA_CALIDAD_ADMIN: MenuItem = {
  label: 'Calidad',
  children: [AUDITORIAS_CALIFICACION, AUDITORIAS_RECEPCIONES, RECLAMOS_ABIERTOS, RECLAMOS_CERRADOS, POLITICAS_ITEM],
};

// Compras: Pedidos + Calendario de horarios (lo ve pero no lo gestiona,
// eso es Sistemas/Admin/Compras vía CRUD -> el ítem de menú es el mismo,
// el backend decide qué botones mostrar) + Reclamos.
const AREA_OPERACION_COMPRAS: MenuItem = {
  label: 'Operación',
  children: [PEDIDOS_ITEM, CALENDARIO_HORARIOS, FUERA_PLANIFICACION, RECLAMOS_ABIERTOS, RECLAMOS_CERRADOS],
};

// Calidad (27-ago-2026, pedido explícito del usuario): SIN Pedidos, SIN
// Aprobaciones de arribo (desde el 18-dic-2026 las resuelve Bodega, no
// Calidad) y SIN Cambios de Precio.
// Reclamos pasó al área Calidad (22-oct-2026).
const AREA_OPERACION_CALIDAD: MenuItem = {
  label: 'Operación',
  // Seguimiento de hoy para Calidad desde el 23-oct-2026.
  children: [CALENDARIO_HORARIOS, FUERA_PLANIFICACION, SEGUIMIENTO_HOY_ITEM],
};

// El rol Calidad tiene su área "Calidad", igual que Sistemas y Admin: las
// dos auditorías y los reclamos (22-oct-2026). Compras y Guardia no tienen
// área Calidad: en Compras los reclamos siguen en Operación.
const AREA_CALIDAD_ROL_CALIDAD: MenuItem = {
  label: 'Calidad',
  children: [AUDITORIAS_CALIFICACION, AUDITORIAS_RECEPCIONES, RECLAMOS_ABIERTOS, RECLAMOS_CERRADOS],
};

const AREA_ADMINISTRACION: MenuItem = {
  label: 'Administración',
  children: [
    {
      to: '/empresas',
      label: 'Empresas',
      icono: 'empresa',
      descripcion: 'Empresas del grupo y su código BC',
    },
    {
      to: '/usuarios/internos',
      label: 'Usuarios internos',
      icono: 'usuarioInterno',
      descripcion: 'Staff, roles y bodegas asignadas',
    },
    {
      to: '/catalogos',
      label: 'Catálogos',
      icono: 'catalogos',
      descripcion: 'Clases, categorías y tipos de documento',
    },
    {
      to: '/configuraciones',
      label: 'Configuraciones',
      icono: 'configuracion',
      descripcion: 'Contenido del sitio y reglas de documentos',
    },
  ],
};

const REPORTE_CADUCIDAD: SubMenuItem = {
  to: '/reportes/caducidad-documentos',
  label: 'Caducidad de documentos',
  icono: 'reporte',
  descripcion: 'Qué vence y cuándo, por urgencia',
};

const REPORTE_CALIFICACION_PROVEEDORES: SubMenuItem = {
  to: '/reportes/calificacion-proveedores',
  label: 'Calificación de proveedores',
  icono: 'reporte',
  descripcion: 'Comparativa por componente de la nota',
};

/**
 * Historial de reclamos (12-nov-2026, pedido del usuario): todo lo
 * reclamado a un proveedor, con la conversación y la descarga en PDF.
 * Calidad, Admin y Sistemas -los mismos que deja pasar
 * HistorialReclamosService::verificarAcceso-.
 */
const REPORTE_HISTORIAL_RECLAMOS: SubMenuItem = {
  to: '/reportes/historial-reclamos',
  label: 'Historial de reclamos',
  icono: 'reclamo',
  descripcion: 'Todo lo reclamado por proveedor, descargable en PDF',
};

/**
 * Historial de proveedores (12-nov-2026, pedido del usuario): a qué hora
 * estaba citado cada proveedor, a qué hora llegó, cuánto esperó hasta la
 * recepción, con hasta 3 meses de historia. Sistemas, Admin y Compras
 * (ver HistorialEntregasService::verificarAcceso); Calidad no.
 */
const REPORTE_HISTORIAL_PROVEEDORES: SubMenuItem = {
  to: '/reportes/historial-proveedores',
  label: 'Historial de proveedores',
  icono: 'recepcion',
  descripcion: 'Arribos, atrasos y estados de cada entrega',
};

const AREA_REPORTES: MenuItem = {
  label: 'Reportes',
  children: [
    REPORTE_CALIFICACION_PROVEEDORES,
    {
      to: '/reportes/cumplimiento-entregas',
      label: 'Cumplimiento de entregas',
      icono: 'reporte',
      descripcion: 'Fill rate por proveedor',
    },
    REPORTE_CADUCIDAD,
    REPORTE_HISTORIAL_RECLAMOS,
    REPORTE_HISTORIAL_PROVEEDORES,
    CALENDARIO_HORARIOS,
    FUERA_PLANIFICACION,
  ],
};

// ---------------------------------------------------------------------------
// Menús por rol
// ---------------------------------------------------------------------------

const MENU_PROVEEDOR: MenuItem[] = [
  INICIO,
  NOTICIAS,
  { label: 'Mi Ficha', to: '/mi-ficha' },
  { label: 'Documentación', to: '/documentos' },
  { label: 'Ficha Productos', to: '/productos' },
  { label: 'Calificación', to: '/calificacion' },
  PEDIDOS,
  FACTURAS,
  RECLAMOS,
  { label: 'Políticas', to: '/politicas' },
];

// El proveedor Aprobado ya completó y aprobó su Ficha y su
// Documentación -> dejan de ser lo primero que necesita todos los días,
// así que se sacan del menú de arriba (quedan como "Mi Ficha"/"Mi
// Documentación" en el dropdown del usuario, ver DashboardLayout) y
// "Ficha Productos" pasa a llamarse "Mis Productos" -> ya no está
// "llenando una ficha", es su catálogo activo de productos.
const MENU_PROVEEDOR_APROBADO: MenuItem[] = [
  INICIO,
  NOTICIAS,
  { label: 'Mis Productos', to: '/productos' },
  { label: 'Calificación', to: '/calificacion' },
  PEDIDOS,
  FACTURAS,
  RECLAMOS,
  { label: 'Políticas', to: '/politicas' },
];

// Mientras el proveedor está "Aspirante" (todavía no aprobado), estas
// secciones no le aplican: los reclamos y las políticas son para
// proveedores ya activos.
// "Calificación" SÍ la puede ver -> es donde sigue el estado de su
// propia postulación (Ficha/Documentación/Productos).
//
// "Facturas" NO se oculta (15-dic-2026): casi todos los proveedores que hoy
// figuran como aspirantes ya le venden a Hanaska desde antes del portal y
// tienen facturas por cobrar. Quién puede verlas lo decide el backend
// (FacturasProveedorService), no el estado de la postulación.
//
// "Pedidos" tampoco se oculta (28-dic-2026, pedido del usuario): 180 de los
// 204 aspirantes ya reciben pedidos de Hanaska (6125 en el portal) y no los
// veían. El backend nunca filtró por estado: solo los escondía el menú.
const ETIQUETAS_OCULTAS_PARA_ASPIRANTE = ['Reclamos', 'Políticas'];

const MENU_SISTEMAS: MenuItem[] = [
  INICIO,
  NOTICIAS,
  AREA_PROVEEDORES,
  AREA_OPERACION_SISTEMAS,
  AREA_CALIDAD_SISTEMAS,
  AREA_ADMINISTRACION,
  AREA_REPORTES,
];

const MENU_ADMIN: MenuItem[] = [
  INICIO,
  NOTICIAS,
  AREA_PROVEEDORES,
  AREA_OPERACION,
  AREA_CALIDAD_ADMIN,
  AREA_REPORTES,
];

// Compras NO lleva Auditorías: el backend solo deja auditar a Sistemas,
// Admin y Calidad (ver AuditoriaService::verificarAcceso y
// CalificacionRecepcionService::verificarAcceso), así que tenerlo en el menú
// solo lo llevaba a una pantalla que responde 403. Si algún día se decide
// que Compras también audite, hay que habilitarlo en esos dos services
// además de agregar AUDITORIAS_CALIFICACION y AUDITORIAS_RECEPCIONES a su menú.
//
// Seguimiento de hoy: Sistemas, Guardia y Calidad (ver SEGUIMIENTO_HOY_ITEM)
// -> coincide con
// HorarioEntregaService::verificarAccesoOperativo del lado del backend
// para estas 2 pantallas puntuales (el endpoint técnicamente deja pasar a
// más roles porque también lo usa Modo TV, pero la pantalla de
// Seguimiento en sí ya no admite otros roles, ver SeguimientoHoyPage).
const SEGUIMIENTO_HOY_PLANO: MenuItem = { label: 'Seguimiento de hoy', to: '/calendario/seguimiento' };

/**
 * Compras y Calidad (27-ago-2026, pedido explícito del usuario): mismo
 * estilo agrupado que Sistemas/Admin, con "Inicio" + sus áreas -> antes
 * eran menús planos, con pocos ítems sueltos.
 *
 * Calidad se queda SIN Pedidos, SIN Aprobaciones de arribo (desde el
 * 18-dic-2026 las resuelve Bodega) y SIN Cambios de Precio -> pedido
 * explícito, esos 3 ítems salen del rol.
 */
/**
 * Compras estrena un área propia de Proveedores (10-sep-2026): hasta ahora
 * solo veía Operación. Va aparte y no dentro de Operación porque no es
 * seguimiento del día a día -es trabajo sobre la ficha del proveedor-, y
 * porque es el área donde van a caer las pantallas que se le sigan
 * habilitando al rol.
 */
// Fichas de proveedores (16-oct-2026): Compras revisa, edita y califica la
// ficha de todos los proveedores. Es la misma pantalla de Calificación de
// proveedores, que a Compras le muestra solo la pestaña Ficha.
const FICHAS_DE_PROVEEDORES_COMPRAS: SubMenuItem = {
  to: '/proveedores',
  label: 'Fichas de proveedores',
  icono: 'checklist',
  descripcion: 'Revisar, editar y calificar la ficha',
};

const AREA_PROVEEDORES_COMPRAS: MenuItem = {
  label: 'Proveedores',
  children: [CENTRO_APROBACION, FICHAS_DE_PROVEEDORES_COMPRAS, PRODUCTOS_POR_REVISAR, PRODUCTOS_POR_PROVEEDOR],
};

// Compras no tenía Reportes. Gana un área propia con el Historial de
// proveedores (12-nov-2026): la puntualidad de las entregas es seguimiento
// suyo.
const AREA_REPORTES_COMPRAS: MenuItem = {
  label: 'Reportes',
  children: [REPORTE_HISTORIAL_PROVEEDORES],
};

const MENU_COMPRAS: MenuItem[] = [
  INICIO,
  NOTICIAS,
  AREA_PROVEEDORES_COMPRAS,
  AREA_OPERACION_COMPRAS,
  AREA_REPORTES_COMPRAS,
];

// Calidad no tenía Reportes. Se le agrega un área propia con SOLO el de
// caducidad de documentos: es el único al que el backend le da acceso (ver
// ReporteCaducidadService::verificarAcceso), y es justamente su trabajo
// perseguir la documentación vencida.
const AREA_REPORTES_CALIDAD: MenuItem = {
  label: 'Reportes',
  // Calificación de proveedores para Calidad desde el 23-oct-2026 (el
  // backend ya se la mostraba: CalificacionGlobalController incluye Calidad).
  children: [
    REPORTE_CALIFICACION_PROVEEDORES,
    REPORTE_CADUCIDAD,
    REPORTE_HISTORIAL_RECLAMOS,
  ],
};

/**
 * El proceso de calificación de proveedores es de Calidad (14-oct-2026):
 * ficha, documentos y los productos que le pasa Compras. Admin y Sistemas
 * quedan de apoyo (ver CalificacionProveedorService::verificarPuedeCalificar).
 *
 * Detalle de proveedores entra para que vea cuántas fichas y cuánta
 * documentación esperan su revisión. Productos por revisar (la etapa de
 * Compras) entra con acceso total desde el 16-oct-2026.
 */
const AREA_PROVEEDORES_CALIDAD: MenuItem = {
  label: 'Proveedores',
  children: [
    CENTRO_APROBACION,
    {
      to: '/proveedores/detalle',
      label: 'Detalle de proveedores',
      icono: 'usuarios',
      descripcion: 'Ficha y documentación por calificar',
    },
    {
      to: '/proveedores',
      label: 'Calificación de proveedores',
      icono: 'checklist',
      descripcion: 'Revisar ficha, documentos y productos',
    },
    // Acceso total a la etapa de Compras (16-oct-2026).
    PRODUCTOS_POR_REVISAR,
    // Mismos permisos que Compras (23-oct-2026).
    PRODUCTOS_POR_PROVEEDOR,
  ],
};

const MENU_CALIDAD: MenuItem[] = [
  INICIO,
  NOTICIAS,
  AREA_PROVEEDORES_CALIDAD,
  AREA_OPERACION_CALIDAD,
  AREA_CALIDAD_ROL_CALIDAD,
  AREA_REPORTES_CALIDAD,
];

// Catálogo (29-oct-2026, pedido del usuario): mantiene los datos de los
// productos. Catálogo de productos (códigos BC), Productos por revisar (solo
// consulta) y Productos por proveedor (editar datos).
const AREA_PRODUCTOS_CATALOGO: MenuItem = {
  label: 'Productos',
  children: [
    {
      to: '/catalogo-productos',
      label: 'Catálogo de productos',
      icono: 'caja',
      descripcion: 'Todos los productos con su código BC',
    },
    PRODUCTOS_POR_REVISAR,
    PRODUCTOS_POR_PROVEEDOR,
  ],
};

const MENU_CATALOGO: MenuItem[] = [INICIO, NOTICIAS, AREA_PRODUCTOS_CATALOGO];

// Bodega (25-nov-2026, pedido del usuario): solo consulta. Pedidos (todas
// las bodegas), Calendario de horarios (con Modo TV), Pedidos fuera de
// planificación e Historial de proveedores. Mismo estilo agrupado que
// Compras, con las mismas áreas Operación y Reportes.
const AREA_OPERACION_BODEGA: MenuItem = {
  label: 'Operación',
  children: [PEDIDOS_ITEM, CALENDARIO_HORARIOS, FUERA_PLANIFICACION],
};

const AREA_REPORTES_BODEGA: MenuItem = {
  label: 'Reportes',
  children: [REPORTE_HISTORIAL_PROVEEDORES],
};

const MENU_BODEGA: MenuItem[] = [INICIO, NOTICIAS, AREA_OPERACION_BODEGA, AREA_REPORTES_BODEGA];

// El Guardia es un rol de un solo propósito: marcar que un proveedor
// arribó en el seguimiento de hoy -> no necesita nada más del portal.
// Tampoco Noticias (pedido del usuario, 28-dic-2026: "menos al guardia").
const MENU_GUARDIA: MenuItem[] = [SEGUIMIENTO_HOY_PLANO];

/**
 * Agrega "Aprobaciones de arribo" al área Operación del menú (o crea el área
 * si el rol no la tiene). Es para quien hoy resuelve arribos sin ser
 * Sistemas: los aprobadores de Bodega y sus delegados (18-dic-2026). No
 * depende del rol: el aprobador o el supervisor puede tener cualquiera.
 */
function conAprobacionesArribo(menu: MenuItem[]): MenuItem[] {
  const tieneElItem = menu.some((area) => area.children?.some((hijo) => hijo.to === APROBACIONES_ARRIBO_ITEM.to));
  if (tieneElItem) return menu;

  const indice = menu.findIndex((area) => area.label === 'Operación' && area.children);
  if (indice === -1) {
    return [...menu, { label: 'Operación', children: [APROBACIONES_ARRIBO_ITEM] }];
  }
  return menu.map((area, i) =>
    i === indice ? { ...area, children: [...(area.children ?? []), APROBACIONES_ARRIBO_ITEM] } : area
  );
}

export function obtenerMenu(
  rolActivo: string | null,
  tipoUsuario: 'Interno' | 'Proveedor',
  esAspirante = false,
  resuelveAprobacionesArribo = false
): MenuItem[] {
  if (tipoUsuario === 'Proveedor') {
    if (esAspirante) {
      // El aspirante todavía no tiene Reclamos ni Políticas
      // (ver comentario arriba). "Inicio" ya viene incluido en
      // MENU_PROVEEDOR (no hace falta agregarlo a mano acá).
      return MENU_PROVEEDOR.filter((item) => !ETIQUETAS_OCULTAS_PARA_ASPIRANTE.includes(item.label));
    }
    return MENU_PROVEEDOR_APROBADO;
  }

  const menu = menuDelRol(rolActivo);
  return resuelveAprobacionesArribo && rolActivo !== ROLES.SISTEMAS && rolActivo !== ROLES.GUARDIA
    ? conAprobacionesArribo(menu)
    : menu;
}

function menuDelRol(rolActivo: string | null): MenuItem[] {
  switch (rolActivo) {
    case ROLES.SISTEMAS:
      return MENU_SISTEMAS;
    case ROLES.ADMIN:
      return MENU_ADMIN;
    case ROLES.CALIDAD:
      // Mismo menú en la web y en la app (pedido explícito, 23-oct-2026).
      // Antes la app solo mostraba Auditorías y ocultaba el resto.
      return MENU_CALIDAD;
    case ROLES.COMPRAS:
      return MENU_COMPRAS;
    case ROLES.GUARDIA:
      return MENU_GUARDIA;
    case ROLES.CATALOGO:
      return MENU_CATALOGO;
    case ROLES.BODEGA:
      return MENU_BODEGA;
    default:
      return [];
  }
}
