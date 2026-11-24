/**
 * Nombres de columnas como se leen: "cliente_id" → "Código de cliente", "fec_vta" → "Fecha de venta",
 * "precio_unitario" → "Precio unitario", "producto (productos)" → "Producto (de productos)". Sin IA: se
 * separan las palabras, se abren las abreviaturas comunes y el inglés frecuente, vuelven los acentos y
 * se arman los patrones de siempre. Una sigla propia ("mtv_q3") queda como está.
 *
 * Solo para mostrar: la columna sigue llamándose igual para el motor, los filtros y lo que se exporta.
 * Las pantallas lo usan a través de `pretty` y `tidy` (plainText.ts), con las columnas que se conocen
 * (`knowColumns`), para no tocar valores que se parezcan a un nombre.
 */

/** Abreviaturas de planilla, a la palabra entera. */
const ABBR: Record<string, string> = {
  cant: 'cantidad', cnt: 'cantidad', ctd: 'cantidad', qty: 'cantidad',
  nro: 'número', num: 'número', nr: 'número', nmro: 'número',
  fec: 'fecha', fch: 'fecha', fcha: 'fecha', f: 'fecha',
  cod: 'código', cd: 'código',
  desc: 'descripción', descrip: 'descripción', descripcin: 'descripción',
  imp: 'importe', impte: 'importe', mto: 'monto', mnt: 'monto',
  vta: 'venta', vtas: 'ventas', cpra: 'compra', fact: 'factura', cpbte: 'comprobante', comprob: 'comprobante',
  cli: 'cliente', clte: 'cliente', prod: 'producto', prov: 'proveedor', suc: 'sucursal',
  depto: 'departamento', dpto: 'departamento', tot: 'total', prom: 'promedio', pct: 'porcentaje', porc: 'porcentaje',
  pu: 'precio unitario', usr: 'usuario', emp: 'empleado', vend: 'vendedor',
  cat: 'categoría', subcat: 'subcategoría', dir: 'dirección', tel: 'teléfono', obs: 'observaciones',
  ant: 'antigüedad', max: 'máximo', min: 'mínimo', avg: 'promedio', ar: 'AR', us: 'US',
  dto: 'descuento', bonif: 'bonificación', stk: 'stock', unid: 'unidades', uds: 'unidades', hs: 'horas',
  cta: 'cuenta', mov: 'movimiento', art: 'artículo', vto: 'vencimiento', venc: 'vencimiento', alic: 'alícuota',
  gral: 'general', trx: 'transacción', liq: 'liquidación', loc: 'localidad', ref: 'referencia', est: 'estado',
  mens: 'mensual', acum: 'acumulado', ped: 'pedido', serv: 'servicio',
};

/** Inglés frecuente en planillas, por rubro. En inglés lo principal va al final ("order date"). */
const EN: Record<string, string> = {
  // Comercio
  date: 'fecha', amount: 'monto', price: 'precio', quantity: 'cantidad', customer: 'cliente', customers: 'clientes',
  client: 'cliente', store: 'tienda', shop: 'tienda', sales: 'ventas', sale: 'venta', revenue: 'ingresos', income: 'ingresos',
  cost: 'costo', costs: 'costos', category: 'categoría', subcategory: 'subcategoría', product: 'producto', products: 'productos',
  item: 'ítem', items: 'ítems', name: 'nombre', unit: 'unitario', units: 'unidades', discount: 'descuento', profit: 'ganancia',
  margin: 'margen', order: 'pedido', orders: 'pedidos', purchase: 'compra', purchases: 'compras', type: 'tipo', status: 'estado',
  segment: 'segmento', channel: 'canal', branch: 'sucursal', seller: 'vendedor', supplier: 'proveedor', vendor: 'proveedor',
  invoice: 'factura', receipt: 'comprobante', payment: 'pago', payments: 'pagos', method: 'método', rate: 'tasa', value: 'valor',
  stock: 'stock', brand: 'marca', model: 'modelo', size: 'tamaño', color: 'color', weight: 'peso', description: 'descripción',
  title: 'título', code: 'código', number: 'número', count: 'cantidad', total: 'total', average: 'promedio', mean: 'promedio',
  median: 'mediana', minimum: 'mínimo', maximum: 'máximo', return: 'devolución', returns: 'devoluciones', reason: 'motivo',
  // Tiempo y lugar
  year: 'año', month: 'mes', day: 'día', week: 'semana', hour: 'hora', hours: 'horas', time: 'tiempo', duration: 'duración',
  quarter: 'trimestre', period: 'período', start: 'inicio', end: 'fin', city: 'ciudad', country: 'país', state: 'provincia',
  region: 'región', zone: 'zona', area: 'área', location: 'ubicación', address: 'dirección', latitude: 'latitud',
  longitude: 'longitud', lat: 'latitud', lng: 'longitud', lon: 'longitud', origin: 'origen', destination: 'destino',
  // Logística
  shipment: 'envío', shipping: 'envío', delivery: 'entrega', warehouse: 'depósito', inventory: 'inventario', carrier: 'transportista',
  route: 'ruta', distance: 'distancia', freight: 'flete', tracking: 'seguimiento', supply: 'abastecimiento',
  // Personas
  employee: 'empleado', employees: 'empleados', hire: 'contratación', salary: 'sueldo', wage: 'salario', department: 'departamento',
  position: 'puesto', role: 'rol', manager: 'responsable', team: 'equipo', overtime: 'horas extra', absence: 'ausencia',
  birth: 'nacimiento', tenure: 'antigüedad', performance: 'desempeño', rating: 'calificación', score: 'puntaje', level: 'nivel',
  age: 'edad', gender: 'género', email: 'mail', phone: 'teléfono', user: 'usuario', users: 'usuarios', patient: 'paciente',
  student: 'alumno', grade: 'nota', visits: 'visitas', visit: 'visita',
  // Finanzas
  balance: 'saldo', debit: 'débito', credit: 'crédito', account: 'cuenta', tax: 'impuesto', taxes: 'impuestos', fee: 'comisión',
  fees: 'comisiones', interest: 'interés', budget: 'presupuesto', expense: 'gasto', expenses: 'gastos', net: 'neto', gross: 'bruto',
  currency: 'moneda', transaction: 'transacción', transactions: 'transacciones', due: 'vencimiento', paid: 'pagado', refund: 'reembolso',
  loan: 'préstamo', installment: 'cuota', installments: 'cuotas',
  // Marketing y web
  campaign: 'campaña', clicks: 'clics', impressions: 'impresiones', conversions: 'conversiones', conversion: 'conversión',
  sessions: 'sesiones', session: 'sesión', source: 'fuente', medium: 'medio', spend: 'inversión', views: 'vistas',
  leads: 'contactos', bounce: 'rebote', page: 'página', pages: 'páginas', device: 'dispositivo',
};

/** Acentos que se pierden en los nombres de columna (lo terminado en -cion/-sion lo arregla `accent`). */
const ACCENTS: Record<string, string> = {
  categoria: 'categoría', subcategoria: 'subcategoría', region: 'región', codigo: 'código', numero: 'número', anio: 'año',
  telefono: 'teléfono', pais: 'país', dia: 'día', ano: 'año', antiguedad: 'antigüedad', periodo: 'período', ultimo: 'último',
  ultima: 'última', metodo: 'método', genero: 'género', razon: 'razón', credito: 'crédito', debito: 'débito', deposito: 'depósito',
  minimo: 'mínimo', maximo: 'máximo', tamano: 'tamaño', medico: 'médico', paginas: 'páginas', pagina: 'página', telefonos: 'teléfonos',
  categorias: 'categorías', codigos: 'códigos', numeros: 'números', periodos: 'períodos', metodos: 'métodos', dias: 'días',
  anos: 'años', anios: 'años', articulo: 'artículo', articulos: 'artículos', vehiculo: 'vehículo', vehiculos: 'vehículos',
  limite: 'límite', indice: 'índice', interes: 'interés', calculo: 'cálculo', proximo: 'próximo', proxima: 'próxima',
  unico: 'único', unica: 'única', publico: 'público', tecnico: 'técnico', economico: 'económico', electronico: 'electrónico',
  basico: 'básico', logistica: 'logística', estadistica: 'estadística', politica: 'política', metrica: 'métrica',
  linea: 'línea', area: 'área', garantia: 'garantía', auditoria: 'auditoría', compania: 'compañía', diseno: 'diseño',
  dueno: 'dueño', dolar: 'dólar', dolares: 'dólares', kilometros: 'kilómetros', alicuota: 'alícuota', nomina: 'nómina',
  telefonico: 'telefónico', via: 'vía', energia: 'energía', mas: 'más', envio: 'envío', envios: 'envíos', util: 'útil', utiles: 'útiles',
};

/** Lo terminado en -cion / -sion (singular) lleva tilde: "liquidacion" → "liquidación". El plural no ("liquidaciones"). */
const accent = (w: string) => (/(?:cion|[^s]sion)$/.test(w) ? `${w.slice(0, -2)}ón` : w);

/** Nombres enteros que no salen palabra por palabra. */
const PHRASES: Record<string, string> = {
  'first name': 'nombre', 'last name': 'apellido', 'full name': 'nombre completo', 'zip code': 'código postal',
  'postal code': 'código postal', 'zip': 'código postal', 'created at': 'fecha de creación', 'updated at': 'fecha de actualización',
  'deleted at': 'fecha de baja', 'e mail': 'mail', 'cod postal': 'código postal', 'razon social': 'razón social',
  'unit price': 'precio unitario', 'unit cost': 'costo unitario', 'year month': 'año y mes', 'lead time': 'tiempo de entrega',
  'customer type': 'tipo de cliente', 'payment method': 'método de pago', 'order id': 'código de pedido',
};

const WORDS: Record<string, string> = { ...ABBR, ...EN, ...ACCENTS };

/** Las palabras en inglés de la lista. */
const ENGLISH = new Set(Object.keys(EN));

/** Siglas que se escriben en mayúsculas. */
const ACRONYMS = new Set(['sku', 'iva', 'cuit', 'cuil', 'dni', 'cp', 'url', 'ean', 'gtin', 'kpi', 'roi', 'usd', 'ars', 'eur', 'ar', 'us', 'pdf', 'id', 'ctr', 'cpc', 'cpa', 'cpm', 'roas', 'nps', 'ltv', 'cac', 'mrr', 'arr', 'gmv', 'aov', 'ip', 'utm', 'rut', 'rfc', 'nit', 'iibb', 'uf', 'uvt', 'kg', 'km', 'ml']);

/** Palabras tras las que va "de" cuando sigue un sustantivo ("fecha venta" → "fecha de venta"). */
const HEADS = new Set(['fecha', 'número', 'código', 'cantidad', 'tipo', 'nombre', 'monto', 'importe', 'precio', 'total', 'costo', 'estado', 'método', 'lugar', 'hora', 'día', 'mes', 'año', 'categoría', 'subcategoría', 'descripción', 'tasa', 'valor', 'porcentaje', 'saldo', 'margen', 'tiempo', 'duración', 'motivo', 'canal', 'sueldo', 'salario', 'puntaje', 'nivel', 'zona', 'región']);
/** Sustantivos que piden ese "de" (un adjetivo, como "vendida" o "unitario", no). */
const NOUNS = new Set([
  'cliente', 'clientes', 'producto', 'productos', 'pedido', 'pedidos', 'venta', 'ventas', 'compra', 'compras', 'factura',
  'facturas', 'alta', 'baja', 'nacimiento', 'entrega', 'entregas', 'pago', 'pagos', 'envío', 'envíos', 'proveedor', 'proveedores',
  'sucursal', 'empleado', 'empleados', 'vendedor', 'operación', 'transacción', 'documento', 'orden', 'ticket', 'cuenta', 'contrato',
  'artículo', 'items', 'ítem', 'ítems', 'unidades', 'visitas', 'visita', 'usuario', 'usuarios', 'devolución', 'devoluciones', 'ingreso',
  'egreso', 'registro', 'stock', 'contratación', 'creación', 'actualización', 'vencimiento', 'emisión', 'cierre', 'inicio', 'apertura',
  'despacho', 'campaña', 'inventario', 'depósito', 'cobro', 'cobros', 'impuesto', 'impuestos', 'conversión', 'conversiones', 'sesión',
  'sesiones', 'transportista', 'reclamo', 'reclamos', 'comprobante', 'movimiento', 'liquidación', 'servicio', 'servicios', 'turno',
  'paciente', 'pacientes', 'alumno', 'alumnos', 'producción', 'fabricación', 'contacto', 'contactos', 'reserva', 'reservas', 'viaje',
  'viajes', 'reembolso', 'préstamo', 'cuota', 'cuotas', 'interés', 'descuento', 'promoción', 'ingresos', 'egresos', 'llegada', 'salida', 'ruta',
  'dispositivo', 'página', 'tienda', 'marca', 'gasto', 'gastos', 'consulta', 'consultas', 'equipo', 'puesto', 'departamento',
]);

/** Las palabras de un nombre: corta en _, -, ., espacios y en los cambios de minúscula a mayúscula. */
const words = (raw: string) =>
  raw
    .replace(/^﻿/, '')
    .replace(/([a-záéíóúñ])([A-Z])/g, '$1 $2')
    .split(/[\s_\-.]+/)
    .filter(Boolean);

/** Abreviaturas tan cortas que solas podrían ser otra cosa ("f", "cd"): se abren solo dentro de un nombre de varias palabras. */
const SHORT = new Set(['f', 'cd', 'nr', 'ar', 'us', 'pu', 'est', 'art', 'loc', 'ref', 'min', 'max', 'end', 'due', 'net', 'lat', 'lon', 'mas', 'via']);

/** Una palabra, abierta y con sus acentos (en minúsculas). */
const word = (w: string, alone = false) => {
  const low = w.toLowerCase();
  if (alone && SHORT.has(low)) return low;
  return WORDS[low] ?? accent(low);
};

/** El nombre legible de una columna (ver arriba). Sin cambios si no hay nada que mejorar. */
export function legible(raw: string): string {
  const name = String(raw ?? '').trim();
  if (!name) return name;
  // "producto (productos)": la columna que se sumó de otra planilla, al unirlas.
  const from = /^(.*\S)\s*\(([^()]+)\)$/.exec(name);
  if (from) return `${legible(from[1])} (de ${from[2]})`;

  const raw_ = words(name);
  const phrase = PHRASES[raw_.join(' ').toLowerCase()];
  if (phrase) return phrase.charAt(0).toUpperCase() + phrase.slice(1);
  let parts = raw_.flatMap((w) => word(w, raw_.length === 1).split(' '));
  if (!parts.length) return name;
  // En inglés lo principal va al final: "order date" → "fecha pedido" (y después "fecha de pedido").
  const last = raw_[raw_.length - 1];
  if (raw_.length >= 2 && raw_.every((w) => ENGLISH.has(w.toLowerCase()) || w.toLowerCase() === 'id') && HEADS.has(word(last))) {
    parts = [...word(last).split(' '), ...raw_.slice(0, -1).flatMap((w) => word(w).split(' '))];
  }
  // "cliente id", "id cliente", "idcliente" → "código de cliente"
  if (parts.length === 1 && /^id[a-z]{3,}$/.test(parts[0])) parts = ['id', word(parts[0].slice(2))];
  const idAt = parts.indexOf('id');
  if (idAt >= 0 && parts.length > 1) {
    const rest = parts.filter((_, i) => i !== idAt);
    parts = ['código', 'de', ...rest];
  } else if (parts.length === 1 && parts[0] === 'id') {
    parts = ['código'];
  }
  // "fecha venta" → "fecha de venta" (solo si lo que sigue es un sustantivo y no hay ya un "de").
  const out: string[] = [];
  parts.forEach((p, i) => {
    out.push(p);
    const next = parts[i + 1];
    if (next && HEADS.has(p) && NOUNS.has(next) && next !== 'de') out.push('de');
  });
  const text = out.map((p) => (ACRONYMS.has(p.toLowerCase()) ? p.toUpperCase() : p)).join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Las columnas que se conocen (las de lo que se está mirando): solo esas se traducen.
let known = new Map<string, string>();

/** Anota las columnas de lo que se está mirando (las del análisis, o las de la planilla antes de elegir). */
export function knowColumns(names: Iterable<unknown>): void {
  for (const n of names) {
    const s = String(n ?? '').trim();
    if (s && !known.has(s)) known.set(s, legible(s));
  }
}

/** Olvida las columnas anotadas (para las pruebas). */
export function forgetColumns(): void {
  known = new Map();
}

/** El nombre legible si `s` es una columna conocida; si no, `null`. */
export const columnName = (s: string): string | null => known.get(String(s ?? '').trim()) ?? null;

/** Las columnas conocidas, de la más larga a la más corta (para reemplazarlas dentro de un texto). */
export const knownColumns = (): [string, string][] => [...known.entries()].sort((a, b) => b[0].length - a[0].length);
