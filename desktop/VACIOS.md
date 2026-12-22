# Qué hace MIO con las celdas vacías

MIO completa una celda solo cuando el valor se puede saber con la misma planilla. Lo que no se puede saber queda vacío, y MIO dice cuántas celdas son y qué cuenta deja de lado. Cada celda completada queda anotada (`Report::filled_rows` e `imputed`) y aparece en la limpieza con cuántas fueron y cómo.

El código está en `engine/src/fill.rs` (lo que se deduce) y en el paso 11 de `engine/src/clean.rs` (lo que queda). Las pruebas, en `engine/tests/lo_que_encontro_la_revision.rs`.

## Por qué falta un dato

La teoría distingue tres casos (Rubin, 1976, explicado en van Buuren, sección 1.2):

- **Completamente al azar (MCAR):** el vacío no tiene que ver con nada. Un cajero se olvidó de anotar.
- **Al azar dado lo que se ve (MAR):** el vacío depende de otras columnas. Una sucursal carga peor que otra.
- **No al azar (MNAR):** el vacío depende del valor que falta. Las ventas chicas no se anotan.

En una planilla no hay forma de saber cuál de los tres es. Rellenar con un promedio o con el valor más común solo sale bien en el primer caso, y aun así achica la variación y cambia las relaciones entre columnas (van Buuren, 1.3.3). Por eso MIO no apuesta: completa lo que la planilla deja deducir y deja el resto a la vista.

## Qué se borra

- Una fila sin ningún dato, y una columna sin ningún dato.
- Las filas de total o subtotal: sumarlas contaría todo dos veces.
- Las filas repetidas exactas, solo si hay una columna que identifica cada fila (ticket, factura, id). Sin ella pueden ser dos ventas iguales.

Nunca se borra una fila porque le falte un dato. Borrar filas solo no sesga los números si el vacío es completamente al azar (van Buuren, 1.3.1), y además saca esa venta de las cantidades y de las otras columnas, que sí tienen dato. Tampoco se borra una columna con datos aunque esté casi vacía: su vacío puede querer decir algo (sin promoción). Desde el 30 % vacío, la vista general lo avisa.

## Qué se completa

En este orden, del más seguro al menos seguro:

1. **Una cuenta que la planilla cumple.** Si en el 95 % de las filas `subtotal` = `cantidad` × `precio` menos el descuento, un subtotal vacío se calcula y un precio vacío se despeja. Es un cálculo, no una estimación. Los institutos de estadística llaman a esto imputación deductiva o lógica y la ponen primero (Estadística de Canadá; Estadística de Países Bajos).
2. **Un valor que otra columna fija.** Si cada `sku` tiene una sola marca en el 98 % de las filas, la marca vacía de un sku es la de ese sku.
3. **La mediana del mismo grupo en el mismo mes**, solo si se comprueba: se esconden valores conocidos y la mediana de su grupo tiene que quedar a menos del 10 % del real en el 80 % de los casos y acertar al menos 20 puntos más que la mediana de toda la columna. El precio de un producto en un mes casi siempre pasa; un monto de ticket casi nunca. La limpieza dice cuánto acierta.
4. **Un descuento vacío pasa a 0** si la columna no tiene ningún 0 escrito: en esa planilla, sin descuento se anota dejando la celda vacía. Un 0 no cambia ningún total.
5. **Una categoría vacía pasa a "Sin dato".** Queda como un grupo más, así las ventas por zona suman el total y se ve cuánto no tiene zona. El valor más común inventaba datos (un comentario que nadie escribió en 301 filas) y engordaba a la categoría más grande. Es la estrategia de valor constante de scikit-learn. "Sin dato" cuenta como vacío en la calidad, y si la planilla exportada se vuelve a abrir, vuelve a leerse como vacío.
6. **Una fecha vacía entre dos filas del mismo día**, con las filas en orden de fecha, es ese día. Antes se copiaba la fecha de la fila anterior siempre (LOCF), que van Buuren desaconseja salvo cuando el valor se sabe con certeza (1.3.6). Entre dos días distintos podría ser cualquiera de los del medio, así que queda vacía.

## Qué queda vacío

- **Montos, cantidades y precios** que nada de lo anterior resuelve. Con la mediana, una planilla con 1 de cada 5 montos vacíos mostraba un total 14,6 % más alto que el real. Los totales y promedios se calculan con las filas que tienen valor, y la vista general lo dice: "«total» está vacía en 200 de 1000 filas: los totales y promedios son de las 800 que tienen valor."
- **Fechas** entre dos días distintos o con las filas fuera de orden.
- **Texto libre e identificadores:** quedan en blanco.

## Dentro de los cálculos

Algunos modelos no aceptan vacíos. Ahí se completa con la mediana solo para que el modelo corra, sin tocar la planilla ni los totales:

- **Qué pesa en el resultado** (`drivers.rs`): las filas sin valor en la columna que se analiza no entran; las variables vacías se completan con su mediana. Completar la columna que se analiza solo agregaba filas inventadas al modelo.
- **Valores raros** (`anomalies.rs`): las variables vacías se completan con su mediana.
- **Pronóstico** (`sheet.rs`, `forecaster.rs`): cada fila es una venta que pasó, así que un monto vacío entra en la suma del período con la mediana. Se midió el 29/11/2026 (ver `MEDICIONES.md`): con 3,9 % de vacíos, completar deja el total 0,6 % abajo y sacar las filas, 3,9 % abajo. Hyndman y Athanasopoulos piden pensar si el vacío dice algo del período (un feriado, el local cerrado) antes de completarlo.

## La calidad

La nota de calidad resta por lo que sigue sin saberse después de limpiar: las celdas vacías y las que dicen "Sin dato". Lo deducido (una cuenta, un valor fijado, un descuento sin escribir, una fecha del mismo día) y lo estimado y comprobado del punto 3 cuentan como dato. La cuenta es la de siempre: el promedio del porcentaje vacío de cada columna, por 1,5, hasta 30 puntos. Antes la nota no veía los vacíos que se rellenaban con la mediana o el valor más común, así que daba más alto de lo que era.

## Fuentes

- Stef van Buuren, *Flexible Imputation of Missing Data*, 2.ª ed., 2018, libre en https://stefvanbuuren.name/fimd/. Secciones 1.2 (MCAR, MAR, MNAR), 1.3 (borrar filas, media, regresión, LOCF, indicador) y 6.4 (variables que salen de otras).
- Yiran Dong y Chao-Ying Joanne Peng, "Principled missing data methods for researchers", *SpringerPlus* 2, 222, 2013, https://pmc.ncbi.nlm.nih.gov/articles/PMC3701793. No hay un porcentaje de vacíos aceptado: importa más por qué faltan.
- Estadística de Canadá, *Quality Guidelines*, "Imputation", https://www150.statcan.gc.ca/n1/pub/12-539-x/2009001/imputation-eng.htm. Imputación lógica primero, marcar lo imputado, decir el método y cuánto pesa en los totales.
- Hoogland, van der Loo, Pannekoek y Scholtus, *Data editing: Detection and correction of errors*, Estadística de Países Bajos (CBS), 2011, https://www.cbs.nl/-/media/_pdf/2017/13/annex%2038%20%20data%20editing.pdf. Corrección deductiva antes que estimar.
- Rob J. Hyndman y George Athanasopoulos, *Forecasting: Principles and Practice*, 2.ª ed., sección 12.9, https://otexts.com/fpp2/practical.html. Vacíos en series de tiempo.
- scikit-learn, "Imputation of missing values", https://scikit-learn.org/dev/modules/impute.html. Valor constante para categorías, marcar lo imputado, modelos de árboles que aceptan vacíos.
