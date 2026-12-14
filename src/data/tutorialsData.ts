export interface TutorialStep {
  title: string;
  body: string;
  targetSection?: string;
  targetSelector?: string;
  highlightTip?: string;
}

export interface InteractiveTutorial {
  id: string;
  number: number;
  title: string;
  shortDesc: string;
  duration: string;
  category: 'Básico' | 'Logística' | 'Control';
  steps: TutorialStep[];
}

export const INTERACTIVE_TUTORIALS: InteractiveTutorial[] = [
  {
    id: 'buscar-producto',
    number: 1,
    title: 'Buscar un producto',
    shortDesc: 'Encontrá rápido por nombre, marca, medida o código.',
    duration: '1 min',
    category: 'Básico',
    steps: [
      {
        title: 'Abrí el Inventario',
        body: 'Entrá a "Productos / Stock" para ver todo el depósito.',
        targetSection: 'productos',
      },
      {
        title: 'Combiná nombre, medida y marca',
        body: 'Podés escribir en cualquier orden, por ejemplo: "lampara 7w fria candela" o "lampara bright 7w".',
        targetSection: 'productos',
        targetSelector: 'input[placeholder*="Buscar"]',
      },
      {
        title: 'Diferenciá marcas similares',
        body: 'Cada producto muestra su marca debajo del nombre (ej. Candela vs Bright) para que no los confundas.',
        targetSection: 'productos',
      },
      {
        title: 'Filtrá por marca, categoría o stock',
        body: 'Usá el selector de marcas o los botones de Stock Bajo y Sin Stock para acotar la lista.',
        targetSection: 'productos',
        targetSelector: 'select[aria-label="Filtrar por marca"]',
      },
    ],
  },
  {
    id: 'ingreso-rapido',
    number: 2,
    title: 'Sumar stock por ingreso rápido',
    shortDesc: 'Sumá stock cuando la mercadería ya está físicamente en el depósito.',
    duration: '2 min',
    category: 'Básico',
    steps: [
      {
        title: 'Cuándo usar Sumar stock ahora',
        body: 'Esta acción aumenta las existencias inmediatamente. Usala para mercadería ya recibida que no pertenece a una caja logística.',
        targetSection: 'movimientos',
        highlightTip: 'Si viene en una caja preparada, registrá la recepción desde Logística.',
      },
      {
        title: 'Buscá el producto y verificá su marca',
        body: 'Elegí el artículo correcto mirando su marca y stock actual antes de cargar la cantidad.',
        targetSection: 'movimientos',
      },
      {
        title: 'Indicá cantidad y confirmá',
        body: 'Escribí las unidades que ingresaron, revisá el resumen y confirmá el ingreso físico.',
        targetSection: 'movimientos',
      },
    ],
  },
  {
    id: 'preparar-caja',
    number: 3,
    title: 'Preparar mercadería en la ferretería',
    shortDesc: 'Armá una caja con varios productos sin modificar todavía el stock del depósito.',
    duration: '2 min',
    category: 'Logística',
    steps: [
      {
        title: 'Preparás cajas antes de enviarlas',
        body: 'Desde acá armás lo que vas a mandar desde la ferretería al depósito sin alterar todavía el inventario.',
        highlightTip: 'Preparar o guardar una caja NO suma stock en el depósito.',
      },
      {
        title: 'Agregá uno o varios productos',
        body: 'Buscá cada producto (verificando su marca), cargá la cantidad y sumalo a la caja.',
      },
      {
        title: 'Confirmá y obtené el código C-XXXXXX',
        body: 'Al guardar, la caja recibe un código único (ej. C-000001). Recién al recibirla en el depósito sube el stock.',
      },
    ],
  },
  {
    id: 'imprimir-caja',
    number: 4,
    title: 'Imprimir e identificar una caja',
    shortDesc: 'Generá el comprobante térmico con QR o usá el código manual.',
    duration: '1 min',
    category: 'Logística',
    steps: [
      {
        title: 'Abrí el comprobante de la caja',
        body: 'En Logística, tocá el botón de impresora en la caja preparada.',
        targetSection: 'logistica',
      },
      {
        title: 'Elegí 80 mm o 58 mm e imprimí',
        body: 'Seleccioná el ancho de tu impresora térmica y tocá Imprimir. Incluye nombre, marca, cantidades y QR.',
        targetSection: 'logistica',
      },
      {
        title: '¿Y si la impresora no funciona?',
        body: 'Anotá el código manual (ej. C-000001) en la caja con fibrón. En el depósito se busca igual con ese código.',
        targetSection: 'logistica',
        highlightTip: 'Imprimir o reimprimir nunca modifica el stock.',
      },
    ],
  },
  {
    id: 'recibir-mercaderia',
    number: 5,
    title: 'Recibir mercadería en el depósito',
    shortDesc: 'Escaneá el QR o ingresá el código para sumar el stock físico real.',
    duration: '2 min',
    category: 'Logística',
    steps: [
      {
        title: 'Buscá la caja por QR o código',
        body: 'En Logística, escaneá el QR con el celular o escribí el código (ej. C-000001).',
        targetSection: 'logistica',
      },
      {
        title: 'Verificá físicamente lo que llegó',
        body: 'Revisá los productos y cantidades. Si faltó algo, cargá solo lo que llegó (recepción parcial).',
        targetSection: 'logistica',
      },
      {
        title: 'Confirmá la recepción',
        body: 'Recién al confirmar se incrementa el stock del depósito y se registran los movimientos automáticamente.',
        targetSection: 'logistica',
        highlightTip: 'Confirmá únicamente los productos que llegaron físicamente al depósito.',
      },
    ],
  },
  {
    id: 'retirar-un-producto',
    number: 6,
    title: 'Retirar un producto',
    shortDesc: 'Registrá una salida rápida de un solo artículo.',
    duration: '1 min',
    category: 'Básico',
    steps: [
      {
        title: 'Buscá el producto y verificá su marca',
        body: 'En Inventario, buscá el producto y controlá que coincida la marca y tenga stock disponible.',
        targetSection: 'productos',
      },
      {
        title: 'Registrá la salida física',
        body: 'Usá "Movimientos → Salida" o el botón de ajuste rápido para descontar exactamente lo que retirás.',
        targetSection: 'movimientos',
      },
    ],
  },
  {
    id: 'retirar-varios-productos',
    number: 7,
    title: 'Retirar varios productos juntos',
    shortDesc: 'Armá un carrito de retiro múltiple en una sola operación.',
    duration: '2 min',
    category: 'Logística',
    steps: [
      {
        title: 'Abrí Retiro Múltiple en Logística',
        body: 'Ideal cuando bajás al depósito a buscar varios artículos de una sola vez.',
        targetSection: 'logistica',
      },
      {
        title: 'Agregá cada producto y cantidad',
        body: 'Buscá por nombre o marca, indicá cuántas unidades llevás y sumalo al carrito.',
        targetSection: 'logistica',
      },
      {
        title: 'Revisá el resumen y confirmá',
        body: 'Al confirmar, el sistema descuenta todos los productos juntos y guarda el comprobante R-XXXXXX.',
        targetSection: 'logistica',
      },
    ],
  },
  {
    id: 'crear-producto',
    number: 8,
    title: 'Crear un producto nuevo',
    shortDesc: 'Cargá artículos nuevos evitando duplicados y aclarando la marca.',
    duration: '2 min',
    category: 'Básico',
    steps: [
      {
        title: 'Primero buscá si ya existe',
        body: 'Antes de crear, buscá por nombre o medida para evitar duplicar artículos del depósito.',
        targetSection: 'productos',
      },
      {
        title: 'Completá nombre y marca',
        body: 'Indicá siempre la marca (ej. Candela, Bright, Bosch) para distinguir productos con el mismo nombre.',
        targetSection: 'productos',
        highlightTip: 'Dos lámparas iguales de distinta marca NO son duplicados.',
      },
      {
        title: 'Guardá el producto',
        body: 'Si todavía está en la ferretería, crealo con stock 0 y luego agregalo a una caja.',
        targetSection: 'productos',
      },
    ],
  },
  {
    id: 'corregir-error',
    number: 9,
    title: 'Corregir una operación equivocada',
    shortDesc: 'Revertí un movimiento erróneo sin perder el historial.',
    duration: '1 min',
    category: 'Control',
    steps: [
      {
        title: 'Buscá el movimiento en Historial',
        body: 'Entrá a "Movimientos" y localizá la entrada o salida equivocada.',
        targetSection: 'movimientos',
      },
      {
        title: 'Tocá Revertir y confirmá',
        body: 'El sistema crea un movimiento compensatorio y marca el original como Revertido. Nunca borra el historial.',
        targetSection: 'movimientos',
      },
    ],
  },
  {
    id: 'conteo-fisico',
    number: 10,
    title: 'Realizar un conteo físico',
    shortDesc: 'Contá un sector o categoría sin alterar stock hasta conciliar.',
    duration: '2 min',
    category: 'Control',
    steps: [
      {
        title: 'Iniciá una sesión de conteo',
        body: 'Entrá a "Conteo y Conciliación", elegí un sector o categoría y activá "Conteo ciego" si querés contar sin sesgos.',
        targetSection: 'conteos',
      },
      {
        title: 'Cargá las cantidades físicas y guardá avance',
        body: 'Podés pausar y seguir después desde el celular. Esto NO cambia las existencias reales.',
        targetSection: 'conteos',
        highlightTip: 'Ingresar una cantidad contada no modifica el stock hasta confirmar la conciliación.',
      },
      {
        title: 'Finalizá y conciliá diferencias',
        body: 'Al finalizar, revisá las diferencias (y si hubo movimientos durante el conteo) y tocá "Conciliar".',
        targetSection: 'conteos',
      },
    ],
  },
];

const PROGRESS_KEY = 'afm_learning_progress_v1';

export function getCompletedTutorials(): string[] {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function markTutorialCompleted(tutorialId: string): string[] {
  const prev = getCompletedTutorials();
  if (prev.includes(tutorialId)) return prev;
  const next = [...prev, tutorialId];
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

const AUTO_GUIDES_KEY = 'afm_auto_guides_seen_v1';
const SESSION_RESET_AUTO_GUIDES = new Set(['preparar-caja', 'recibir-mercaderia']);
const sessionAutoGuidesSeen = new Set<string>();

export function hasSeenAutoGuide(tutorialId: string): boolean {
  if (SESSION_RESET_AUTO_GUIDES.has(tutorialId)) {
    return sessionAutoGuidesSeen.has(tutorialId);
  }
  try {
    const raw = localStorage.getItem(AUTO_GUIDES_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) && list.includes(tutorialId);
  } catch {
    return false;
  }
}

export function markAutoGuideSeen(tutorialId: string): void {
  if (SESSION_RESET_AUTO_GUIDES.has(tutorialId)) {
    sessionAutoGuidesSeen.add(tutorialId);
    return;
  }
  try {
    const raw = localStorage.getItem(AUTO_GUIDES_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    if (!list.includes(tutorialId)) {
      localStorage.setItem(AUTO_GUIDES_KEY, JSON.stringify([...list, tutorialId]));
    }
  } catch {
    // ignore
  }
}

export function resetAllAutoGuides(): void {
  sessionAutoGuidesSeen.clear();
  try {
    localStorage.removeItem(AUTO_GUIDES_KEY);
    localStorage.removeItem('afm_welcome_seen_v1');
  } catch {
    // ignore
  }
}
