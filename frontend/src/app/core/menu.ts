export interface ItemMenu {
  ruta: string;
  texto: string;
}

export interface AccesoRapido {
  texto: string;
  descripcion: string;
  ruta: string;
}

const SUPERVISION: ItemMenu[] = [
  { ruta: '/inicio', texto: 'Inicio' },
  { ruta: '/supervisor/trabajadores', texto: 'Trabajadores' },
  { ruta: '/supervisor/inspecciones', texto: 'Inspecciones' },
  { ruta: '/supervisor/reclamos', texto: 'Reclamos' },
  { ruta: '/supervisor/devoluciones', texto: 'Devoluciones' },
  { ruta: '/supervisor/disputas-efectivo', texto: 'Disputas de efectivo' },
  { ruta: '/supervisor/clasificacion-trabajadores', texto: 'Clasificación de trabajadores' },
  { ruta: '/supervisor/sanciones', texto: 'Sanciones' },
  { ruta: '/supervisor/catalogos', texto: 'Catálogos' },
  { ruta: '/supervisor/reportes', texto: 'Reportes' },
  { ruta: '/rendimiento', texto: 'Rendimiento' },
];

export const MENU_POR_ROL: Record<string, ItemMenu[]> = {
  cliente: [
    { ruta: '/inicio', texto: 'Inicio' },
    { ruta: '/mi-cuenta', texto: 'Mi cuenta' },
    { ruta: '/solicitudes', texto: 'Mis solicitudes' },
    { ruta: '/trabajadores', texto: 'Trabajadores' },
    { ruta: '/trabajos', texto: 'Mis trabajos' },
    { ruta: '/reclamos', texto: 'Mis reclamos' },
    { ruta: '/catalogos', texto: 'Catálogos' },
  ],
  trabajador: [
    { ruta: '/inicio', texto: 'Inicio' },
    { ruta: '/mi-perfil', texto: 'Mi perfil' },
    { ruta: '/oportunidades', texto: 'Oportunidades' },
    { ruta: '/mis-ofertas', texto: 'Mis ofertas' },
    { ruta: '/trabajos', texto: 'Mis trabajos' },
    { ruta: '/calendario', texto: 'Calendario' },
    { ruta: '/rendimiento', texto: 'Rendimiento' },
    { ruta: '/reclamos-trabajador', texto: 'Reclamos' },
  ],
  supervisor: SUPERVISION,
  super_supervisor: [
    ...SUPERVISION,
    { ruta: '/mi-cuenta', texto: 'Mi cuenta' },
    { ruta: '/admin/parametros', texto: 'Parámetros' },
    { ruta: '/admin/usuarios', texto: 'Usuarios' },
    { ruta: '/admin/bitacora', texto: 'Bitácora' },
  ],
};

const ACCESOS_SUPERVISION: AccesoRapido[] = [
  { texto: 'Revisar trabajadores', descripcion: 'Perfiles pendientes de verificación', ruta: '/supervisor/trabajadores' },
  { texto: 'Inspecciones', descripcion: 'Visitas asignadas y resultados', ruta: '/supervisor/inspecciones' },
  { texto: 'Reclamos', descripcion: 'Casos abiertos y en revisión', ruta: '/supervisor/reclamos' },
  { texto: 'Devoluciones', descripcion: 'Solicitudes de reembolso y pagos en disputa', ruta: '/supervisor/devoluciones' },
  { texto: 'Disputas de efectivo', descripcion: 'Revisa y resuelve disputas de pagos en efectivo', ruta: '/supervisor/disputas-efectivo' },
  { texto: 'Clasificación de trabajadores', descripcion: 'Consulta la clasificación de los trabajadores', ruta: '/supervisor/clasificacion-trabajadores' },
  { texto: 'Sanciones e incidentes', descripcion: 'Historial de incidencias y suspensiones', ruta: '/supervisor/sanciones' },
  { texto: 'Catálogos', descripcion: 'Categorías de servicio y zonas de cobertura', ruta: '/supervisor/catalogos' },
  { texto: 'Reportes', descripcion: 'Estadísticas, ingresos y exportación CSV', ruta: '/supervisor/reportes' },
  { texto: 'Rendimiento', descripcion: 'Métricas generales del sistema', ruta: '/rendimiento' },
];

export const ACCESOS_POR_ROL: Record<string, AccesoRapido[]> = {
  cliente: [
    { texto: 'Nueva solicitud', descripcion: 'Publica un problema para recibir ofertas', ruta: '/solicitudes/nueva' },
    { texto: 'Mis solicitudes', descripcion: 'Revisa ofertas recibidas y estado', ruta: '/solicitudes' },
    { texto: 'Explorar trabajadores', descripcion: 'Busca técnicos aprobados por zona y categoría', ruta: '/trabajadores' },
    { texto: 'Mis trabajos', descripcion: 'Seguimiento, pagos y finalización', ruta: '/trabajos' },
    { texto: 'Mis reclamos', descripcion: 'Consulta o abre un reclamo sobre un trabajo', ruta: '/reclamos' },
  ],
  trabajador: [
    { texto: 'Mi perfil profesional', descripcion: 'Documentos, categorías, zonas y disponibilidad', ruta: '/mi-perfil' },
    { texto: 'Oportunidades', descripcion: 'Solicitudes abiertas en tus zonas y categorías', ruta: '/oportunidades' },
    { texto: 'Mis ofertas', descripcion: 'Ofertas enviadas y visitas previas', ruta: '/mis-ofertas' },
    { texto: 'Mis trabajos', descripcion: 'Trabajos asignados y avance', ruta: '/trabajos' },
    { texto: 'Calendario', descripcion: 'Agenda semanal de servicios programados', ruta: '/calendario' },
    { texto: 'Rendimiento', descripcion: 'Trabajos realizados, ingresos y calificaciones', ruta: '/rendimiento' },
  ],
  supervisor: ACCESOS_SUPERVISION,
  super_supervisor: [
    ...ACCESOS_SUPERVISION,
    { texto: 'Parámetros del sistema', descripcion: 'Comisiones, anticipos, plazos y umbrales', ruta: '/admin/parametros' },
    { texto: 'Usuarios y supervisores', descripcion: 'Alta de supervisores y gestión de cuentas', ruta: '/admin/usuarios' },
    { texto: 'Bitácora de auditoría', descripcion: 'Registro de acciones del sistema', ruta: '/admin/bitacora' },
  ],
};

export const NOMBRE_ROL: Record<string, string> = {
  cliente: 'Cliente',
  trabajador: 'Trabajador',
  supervisor: 'Supervisor',
  super_supervisor: 'Super supervisor',
};