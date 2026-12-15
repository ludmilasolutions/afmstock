export interface HelpStep {
  title: string;
  detail: string;
}

export interface HelpArticle {
  id: string;
  category: string;
  title: string;
  summary: string;
  steps?: HelpStep[];
  example?: string;
  tip?: string;
  keywords: string[];
}

export const HELP_CATEGORIES = [
  'Primeros pasos',
  'Productos e inventario',
  'Logística y cajas',
  'Control y organización',
  'Movimientos y ajustes',
  'Historial y notas',
  'Problemas frecuentes',
] as const;

export type HelpCategory = (typeof HELP_CATEGORIES)[number];

/**
 * Guía de uso local (sin lecturas a base de datos, disponible offline vía PWA).
 * Diseñada para ampliarse en futuras misiones (duplicados, cajas, traslados, QR, Xprinter, sectores, conteo).
 */
export const HELP_ARTICLES: HelpArticle[] = [
  {
    id: 'guia-rapida-empezar',
    category: 'Primeros pasos',
    title: 'Guía rápida para empezar (AFM STOCK v4.3.1)',
    summary:
      'Regla fundamental: La mercadería preparada en la ferretería no forma parte del stock del depósito hasta confirmar su recepción física.',
    steps: [
      { title: '1. Buscar por nombre y marca', detail: 'Combiná palabras en cualquier orden (ej. "lampara 7w fria candela" o "mecha 8mm bosch") y filtrá por marca o categoría.' },
      { title: '2. Preparar e identificar una caja', detail: 'En Logística, armá la caja (código C-XXXXXX) e imprimí o anotá el código. Esto NO suma stock.' },
      { title: '3. Recibir mercadería en el depósito', detail: 'Escaneá el QR o buscá el código C-XXXXXX y confirmá la recepción total o parcial para sumar stock.' },
      { title: '4. Retirar mercadería', detail: 'Usá "Retiro múltiple" en Logística o "Salida" en Movimientos para descontar stock.' },
      { title: '5. Corregir errores y contar', detail: 'Revertí movimientos equivocados sin borrar historial y usá "Conteo y Conciliación" para controles físicos.' },
    ],
    tip: 'La mercadería preparada en la ferretería no forma parte del stock del depósito hasta confirmar su recepción física.',
    keywords: ['guia rapida', 'empezar', 'regla', 'fundamental', 'caja', 'recibir', 'retirar', 'conteo', 'v3'],
  },
  {
    id: 'primeros-pasos',
    category: 'Primeros pasos',
    title: 'Cómo empezar a usar AFM STOCK',
    summary: 'AFM STOCK controla exclusivamente las existencias físicas del depósito de Ferretería Carnevale.',
    steps: [
      { title: 'Ingresá con la cuenta del depósito', detail: 'Usá el correo y contraseña compartidos. Podés tener la sesión abierta en varias computadoras y celulares a la vez.' },
      { title: 'Usá el menú lateral (PC) o inferior (celular)', detail: 'Tenés acceso directo a Inicio, Inventario, Movimientos, Notas Rápidas y esta Ayuda.' },
      { title: 'Regla de oro del depósito', detail: 'El stock solo se cambia cuando entra o sale mercadería físicamente.' },
    ],
    tip: 'Si olvidaste la contraseña, tocá "¿Olvidaste tu contraseña?" en la pantalla de ingreso.',
    keywords: ['inicio', 'login', 'sesion', 'cuenta', 'empezar', 'celular', 'pc'],
  },
  {
    id: 'busqueda-productos',
    category: 'Productos e inventario',
    title: 'Buscar un producto rápidamente',
    summary: 'Encontrá cualquier artículo del depósito por nombre, código, marca o categoría.',
    steps: [
      { title: 'Escribí en el buscador superior', detail: 'No hace falta poner tildes ni mayúsculas: buscar "cano" encuentra "Caño Termofusión".' },
      { title: 'Usá varias palabras en cualquier orden', detail: 'Por ejemplo, "cinta 20m negra" encuentra "Cinta Aisladora 20m Negra".' },
      { title: 'Combiná con filtros', detail: 'Podés filtrar por Stock Bajo, Sin Stock, Archivados o por categoría.' },
    ],
    example: 'Ejemplo: si buscás "PROD-0042" o "phillips 1/2", el sistema te muestra primero las coincidencias exactas.',
    keywords: ['buscar', 'buscador', 'codigo', 'sku', 'filtro', 'categoria', 'tilde', 'ñ'],
  },
  {
    id: 'crear-editar-producto',
    category: 'Productos e inventario',
    title: 'Crear y editar productos',
    summary: 'Cargá artículos nuevos o actualizá su ubicación, marca, proveedor o stock mínimo.',
    steps: [
      { title: 'Tocá "Nuevo Producto"', detail: 'Completá al menos el nombre. Si dejás el código vacío, se genera automáticamente (PROD-XXXX).' },
      { title: 'Para editar datos', detail: 'Usá el icono del lápiz en la fila o tarjeta del producto.' },
      { title: 'El stock no se edita desde la ficha', detail: 'Para cambiar cantidades usá siempre Entradas, Salidas o Ajuste Rápido.' },
    ],
    example: 'Ejemplo: para cambiar la ubicación de "Estante A2" a "Sector 2 - Estante B1", tocá el lápiz y guardá.',
    keywords: ['nuevo', 'crear', 'editar', 'ficha', 'ubicacion', 'marca', 'proveedor', 'stock minimo'],
  },
  {
    id: 'evitar-duplicados',
    category: 'Productos e inventario',
    title: 'Evitar productos duplicados al cargar',
    summary: 'Mientras escribís el nombre o código de un producto nuevo, AFM STOCK te avisa si ya existe uno parecido.',
    steps: [
      { title: 'Revisá las sugerencias amarillas', detail: 'Te muestran el nombre, código, stock actual y el motivo de la coincidencia.' },
      { title: 'Usá el producto existente', detail: 'Tocá "Entrada" directamente en la sugerencia para sumar mercadería sin crear un artículo repetido.' },
      { title: 'Si realmente es distinto', detail: 'Podés continuar y crearlo igual: las advertencias por nombre no te bloquean.' },
    ],
    example: 'Ejemplo: si escribís "Tornillo autoperf 8mm", el sistema te avisa que ya existe "Tornillo autoperforante 8mm".',
    keywords: ['duplicado', 'duplicados', 'parecido', 'advertencia', 'repetido', 'sugerencia'],
  },
  {
    id: 'unificar-duplicados',
    category: 'Productos e inventario',
    title: 'Comparar y unificar productos duplicados',
    summary: 'Desde la sección "Duplicados" podés revisar artículos repetidos y unificarlos sin perder historial.',
    steps: [
      { title: 'Entrá a "Duplicados" en el menú', detail: 'Verás pares de productos similares lado a lado con sus códigos, marcas y existencias.' },
      { title: 'Si no son iguales, tocá "Son distintos"', detail: 'Dejarán de aparecer como sugerencia.' },
      { title: 'Si son duplicados, tocá "Unificar..."', detail: 'Elegí cuál queda como principal y confirmá la existencia física real contada.' },
    ],
    tip: 'El sistema nunca suma las cantidades automáticamente porque muchas veces la misma mercadería fue cargada dos veces. Ningún historial se borra.',
    keywords: ['unificar', 'fusionar', 'duplicados', 'comparar', 'principal', 'stock fisico'],
  },
  {
    id: 'archivar-restaurar',
    category: 'Productos e inventario',
    title: 'Archivar y recuperar productos',
    summary: 'Los productos ya no se borran definitivamente: se archivan para conservar todo su historial.',
    steps: [
      { title: 'Verificá que el stock esté en 0', detail: 'Por seguridad, solo se pueden archivar productos con 0 unidades.' },
      { title: 'Tocá el icono de archivar', detail: 'El producto desaparece de la lista habitual pero conserva sus movimientos e historial.' },
      { title: 'Recuperar un producto archivado', detail: 'Activá el filtro "Archivados" en Inventario y tocá "Restaurar".' },
    ],
    tip: 'Si un producto tiene stock mayor a 0, primero registrá su salida o ajustalo a 0 antes de archivarlo.',
    keywords: ['archivar', 'eliminar', 'borrar', 'restaurar', 'recuperar', 'ocultar'],
  },
  {
    id: 'preparar-editar-caja',
    category: 'Logística y cajas',
    title: 'Preparar y editar una caja en la ferretería',
    summary: 'Armá cajas con múltiples productos antes de trasladarlas al depósito. Preparar una caja NO suma stock.',
    steps: [
      { title: 'Entrá a "Logística" y tocá "Preparar Caja"', detail: 'Buscá cada producto, ingresá la cantidad y tocá "Agregar".' },
      { title: 'Confirmá o guardá borrador', detail: 'Se genera un código único automático (ej. C-000001).' },
      { title: 'Si sacás o agregás unidades antes del traslado', detail: 'Tocá "Editar" en la caja pendiente. El stock del depósito sigue intacto.' },
    ],
    tip: 'Preparar, editar, imprimir o trasladar una caja NUNCA modifica el stock del depósito hasta que se confirme la recepción física.',
    keywords: ['caja', 'preparar', 'editar', 'logistica', 'borrador', 'codigo'],
  },
  {
    id: 'imprimir-qr-codigo',
    category: 'Logística y cajas',
    title: 'Imprimir comprobante térmico, QR y código manual',
    summary: 'Imprimí el ticket en tu Xprinter (80mm o 58mm) o usá el código manual si no tenés impresora.',
    steps: [
      { title: 'Tocá "Comprobante" en la caja', detail: 'Elegí el ancho de papel (80mm o 58mm) y tocá "Imprimir".' },
      { title: 'Reimprimir si cambió el contenido', detail: 'Si editaste la caja después de imprimir, el sistema te avisa la nueva versión (ej. v2). Reimprimir no modifica stock.' },
      { title: 'Sin impresora o sin cámara', detail: 'Escribí el código manual (C-000001) en la caja y buscalo en Logística.' },
    ],
    keywords: ['imprimir', 'reimprimir', 'xprinter', 'termica', 'qr', 'escanear', 'codigo manual'],
  },
  {
    id: 'recepcion-completa-parcial',
    category: 'Logística y cajas',
    title: 'Recibir cajas en el depósito (completa o parcial)',
    summary: 'Confirmá el ingreso físico real al depósito escaneando el QR o buscando el código.',
    steps: [
      { title: 'Abrí la caja y tocá "Recibir"', detail: 'Verás las cantidades esperadas, ya recibidas y pendientes.' },
      { title: 'Recepción completa o parcial', detail: 'Si llegaron menos unidades, escribí la cantidad real recibida: el resto queda pendiente para después.' },
      { title: 'Confirmá el ingreso', detail: 'Solo en este momento se suma el stock y se registran los movimientos automáticamente.' },
    ],
    example: 'Ejemplo: caja con 30 discos → recibís 20 hoy (stock +20, quedan 10 pendientes) → recibís 10 mañana (caja completa).',
    keywords: ['recibir', 'recepcion', 'parcial', 'completa', 'faltante', 'ingreso', 'traslado'],
  },
  {
    id: 'retiro-multiple',
    category: 'Logística y cajas',
    title: 'Retirar múltiples productos del depósito',
    summary: 'Usá el carrito de Retiro Múltiple para descontar varios artículos en una sola operación.',
    steps: [
      { title: 'Tocá "Retiro Múltiple" en Logística', detail: 'Buscá cada artículo, indicá la cantidad y tocá "Sumar".' },
      { title: 'Revisá el stock resultante y confirmá', detail: 'Si algún artículo no tiene stock suficiente, el sistema te avisa antes de descontar nada.' },
    ],
    example: 'Ejemplo: retirás 5 cintas, 20 tornillos y 2 llaves para llevar a la ferretería en un único retiro R-000001.',
    keywords: ['retiro', 'retiros', 'multiple', 'carrito', 'sacar', 'salida'],
  },
  {
    id: 'entradas-mercaderia',
    category: 'Movimientos y ajustes',
    title: 'Registrar entradas de mercadería',
    summary: 'El ingreso rápido aumenta las existencias inmediatamente para mercadería que llegó fuera de una caja.',
    steps: [
      { title: 'Usá "Sumar stock ahora"', detail: 'Desde Inicio o Movimientos. Aumenta el stock inmediatamente y corresponde a mercadería recibida fuera de una caja.' },
      { title: 'Elegí el producto y escribí la cantidad', detail: 'Podés borrar y escribir el número libremente.' },
      { title: 'Agregá una nota opcional y confirmá', detail: 'Por ejemplo: "Remito proveedor 4521".' },
    ],
    example: 'Ejemplo: llegan 50 cajas de tornillos → Entrada de 50 unidades → el stock pasa automáticamente de 10 a 60.',
    keywords: ['entrada', 'ingresar', 'sumar', 'recibir', 'mercaderia', 'remito'],
  },
  {
    id: 'salidas-mercaderia',
    category: 'Movimientos y ajustes',
    title: 'Registrar salidas de mercadería',
    summary: 'Descontá unidades cuando retirás mercadería del depósito.',
    steps: [
      { title: 'Tocá "Registrar Salida"', detail: 'Elegí el producto y verificá el stock disponible que aparece en pantalla.' },
      { title: 'Ingresá la cantidad a retirar', detail: 'El sistema impide retirar más unidades de las disponibles (nunca queda stock negativo).' },
      { title: 'Confirmá la salida', detail: 'Queda registrada al instante con fecha y saldo anterior/posterior.' },
    ],
    example: 'Ejemplo: retiro de 4 rollos de cable para llevar a la ferretería → Salida de 4 unidades.',
    keywords: ['salida', 'retiro', 'sacar', 'restar', 'descontar', 'negativo'],
  },
  {
    id: 'ajustes-stock',
    category: 'Movimientos y ajustes',
    title: 'Hacer un ajuste rápido de stock',
    summary: 'Usalo cuando contás físicamente un producto y la cantidad real difiere del sistema.',
    steps: [
      { title: 'Tocá "Ajustar" en el producto', detail: 'Verás el stock actual del sistema.' },
      { title: 'Ingresá el stock real contado', detail: 'El sistema calcula automáticamente la diferencia (+ o -).' },
      { title: 'Escribí el motivo y confirmá', detail: 'Se genera un movimiento de ajuste y queda guardado en el historial.' },
    ],
    example: 'Ejemplo: el sistema dice 12 pinceles pero contaste 10 → ponés 10 y motivo "Conteo físico".',
    keywords: ['ajuste', 'ajustar', 'conteo', 'diferencia', 'corregir', 'rotura'],
  },
  {
    id: 'sectores-deposito',
    category: 'Control y organización',
    title: 'Organizar los 3 sectores del depósito',
    summary: 'Asigná cada producto a Sector 1, Sector 2 o Sector 3 para encontrarlo rápido.',
    steps: [
      { title: 'Configurá los nombres reales', detail: 'En "Sectores (3)", tocá "Configurar nombres" para renombrar Sector 1, 2 y 3.' },
      { title: 'Asigná individual o masivamente', detail: 'Elegí el sector en cada fila o marcá varios productos y usá "Asignar selección".' },
    ],
    tip: 'Cambiar el sector nunca altera las existencias del producto.',
    keywords: ['sectores', 'ubicacion', 'pasillo', 'estanteria', 'organizar'],
  },
  {
    id: 'conteo-fisico-conciliacion',
    category: 'Control y organización',
    title: 'Hacer un conteo físico y conciliar diferencias',
    summary: 'Contá el depósito por sector, categoría o completo sin tocar el stock hasta revisar diferencias.',
    steps: [
      { title: 'Iniciá una sesión de conteo', detail: 'En "Conteo y Conciliación", elegí alcance y activá "Conteo ciego" si querés contar sin ver el stock teórico.' },
      { title: 'Cargá las cantidades físicas', detail: 'Podés guardar avance y seguir después desde el celular. Esto NO cambia el stock.' },
      { title: 'Finalizá y conciliá', detail: 'Al finalizar, revisá las diferencias (y si hubo movimientos durante el conteo) y tocá "Conciliar" para generar el ajuste auditable.' },
    ],
    keywords: ['conteo', 'fisico', 'conciliacion', 'diferencias', 'inventario', 'ciego'],
  },
  {
    id: 'alertas-calidad',
    category: 'Control y organización',
    title: 'Usar Alertas, Calidad y Estadísticas',
    summary: 'Revisá pendientes del día, duplicados y reportes operativos del depósito.',
    steps: [
      { title: 'Centro de Operaciones y Alertas', detail: 'Al entrar ves primero las cajas pendientes, conteos activos y alertas de stock bajo o sin stock.' },
      { title: 'Posponer o descartar', detail: 'Podés posponer una alerta 24 horas o resolverla yendo directo a la operación.' },
      { title: 'Estadísticas y CSV', detail: 'En "Estadísticas" consultás entradas, salidas, top de movimiento y distribución por sectores con exportación CSV.' },
    ],
    keywords: ['alertas', 'calidad', 'estadisticas', 'reportes', 'csv', 'duplicados'],
  },
  {
    id: 'revertir-movimientos',
    category: 'Movimientos y ajustes',
    title: 'Revertir un movimiento equivocado',
    summary: 'Si cargaste una entrada o salida por error, podés revertirla sin perder el historial.',
    steps: [
      { title: 'Buscá el movimiento en la lista', detail: 'Tocá el botón "Revertir" en la fila o tarjeta.' },
      { title: 'Confirmá el motivo de la reversión', detail: 'El sistema crea un movimiento compensatorio y marca el original como "Revertido".' },
    ],
    tip: 'Si querés revertir una entrada de 20 unidades pero ya salieron 15 (quedan 5), el sistema lo bloquea para evitar stock negativo.',
    keywords: ['revertir', 'reversion', 'deshacer', 'error', 'equivocado', 'anular'],
  },
  {
    id: 'historial-producto',
    category: 'Historial y notas',
    title: 'Consultar el historial de un producto',
    summary: 'Revisá todos los movimientos y cambios de ficha de cualquier artículo.',
    steps: [
      { title: 'Tocá el icono de reloj en el producto', detail: 'Se abre la ventana de Historial.' },
      { title: 'Pestaña Movimientos', detail: 'Muestra entradas, salidas, ajustes y reversiones con fechas y cantidades.' },
      { title: 'Pestaña Auditoría de Cambios', detail: 'Muestra ediciones de nombre, ubicación, stock mínimo, archivado y restauraciones.' },
    ],
    keywords: ['historial', 'auditoria', 'cambios', 'trazabilidad', 'reloj'],
  },
  {
    id: 'notas-rapidas',
    category: 'Historial y notas',
    title: 'Usar Notas Rápidas y borradores',
    summary: 'Anotá un recordatorio breve si estás ocupado y convertilo en movimiento después.',
    steps: [
      { title: 'Escribí la nota en lenguaje normal', detail: 'Por ejemplo: "Llevé 3 cintas aisladoras para mostrador".' },
      { title: 'Aplicá la sugerencia o procesá manualmente', detail: 'El sistema detecta producto y cantidad. Al procesarla, queda marcada como procesada para no duplicarla.' },
    ],
    tip: 'Una nota solo modifica el stock cuando tocás "Aplicar" o "Procesar Stock".',
    keywords: ['notas', 'borradores', 'recordatorio', 'aplicar', 'procesar'],
  },
  {
    id: 'exportar-csv',
    category: 'Historial y notas',
    title: 'Exportar el inventario a Excel / CSV',
    summary: 'Descargá una planilla actualizada con el listado del depósito.',
    steps: [
      { title: 'Entrá a Inventario', detail: 'Tocá el botón "Exportar" al lado del buscador.' },
      { title: 'Abrí el archivo descargado', detail: 'Se guarda como stock_AAAA-MM-DD.csv con la fecha de Argentina, listo para abrir en Excel.' },
    ],
    keywords: ['exportar', 'csv', 'excel', 'planilla', 'descargar'],
  },
  {
    id: 'problemas-conexion',
    category: 'Problemas frecuentes',
    title: 'Sin internet o corte de conexión',
    summary: 'Qué hacer si se corta internet mientras registrás un movimiento.',
    steps: [
      { title: 'No repitas la carga sin revisar', detail: 'Si el botón quedó cargando o apareció un error de conexión, esperá a que vuelva internet.' },
      { title: 'Reintentá con tranquilidad', detail: 'El sistema protege contra duplicaciones: si la operación ya se había guardado, no se sumará ni restará dos veces.' },
      { title: 'Confirmá en Movimientos', detail: 'Verificá en el historial si la operación quedó registrada antes de iniciar una nueva.' },
    ],
    tip: 'Esta guía de ayuda funciona incluso sin conexión una vez abierta la app.',
    keywords: ['internet', 'conexion', 'offline', 'corte', 'error', 'duplicado', 'doble clic'],
  },
  {
    id: 'problemas-comunes',
    category: 'Problemas frecuentes',
    title: 'Preguntas y problemas frecuentes',
    summary: 'Soluciones rápidas a las dudas más comunes del día a día.',
    steps: [
      { title: 'No encuentro un producto', detail: 'Verificá que no tengas un filtro activo ("Stock Bajo" o una categoría) ni que esté en "Archivados".' },
      { title: 'No me deja archivar un producto', detail: 'Comprobá que su stock sea exactamente 0.' },
      { title: 'La app no muestra una actualización reciente', detail: 'Recargá la página (F5 en PC o cerrá y abrí la app en el celular).' },
    ],
    keywords: ['problema', 'ayuda', 'no encuentro', 'no deja', 'actualizar', 'pwa', 'cache'],
  },
];
