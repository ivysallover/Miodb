export const neoBrutalistTheme = {
  // Paleta accesible neo-brutalista compatible con daltonismo (protanopia, deuteranopia, tritanopia)
  // con alto contraste de luminosidad y bordes definidos
  color: [
    '#2e6b3a', // Verde
    '#7a6fbf', // Jacarandá
    '#db7192', // Lapacho
    '#6bc0e6', // Cielo
    '#f3d030', // Sol
    '#c8372d', // Ceibo
    '#1b1f1a'  // Tinta
  ],
  backgroundColor: 'transparent',
  textStyle: {
    fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
    fontWeight: 600,
    color: '#111111'
  },
  title: {
    textStyle: {
      color: '#111111',
      fontWeight: 900
    },
    subtextStyle: {
      color: '#666666',
      fontWeight: 600
    }
  },
  line: {
    itemStyle: { borderWidth: 3 },
    lineStyle: { width: 3 },
    symbolSize: 6,
    symbol: 'circle',
    smooth: false
  },
  bar: {
    itemStyle: {
      barBorderWidth: 0
    }
  },
  pie: {
    itemStyle: {
      borderWidth: 3,
      borderColor: '#ffffff'
    }
  },
  scatter: {
    itemStyle: {
      borderWidth: 1,
      borderColor: '#ffffff'
    }
  },
  categoryAxis: {
    axisLine: {
      show: true,
      lineStyle: { color: 'rgba(27,31,26,0.18)', width: 1 }
    },
    axisTick: {
      show: true,
      lineStyle: { color: 'rgba(27,31,26,0.18)', width: 1 }
    },
    axisLabel: {
      show: true,
      color: '#111111',
      fontWeight: 'bold'
    },
    splitLine: {
      show: false
    }
  },
  valueAxis: {
    axisLine: {
      show: true,
      lineStyle: { color: 'rgba(27,31,26,0.18)', width: 1 }
    },
    axisTick: {
      show: true,
      lineStyle: { color: 'rgba(27,31,26,0.18)', width: 1 }
    },
    axisLabel: {
      show: true,
      color: '#111111',
      fontWeight: 'bold'
    },
    splitLine: {
      show: true,
      lineStyle: { color: 'rgba(27,31,26,0.07)', width: 1 }
    }
  },
  logAxis: {
    axisLine: { show: true, lineStyle: { color: 'rgba(27,31,26,0.18)', width: 1 } },
    axisTick: { show: true, lineStyle: { color: 'rgba(27,31,26,0.18)', width: 1 } },
    axisLabel: { show: true, color: '#111111', fontWeight: 'bold' },
    splitLine: { show: true, lineStyle: { color: 'rgba(27,31,26,0.07)', width: 1 } }
  },
  timeAxis: {
    axisLine: { show: true, lineStyle: { color: 'rgba(27,31,26,0.18)', width: 1 } },
    axisTick: { show: true, lineStyle: { color: 'rgba(27,31,26,0.18)', width: 1 } },
    axisLabel: { show: true, color: '#111111', fontWeight: 'bold' },
    splitLine: { show: false }
  },
  tooltip: {
    backgroundColor: '#161c16',
    borderColor: '#161c16',
    textStyle: { color: '#ffffff', fontWeight: 600 },
    padding: [10, 14],
    borderRadius: 12
  }
};
