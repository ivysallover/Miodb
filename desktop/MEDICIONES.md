# Cuánto acierta MIO

Medido con datos que el motor no vio. Para repetirlo: `cargo test --release --test <prueba> -- --nocapture` en `desktop/engine`.

## Valores raros (`valores_raros.rs`, `mercado_litoral.rs`)

| Planilla | Encuentra | De lo que marca, son errores |
|---|---|---|
| 16 planillas de ventas limpias (6.000 filas, inflación, productos caros y baratos) | — | marca 0 filas en todas |
| Ventas con 100 errores sembrados (×10, ×100, cantidad 500, cero, negativo, subtotal mal tipeado) | 100 de 100 | 100 % |
| La misma, sin subtotal (ninguna cuenta que revisar) | 85 de 85 | 100 % |
| Mercado Litoral (1,16 M filas, 18 CSV) | negativos 3.452/3.455, ceros 2.303/2.303, ×100 566/574 (564 dichos como tipeo), extremos 459/459 | 99,2 % |
| Ventas con un día de promoción (25 ventas con 75 a 100 veces la cantidad normal) | la promoción sale como «puede ser real», no como error | — |

Desde el 21/12/2026 las devoluciones (montos en negativo) se cuentan aparte, un total se compara por unidad si la planilla tiene la cantidad, y a la pantalla van las 40 filas que más cambian lo que se analiza (`raros_y_devoluciones.rs`):

| Planilla de un kiosco (8 productos) | Antes | Ahora |
|---|---|---|
| 3.000 ventas sin errores | marca 40 | marca 0 |
| 300 ventas, 4 % de devoluciones | marca las devoluciones como raras | 0 raras, las devoluciones aparte |
| 300 ventas con 6 totales ×100 y devoluciones | — | encuentra 6 de 6, sin falsos avisos |
| 1.000 filas y 300 columnas al azar | 15,9 % de las filas | 1 fila |

Mercado Litoral hay que volver a medirlo con este cambio.

Antes de noviembre de 2026 marcaba siempre entre 8 y 40 filas: 29 falsos avisos en una planilla limpia, y en la sembrada encontraba 54 de 100 con 69 % de acierto.

## MIO Predict (`mio_predict_real.rs`)

Ventas de Walmart (M5): 114 series sumadas (total, estados, tiendas, categorías, departamentos) y 200 productos sueltos.
Se esconde el final, se predice como en la app y se compara con lo que pasó. Error = WAPE (error sobre el total), mediana entre series.
«Para quien la usa» es el error si se sigue a MIO y, cuando MIO no predice, se repite lo último: la medida que importa.

| Caso | Para quien la usa (antes → ahora) | Predice | Error | Repetir lo último | Le gana a repetir | Lo real cae en la franja | Sesgo |
|---|---|---|---|---|---|---|---|
| Meses · sumadas | 6,6 → 6,9 % | 68 % | 6,4 % | 8,3 % | 85 % | 84 % | −2,0 % |
| Semanas · sumadas | 9,2 → 8,1 % | 89 % | 8,1 % | 8,0 % | 46 % | 82 % | −1,4 % |
| Días · sumadas | 10,5 → 10,8 % | 90 % | 10,4 % | 26,2 % | 95 % | 89 % | +0,4 % |
| Meses · productos | 50,4 → 48,1 % | 44 % | 48,3 % | 45,5 % | 45 % | 79 % | +8,2 % |
| Semanas · productos | 67,0 → 64,6 % | 68 % | 67,0 % | 65,4 % | 46 % | 80 % | −1,2 % |
| Días · productos | 100 → 100 % | 40 % | 90,6 % | 100 % | 62 % | 88 % | −3,2 % |

Qué cambió en noviembre de 2026 (`Rules::MIO` en `forecast.rs`; `Rules::PYTHON` es la de la web):
- Lo vendido se proyecta como **total por período** (antes, promedio por fila). Un precio, un porcentaje o un saldo se siguen promediando.
- El error es sobre el total: el MAPE se disparaba con períodos casi en cero y premiaba predecir cero.
- **Solo se muestra una predicción que le gana a lo obvio** (repetir lo último, el promedio o la temporada anterior); antes se aceptaba hasta un 25 % peor.
- También compite el promedio de los 3 mejores modelos.
- Con «Precaución», la pantalla dice que es solo una referencia y cuánto se equivocó; ya no dice «acertó N de cada 10» (era 100 menos el error).

Lo que dice:
- La franja es honesta: lo real cae adentro 8 a 9 de cada 10 veces. No tiene sesgo en lo sumado.
- Con semanas, los modelos apenas igualan a repetir la semana anterior: en ventas estables, lo obvio es difícil de mejorar.
- Con productos sueltos se equivoca alrededor del 50 %: va con «Precaución» o no se muestra.
- Mercado Litoral (por semana, total): erra 6,1 % contra 11,5 % de lo obvio.
- El ejemplo de la app tiene ventas que crecen en el año, bajan en julio y suben en noviembre y diciembre: MIO Predict erra 28 % por semana contra 32 % de lo obvio, y se muestra con «Precaución» (cada semana varía mucho).

### Probado y descartado: ganarle a lo obvio en los tramos (29/11/2026)

Idea (criterio «le gana de forma consistente»): mostrar la predicción solo si, además de errar menos en promedio,
le gana a lo obvio en 2 de los 3 tramos escondidos, o en los 3. Medido con M5:

| Caso | Para quien la usa: hoy → 2 de 3 → 3 de 3 | Predice: hoy → 2 de 3 → 3 de 3 |
|---|---|---|
| Meses · sumadas | 6,9 → 6,9 → 7,6 % | 68 → 64 → 24 % |
| Semanas · sumadas | 8,1 → 8,1 → 8,3 % | 89 → 85 → 39 % |
| Días · sumadas | 10,8 → 10,9 → 13,5 % | 90 → 86 → 53 % |
| Meses · productos | 48,1 → 46,2 → 45,9 % | 44 → 19 → 3 % |
| Semanas · productos | 64,6 → 63,3 → 59,6 % | 68 → 57 → 14 % |

No sirve: en las sumadas (lo que más se usa) no mejora o empeora, y deja de predecir mucho. Con semanas sigue
ganándole a lo obvio en la mitad de los casos: ganar en los tramos escondidos no anticipa ganar después, porque
las ventas semanales estables se comportan casi como una caminata al azar. Solo mejora un poco en productos
sueltos, a costa de callarse casi siempre, y ahí ya va con «Precaución».

## Qué pesa más y grupos: solo si hay algo (29/11/2026)

- **Qué pesa más** se mide antes con filas que el modelo no vio (entrenado sin 1 de cada 5 filas): si explica
  menos del 10 % de lo que se analiza (R² fuera de muestra < 0,1), se dice que ninguna columna lo explica en vez
  de ordenar ruido. Hace falta 50 filas para medirlo. En las 51 planillas de prueba, se deja de mostrar en una
  (R² −1,3: erraba más que el promedio).
- **Grupos**: con una silueta menor que 0,25 (Kaufman y Rousseeuw) se dice que no hay grupos claros en vez de
  inventarlos. Las columnas muy sesgadas (montos) se agrupan en escala logarítmica: con el ejemplo de la app,
  K-Means separaba 4 filas gigantes del resto (99,9 % y 0,1 %); ahora arma dos grupos de 55 % y 45 % (promedio
  79,6 mil y 13,3 mil). Un grupo con menos del 2 % de las filas no cuenta como grupo. Los nombres van por el
  promedio, de mayor a menor («Grupo estrella» es el más alto). En las 51 planillas de prueba no se pierde ninguno.
- **Series que suman**: una semana (o mes) en la punta a la que le falta un día queda afuera (antes, si tenía menos
  del 70 % de los días). Con el ejemplo de la app, la primera semana (5 días) hacía decir «subió +522 %»; ahora,
  +119 %. M5 da igual que antes.

### Probado y descartado: sacar de la predicción los vacíos completados (29/11/2026)

Un monto vacío se completa con la mediana y entra en la suma semanal. Sacarlo parecía más honesto, pero la fila
es una venta que pasó: en Mercado Litoral (`compras.cantidad_recibida`, 3,9 % vacíos), completar con la mediana
deja el total ≈ 0,6 % abajo y sacar las filas, ≈ 3,9 % abajo. Queda como está. En las ventas no hay montos vacíos.

## Abrir varias planillas juntas (07/12/2026)

`cargo run --profile ci --example varias_planillas -- <archivos>`: cuánto tarda cada etapa. Leer era lo que más tardaba: las planillas se leían de a una y cada Excel se leía dos veces (una para ver qué hoja tiene datos y otra para abrirla). Ahora se leen todas a la vez y cada Excel una sola vez. Medido en una máquina de 4 núcleos (con más núcleos, mejora más).

| Archivos | Leer (antes → ahora) | Unir + limpiar + perfilar | Analizar |
|---|---|---|---|
| 12 CSV de ventas (60.000 filas c/u, 28 MB) | 903 → 226 ms | ~400 ms | ~550 ms |
| 12 Excel de ventas (25.000 filas c/u, 11 MB) | 2.151 → 259 ms | ~170 ms | ~430 ms |
