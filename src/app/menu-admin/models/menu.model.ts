// Catálogo de menú/submenú del sidebar -- ver PLAN_PERMISOS_PANTALLAS.md (repo compartido,
// Fase 1). Reemplaza el array fijo GROUP_ROUTES de navbar.component.ts por datos editables.

export interface IMenu {
  id: number;
  nombre: string;
  icono?: string | null;
  orden?: number | null;
}

export interface IMenuRequest {
  nombre: string;
  icono?: string | null;
  orden?: number | null;
}

export interface ISubmenu {
  id: number;
  menu?: IMenu | null;   // null = item de nivel superior sin grupo (Home, Tienda, etc.)
  nombre: string;
  ruta: string;
  icono?: string | null;
  // Tooltip/popup: qué es esta pantalla y dónde vive en el menú (2026-08-28).
  descripcion?: string | null;
  // Tooltip/popup propio del checkbox "Editar" (2026-09-04) -- distinto de `descripcion`, que
  // es del "Ver". Null = el front usa el texto genérico de Ver/Editar.
  descripcionEscritura?: string | null;
  // ¿La pantalla tiene algo que editar? (2026-09-17) En false, Gestión de roles no pinta el
  // checkbox "✏️ Editar": antes salía en todas por igual y en pantallas que sólo crean (Agregar
  // Modelo) no correspondía a ningún botón real. Los submenús viejos llegan sin el campo, por eso
  // el front lo trata como true salvo que venga false explícito.
  tieneEscritura?: boolean;
  orden?: number | null;
  // Quién la ve en el menú (2026-12-22). CON_PERMISO = solo quien la tenga en Gestión de roles.
  quienLaVe?: QuienVeLaPantalla;
  // ¿Sale en el menú izquierdo? En false la pantalla sigue existiendo y dando permisos, pero no
  // se pinta (ej. Ayuda contextual, que no es una pantalla que se abra).
  enMenu?: boolean;
}

export type QuienVeLaPantalla = 'TODOS' | 'SIN_SESION' | 'CON_SESION' | 'SOLO_CLIENTES' | 'CON_PERMISO';

// Textos para la lista de "¿Quién la ve en el menú?" de Gestión de menús.
export const OPCIONES_QUIEN_LA_VE: { valor: QuienVeLaPantalla; texto: string }[] = [
  { valor: 'CON_PERMISO', texto: 'Solo quien la tenga en Gestión de roles' },
  { valor: 'CON_SESION', texto: 'Cualquiera que haya entrado con su cuenta' },
  { valor: 'SOLO_CLIENTES', texto: 'Solo clientes (con cuenta y sin ser administrador)' },
  { valor: 'TODOS', texto: 'Todos, aunque no hayan entrado' },
  { valor: 'SIN_SESION', texto: 'Solo quien no ha entrado (ej. Login)' },
];

export interface ISubmenuRequest {
  menu?: { id: number } | null;
  nombre: string;
  ruta: string;
  icono?: string | null;
  descripcion?: string | null;
  descripcionEscritura?: string | null;
  orden?: number | null;
  tieneEscritura?: boolean;
  quienLaVe?: QuienVeLaPantalla;
  enMenu?: boolean;
}

// Fase 3 de permisos (2026-08-27, piloto en Modelos): accion puntual dentro de una pantalla
// (ej. "eliminar", "habilitar" en Modelos). Ver entity AccionSubmenu en el back.
export interface IAccionSubmenu {
  id: number;
  submenu: ISubmenu;
  clave: string;
  etiqueta: string;
  // Tooltip opcional: dónde exactamente aparece esta acción en la pantalla real (2026-08-28).
  descripcion?: string | null;
  // Sub-encabezado para agrupar el checklist de Gestión de roles (2026-09-04, ej. "Filtros",
  // "Tarjeta de modelo", "Buscador"). Null = sin agrupar.
  categoria?: string | null;
  orden?: number | null;
}

// Rol -- submenus viene ya anidado (Roles.submenus es @ManyToMany EAGER en el back), asi que
// GET /v1/roles/getAll trae de una vez las pantallas asignadas a cada rol.
// submenusEscritura (Fase 2 de permisos de accion, 2026-08-27) es un SUBCONJUNTO de submenus:
// de las pantallas que el rol puede VER, cuales ademas puede ESCRIBIR (crear/editar/borrar).
// acciones (Fase 3, piloto en Modelos) es mas fino todavia: cuales acciones puntuales dentro de
// esas pantallas puede usar (independiente de submenusEscritura).
export interface IRol {
  id: number;
  nombreRol: string;
  submenus?: ISubmenu[];
  submenusEscritura?: ISubmenu[];
  acciones?: IAccionSubmenu[];
}

export interface IRolRequest {
  nombreRol: string;
}
