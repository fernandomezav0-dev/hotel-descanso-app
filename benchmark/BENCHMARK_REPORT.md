# Resultados Experimentales Finales — Hotel El Descanso Eterno (APF2)

- **Motor de base de datos:** `MySQL 8.4` (`8.4.9` portable en `127.0.0.1:3306`)
- **Arquitectura independiente:** React API `127.0.0.1:3001` (`hotel_descanso_react`) vs Angular API `127.0.0.1:3002` (`hotel_descanso_angular`)
- **Frontends evaluados:** React `19.2.8` (Vite 8.3) vs Angular `22.1.0` (Signals + Lazy routes) — Diseño final **Apple Liquid Glass**
- **Protocolo:** `n = 10` repeticiones alternadas por métrica y volumen (`10`, `100`, `500` registros) | Errores de consola/red: React `0`, Angular `0`

## 1. Resumen de métricas principales (Sección 5)

| Métrica | Framework | n | Media | Mediana | DE / IQR |
| :--- | :--- | :---: | :---: | :---: | :---: |
| Carga inicial (ms) | Angular 22 | 10 | 401.47 ms | 389.4 ms | DE 25.98 / IQR 42.7 |
| Carga inicial (ms) | React 19 | 10 | 207.45 ms | 199.05 ms | DE 28.41 / IQR 21.8 |
| First Contentful Paint — FCP (ms) | Angular 22 | 10 | 344 ms | 310.0 ms | DE 86.1 |
| First Contentful Paint — FCP (ms) | React 19 | 9 | 244.44 ms | 244 ms | DE 14.34 |
| Memoria JS Heap (MB) | Angular 22 | 10 | 4.67 MB | 4.67 MB | DE 0.01 |
| Memoria JS Heap (MB) | React 19 | 10 | 3.25 MB | 3.25 MB | DE 0.0 |
| Bundle total (raw / gzip) | Angular 22 | 1 | 533.41 KB | 131.54 KB gzip | 12 chunks |
| Bundle total (raw / gzip) | React 19 | 1 | 375.5 KB | 114.19 KB gzip | 11 chunks |

## 2. Comparación por volumen de registros (`/reservas`)

| Volumen | Framework | Render listado (media ms) | Filtro en vivo (media ms) |
| :---: | :--- | :---: | :---: |
| 10 | Angular | 809.38 ms (med 807.21) | 29.44 ms (med 29.38) |
| 10 | React | 993.55 ms (med 987.57) | 34.54 ms (med 35.03) |
| 100 | Angular | 883.86 ms (med 885.87) | 44.36 ms (med 45.58) |
| 100 | React | 996.15 ms (med 992.51) | 47.52 ms (med 47.09) |
| 500 | Angular | 1011.71 ms (med 994.53) | 71.48 ms (med 61.05) |
| 500 | React | 1225.47 ms (med 1195.55) | 85.58 ms (med 82.08) |
