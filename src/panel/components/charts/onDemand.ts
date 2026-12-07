import { createContext } from 'react';

/**
 * Con `true` (la app de escritorio y un análisis compartido), cada gráfico se arma recién cuando está
 * por entrar en pantalla y después queda: abrir un resultado con muchos gráficos no los dibuja todos de
 * golpe. La web lo deja apagado porque su informe captura todos los gráficos de la página (`captureAll`).
 * Va en un archivo aparte para que usarlo no traiga ECharts a la primera carga.
 */
export const ChartsOnDemand = createContext(false);
