import { describe, expect, it } from 'vitest';
import { legible } from '../../dashboard-ia/frontend/src/components/charts/columnNames';

describe('legible', () => {
  it('separa las palabras y devuelve los acentos', () => {
    expect(legible('precio_unitario')).toBe('Precio unitario');
    expect(legible('categoria')).toBe('Categoría');
    expect(legible('Región')).toBe('Región');
    expect(legible('telefono')).toBe('Teléfono');
    expect(legible('descripcin')).toBe('Descripción');
    expect(legible('montoTotal')).toBe('Monto total');
  });
  it('abre abreviaturas y arma los patrones de siempre', () => {
    expect(legible('id_cliente')).toBe('Código de cliente');
    expect(legible('cliente_id')).toBe('Código de cliente');
    expect(legible('id')).toBe('Código');
    expect(legible('fec_vta')).toBe('Fecha de venta');
    expect(legible('nro_pedido')).toBe('Número de pedido');
    expect(legible('cant_vendida')).toBe('Cantidad vendida');
    expect(legible('valor_us')).toBe('Valor US');
    expect(legible('sku')).toBe('SKU');
  });
  it('traduce el inglés frecuente', () => {
    expect(legible('amount')).toBe('Monto');
    expect(legible('customer_name')).toBe('Nombre de cliente');
    expect(legible('order_date')).toBe('Fecha de pedido');
    expect(legible('unitPrice')).toBe('Precio unitario');
    expect(legible('sales_amount')).toBe('Monto de ventas');
    expect(legible('total_sales')).toBe('Total de ventas');
    expect(legible('customer_id')).toBe('Código de cliente');
  });
  it('cubre logística, personas, finanzas y marketing', () => {
    expect(legible('hire_date')).toBe('Fecha de contratación');
    expect(legible('product_category')).toBe('Categoría de producto');
    expect(legible('shipping_cost')).toBe('Costo de envío');
    expect(legible('created_at')).toBe('Fecha de creación');
    expect(legible('zip_code')).toBe('Código postal');
    expect(legible('tax_rate')).toBe('Tasa de impuesto');
    expect(legible('employee_salary')).toBe('Sueldo de empleado');
    expect(legible('total_revenue')).toBe('Total de ingresos');
    expect(legible('campaign_name')).toBe('Nombre de campaña');
  });
  it('pone la tilde de -ción y -sión y abre las abreviaturas de comprobantes', () => {
    expect(legible('liquidacion')).toBe('Liquidación');
    expect(legible('conciliaciones')).toBe('Conciliaciones');
    expect(legible('fecha_emision')).toBe('Fecha de emisión');
    expect(legible('costo_envio')).toBe('Costo de envío');
    expect(legible('fecha_vto')).toBe('Fecha de vencimiento');
    expect(legible('nro_cpbte')).toBe('Número de comprobante');
    expect(legible('min')).toBe('Min');
  });
  it('dice de qué planilla vino una columna sumada al unir', () => {
    expect(legible('producto (productos)')).toBe('Producto (de productos)');
  });
  it('deja tranquilo lo que no conoce', () => {
    expect(legible('mtv_q3')).toBe('Mtv q3');
    expect(legible('f')).toBe('F');
    expect(legible('monto_2024')).toBe('Monto 2024');
  });
});
