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

/** Abreviaturas y palabras en inglés frecuentes en planillas, a la palabra entera en castellano. */
const WORDS: Record<string, string> = {
  // Abreviaturas
  cant: 'cantidad', cnt: 'cantidad', ctd: 'cantidad', qty: 'cantidad',
  nro: 'número', num: 'número', nr: 'número', nmro: 'número',
  fec: 'fecha', fch: 'fecha', fcha: 'fecha', f: 'fecha',
  cod: 'código', cd: 'código',
  desc: 'descripción', descrip: 'descripción', descripcin: 'descripción',
  imp: 'importe', impte: 'importe', mto: 'monto', mnt: 'monto',
  vta: 'venta', vtas: 'ventas', cpra: 'compra',
  cli: 'cliente', clte: 'cliente', prod: 'producto', prov: 'proveedor', suc: 'sucursal',
  depto: 'departamento', tot: 'total', prom: 'promedio', pct: 'porcentaje', porc: 'porcentaje',
  pu: 'precio unitario', unit: 'unitario', usr: 'usuario', emp: 'empleado', vend: 'vendedor',
  cat: 'categoría', subcat: 'subcategoría', dir: 'dirección', tel: 'teléfono', obs: 'observaciones',
  ant: 'antigüedad', max: 'máximo', avg: 'promedio', ar: 'AR', us: 'US',
  // Inglés frecuente
  date: 'fecha', amount: 'monto', price: 'precio', quantity: 'cantidad', customer: 'cliente', client: 'cliente',
  store: 'tienda', shop: 'tienda', sales: 'ventas', sale: 'venta', revenue: 'ingresos', income: 'ingresos',
  cost: 'costo', costs: 'costos', category: 'categoría', product: 'producto', products: 'productos',
  name: 'nombre', city: 'ciudad', country: 'país', state: 'provincia', year: 'año', month: 'mes',
  day: 'día', week: 'semana', hour: 'hora', discount: 'descuento', units: 'unidades',
  profit: 'ganancia', margin: 'margen', order: 'pedido', orders: 'pedidos', type: 'tipo', status: 'estado',
  segment: 'segmento', channel: 'canal', branch: 'sucursal', employee: 'empleado', seller: 'vendedor',
  supplier: 'proveedor', invoice: 'factura', payment: 'pago', method: 'método', rate: 'tasa', value: 'valor',
  visits: 'visitas', email: 'mail', phone: 'teléfono', address: 'dirección', age: 'edad', gender: 'género',
  stock: 'stock', weight: 'peso', size: 'tamaño', color: 'color', brand: 'marca', model: 'modelo',
  // Acentos que se pierden en los nombres de columna
  categoria: 'categoría', subcategoria: 'subcategoría', region: 'región', codigo: 'código', numero: 'número',
  descripcion: 'descripción', direccion: 'dirección', telefono: 'teléfono', pais: 'país', dia: 'día', anio: 'año',
  ano: 'año', antiguedad: 'antigüedad', periodo: 'período', comision: 'comisión', ultimo: 'último', ultima: 'última',
  metodo: 'método', genero: 'género', razon: 'razón', credito: 'crédito', debito: 'débito', deposito: 'depósito',
  transaccion: 'transacción', operacion: 'operación', facturacion: 'facturación', devolucion: 'devolución',
  promocion: 'promoción', informacion: 'información', minimo: 'mínimo', maximo: 'máximo', tamano: 'tamaño',
  medico: 'médico', paginas: 'páginas', pagina: 'página', telefonos: 'teléfonos', categorias: 'categorías',
};

/** Las palabras en inglés de la lista: en inglés lo principal va al final ("order date"). */
const ENGLISH = new Set(['unit', 'date', 'amount', 'price', 'quantity', 'customer', 'client', 'store', 'shop', 'sales', 'sale', 'revenue', 'income', 'cost', 'costs', 'category', 'product', 'products', 'name', 'city', 'country', 'state', 'year', 'month', 'day', 'week', 'hour', 'discount', 'units', 'profit', 'margin', 'order', 'orders', 'type', 'status', 'segment', 'channel', 'branch', 'employee', 'seller', 'supplier', 'invoice', 'payment', 'method', 'rate', 'value', 'visits', 'email', 'phone', 'address', 'age', 'gender', 'stock', 'weight', 'size', 'color', 'brand', 'model']);

/** Siglas que se escriben en mayúsculas. */
const ACRONYMS = new Set(['sku', 'iva', 'cuit', 'cuil', 'dni', 'cp', 'url', 'ean', 'gtin', 'kpi', 'roi', 'usd', 'ars', 'eur', 'ar', 'us', 'pdf', 'id']);

/** Palabras tras las que va "de" cuando sigue un sustantivo ("fecha venta" → "fecha de venta"). */
const HEADS = new Set(['fecha', 'número', 'código', 'cantidad', 'tipo', 'nombre', 'monto', 'importe', 'precio', 'total', 'costo', 'estado', 'método', 'lugar', 'hora', 'día', 'mes', 'año']);
/** Sustantivos que piden ese "de" (un adjetivo, como "vendida" o "unitario", no). */
const NOUNS = new Set([
  'cliente', 'clientes', 'producto', 'productos', 'pedido', 'pedidos', 'venta', 'ventas', 'compra', 'compras', 'factura',
  'facturas', 'alta', 'baja', 'nacimiento', 'entrega', 'pago', 'pagos', 'envío', 'proveedor', 'sucursal', 'empleado',
  'vendedor', 'operación', 'transacción', 'documento', 'orden', 'ticket', 'cuenta', 'contrato', 'artículo', 'items', 'ítem',
  'unidades', 'visitas', 'usuario', 'devolución', 'ingreso', 'egreso', 'registro', 'stock',
]);

/** Las palabras de un nombre: corta en _, -, ., espacios y en los cambios de minúscula a mayúscula. */
const words = (raw: string) =>
  raw
    .replace(/^﻿/, '')
    .replace(/([a-záéíóúñ])([A-Z])/g, '$1 $2')
    .split(/[\s_\-.]+/)
    .filter(Boolean);

/** Abreviaturas tan cortas que solas podrían ser otra cosa ("f", "cd"): se abren solo dentro de un nombre de varias palabras. */
const SHORT = new Set(['f', 'cd', 'nr', 'ar', 'us', 'pu']);

/** Una palabra, abierta y con sus acentos (en minúsculas). */
const word = (w: string, alone = false) => {
  const low = w.toLowerCase();
  if (alone && SHORT.has(low)) return low;
  return WORDS[low] ?? low;
};

/** El nombre legible de una columna (ver arriba). Sin cambios si no hay nada que mejorar. */
export function legible(raw: string): string {
  const name = String(raw ?? '').trim();
  if (!name) return name;
  // "producto (productos)": la columna que se sumó de otra planilla, al unirlas.
  const from = /^(.*\S)\s*\(([^()]+)\)$/.exec(name);
  if (from) return `${legible(from[1])} (de ${from[2]})`;

  const raw_ = words(name);
  let parts = raw_.flatMap((w) => word(w, raw_.length === 1).split(' '));
  if (!parts.length) return name;
  // En inglés lo principal va al final: "order date" → "fecha pedido" (y después "fecha de pedido").
  if (raw_.length === 2 && raw_.every((w) => ENGLISH.has(w.toLowerCase()) || w.toLowerCase() === 'id') && HEADS.has(word(raw_[1]))) parts = [...word(raw_[1]).split(' '), ...word(raw_[0]).split(' ')];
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
