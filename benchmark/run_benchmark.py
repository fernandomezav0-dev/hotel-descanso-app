"""
Protocolo experimental automatizado APF2 (Hotel El Descanso Eterno)
Compara React 19.2.8 vs Angular 22.1.0 (diseño final Apple Liquid Glass)
cada uno contra su propio backend Express + MySQL 8.4.9 portable independiente:
  - React 19:   http://127.0.0.1:4173 -> API http://127.0.0.1:3001 (BD: hotel_descanso_react)
  - Angular 22: http://127.0.0.1:4200 -> API http://127.0.0.1:3002 (BD: hotel_descanso_angular)

Genera en esta carpeta:
  - benchmark-results.json (datos crudos y estadísticas completas)
  - BENCHMARK_REPORT.md    (tablas listas para la Sección 5 del informe APF2)
"""

import gzip
import json
import os
import statistics
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = Path(__file__).resolve().parent.parent

CANDIDATES = [
    r"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
]
BROWSER_EXE = next((c for c in CANDIDATES if os.path.exists(c)), None)
assert BROWSER_EXE, "No se encontró navegador Chromium (Brave/Edge/Chrome)."

APPS = {
    "React": {
        "url": "http://127.0.0.1:4173",
        "api": "http://127.0.0.1:3001",
        "session_key": "descanso-eterno-react-admin-v2",
    },
    "Angular": {
        "url": "http://127.0.0.1:4200",
        "api": "http://127.0.0.1:3002",
        "session_key": "descanso-eterno-angular-admin-v2",
    },
}


def post_json(api_base: str, path: str, data: dict | None = None):
    req = urllib.request.Request(
        f"{api_base}{path}",
        data=json.dumps(data or {}).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))


def get_json(api_base: str, path: str):
    with urllib.request.urlopen(f"{api_base}{path}", timeout=10) as r:
        return json.loads(r.read().decode("utf-8"))


def reset_all_dbs():
    for cfg in APPS.values():
        post_json(cfg["api"], "/api/benchmark/reset")


def seed_all_dbs(count: int):
    for cfg in APPS.values():
        post_json(cfg["api"], "/api/benchmark/seed", {"count": count})


def measure_dist_bundles(dist_dir: Path):
    js_raw = js_gz = css_raw = css_gz = 0
    files = []
    for p in dist_dir.rglob("*"):
        if p.is_file() and p.suffix in (".js", ".css"):
            raw = p.read_bytes()
            gz = gzip.compress(raw)
            files.append((p.name, len(raw), len(gz)))
            if p.suffix == ".js":
                js_raw += len(raw)
                js_gz += len(gz)
            else:
                css_raw += len(raw)
                css_gz += len(gz)
    return {
        "js_raw_kb": round(js_raw / 1024, 2),
        "js_gzip_kb": round(js_gz / 1024, 2),
        "css_raw_kb": round(css_raw / 1024, 2),
        "css_gzip_kb": round(css_gz / 1024, 2),
        "total_raw_kb": round((js_raw + css_raw) / 1024, 2),
        "total_gzip_kb": round((js_gz + css_gz) / 1024, 2),
        "chunks_count": len(files),
    }


def summarize(values):
    if not values:
        return {"n": 0, "mean": 0, "stdev": 0, "median": 0, "iqr": 0, "min": 0, "max": 0}
    s = sorted(values)
    n = len(s)
    med = statistics.median(s)
    q1 = s[n // 4]
    q3 = s[(3 * n) // 4]
    return {
        "n": n,
        "mean": round(statistics.mean(s), 2),
        "stdev": round(statistics.stdev(s), 2) if n > 1 else 0.0,
        "median": round(med, 2),
        "iqr": round(q3 - q1, 2),
        "min": round(s[0], 2),
        "max": round(s[-1], 2),
    }


def run_benchmarks(p, runs=10, volumes=(10, 100, 500)):
    print(f"=== BENCHMARK EXPERIMENTAL APF2 ({runs} repeticiones alternadas, volumenes {volumes}) ===")
    browser = p.chromium.launch(executable_path=BROWSER_EXE, headless=True)

    initial_load = {"React": [], "Angular": []}
    fcp_ms = {"React": [], "Angular": []}
    heap_mb = {"React": [], "Angular": []}
    ui_render_ms = {str(v): {"React": [], "Angular": []} for v in volumes}
    ui_filter_ms = {str(v): {"React": [], "Angular": []} for v in volumes}
    errors = {"React": 0, "Angular": 0}

    # 1. Carga inicial, FCP y memoria JS Heap
    reset_all_dbs()
    for i in range(runs):
        order = ["React", "Angular"] if i % 2 == 0 else ["Angular", "React"]
        for fw in order:
            ctx = browser.new_context(viewport={"width": 1440, "height": 900})
            page = ctx.new_page()
            page.on("pageerror", lambda _e, f=fw: errors.__setitem__(f, errors[f] + 1))
            page.on("console", lambda m, f=fw: errors.__setitem__(f, errors[f] + 1) if m.type == "error" else None)
            cdp = ctx.new_cdp_session(page)
            cdp.send("Performance.enable")

            t0 = time.perf_counter()
            page.goto(APPS[fw]["url"], wait_until="networkidle")
            wall_ms = (time.perf_counter() - t0) * 1000
            nav = page.evaluate("""() => {
              const e = performance.getEntriesByType('navigation')[0];
              const f = performance.getEntriesByName('first-contentful-paint')[0];
              return {
                loadEvent: e ? e.loadEventEnd : 0,
                fcp: f ? f.startTime : 0
              };
            }""")
            metrics = {m["name"]: m["value"] for m in cdp.send("Performance.getMetrics")["metrics"]}
            used_mb = metrics.get("JSHeapUsedSize", 0) / (1024 * 1024)
            initial_load[fw].append(nav["loadEvent"] if nav["loadEvent"] > 0 else wall_ms)
            if nav["fcp"] > 0:
                fcp_ms[fw].append(nav["fcp"])
            heap_mb[fw].append(used_mb)
            ctx.close()

    # 2. Volumen de registros en /reservas (10, 100, 500)
    for vol in volumes:
        print(f"  Probando volumen = {vol} registros en ambas BD independientes...")
        seed_all_dbs(vol)
        for i in range(runs):
            order = ["React", "Angular"] if i % 2 == 0 else ["Angular", "React"]
            for fw in order:
                ctx = browser.new_context(viewport={"width": 1440, "height": 900})
                page = ctx.new_page()
                page.on("pageerror", lambda _e, f=fw: errors.__setitem__(f, errors[f] + 1))
                page.on("console", lambda m, f=fw: errors.__setitem__(f, errors[f] + 1) if m.type == "error" else None)
                page.add_init_script(f"localStorage.setItem('{APPS[fw]['session_key']}', 'true');")

                t0 = time.perf_counter()
                page.goto(f"{APPS[fw]['url']}/reservas", wait_until="networkidle")
                page.locator("tbody tr").nth(min(vol - 1, 9)).wait_for(state="visible", timeout=15000)
                render_ms = (time.perf_counter() - t0) * 1000
                ui_render_ms[str(vol)][fw].append(render_ms)

                inp = page.locator("input[placeholder*='Buscar por huésped']")
                t_f0 = time.perf_counter()
                inp.fill("Carlos")
                page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
                filter_ms = (time.perf_counter() - t_f0) * 1000
                ui_filter_ms[str(vol)][fw].append(filter_ms)
                ctx.close()

    reset_all_dbs()
    browser.close()

    return {
        "runs": runs,
        "volumes": list(volumes),
        "runtime_errors": errors,
        "initial_load_ms": {fw: summarize(initial_load[fw]) for fw in APPS},
        "fcp_ms": {fw: summarize(fcp_ms[fw]) for fw in APPS},
        "heap_mb": {fw: summarize(heap_mb[fw]) for fw in APPS},
        "reservations_render_ms_by_volume": {
            str(v): {fw: summarize(ui_render_ms[str(v)][fw]) for fw in APPS} for v in volumes
        },
        "reservations_filter_ms_by_volume": {
            str(v): {fw: summarize(ui_filter_ms[str(v)][fw]) for fw in APPS} for v in volumes
        },
    }


def main():
    health_react = get_json(APPS["React"]["api"], "/api/health")
    health_angular = get_json(APPS["Angular"]["api"], "/api/health")

    react_dist = BASE / "HotelDescansoReact" / "dist"
    ang_dist = BASE / "hotel-descanso-angular" / "dist" / "hotel-descanso-angular" / "browser"
    if not ang_dist.exists():
        ang_dist = BASE / "hotel-descanso-angular" / "dist" / "hotel-descanso-angular"

    bundles = {
        "React": measure_dist_bundles(react_dist),
        "Angular": measure_dist_bundles(ang_dist),
    }

    with sync_playwright() as p:
        bench = run_benchmarks(p, runs=10, volumes=(10, 100, 500))

    results = {
        "environment": {
            "db_react": health_react,
            "db_angular": health_angular,
            "react_version": "19.2.8",
            "angular_version": "22.1.0",
            "node_version": "26.13.1",
            "browser": "Brave (Chromium)",
            "ui_version": "Apple Liquid Glass (Final)",
        },
        "bundles": bundles,
        "benchmarks": bench,
    }

    out_json = BASE / "benchmark" / "benchmark-results.json"
    out_json.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")

    b = results["benchmarks"]
    md = [
        "# Resultados Experimentales Finales — Hotel El Descanso Eterno (APF2)",
        "",
        f"- **Motor de base de datos:** `{health_react['engine']}` (`{health_react['version']}` portable en `127.0.0.1:3306`)",
        f"- **Arquitectura independiente:** React API `127.0.0.1:3001` (`{health_react['database']}`) vs Angular API `127.0.0.1:3002` (`{health_angular['database']}`)",
        "- **Frontends evaluados:** React `19.2.8` (Vite 8.3) vs Angular `22.1.0` (Signals + Lazy routes) — Diseño final **Apple Liquid Glass**",
        f"- **Protocolo:** `n = {b['runs']}` repeticiones alternadas por métrica y volumen (`10`, `100`, `500` registros) | Errores de consola/red: React `{b['runtime_errors']['React']}`, Angular `{b['runtime_errors']['Angular']}`",
        "",
        "## 1. Resumen de métricas principales (Sección 5)",
        "",
        "| Métrica | Framework | n | Media | Mediana | DE / IQR |",
        "| :--- | :--- | :---: | :---: | :---: | :---: |",
        f"| Carga inicial (ms) | Angular 22 | {b['initial_load_ms']['Angular']['n']} | {b['initial_load_ms']['Angular']['mean']} ms | {b['initial_load_ms']['Angular']['median']} ms | DE {b['initial_load_ms']['Angular']['stdev']} / IQR {b['initial_load_ms']['Angular']['iqr']} |",
        f"| Carga inicial (ms) | React 19 | {b['initial_load_ms']['React']['n']} | {b['initial_load_ms']['React']['mean']} ms | {b['initial_load_ms']['React']['median']} ms | DE {b['initial_load_ms']['React']['stdev']} / IQR {b['initial_load_ms']['React']['iqr']} |",
        f"| First Contentful Paint — FCP (ms) | Angular 22 | {b['fcp_ms']['Angular']['n']} | {b['fcp_ms']['Angular']['mean']} ms | {b['fcp_ms']['Angular']['median']} ms | DE {b['fcp_ms']['Angular']['stdev']} |",
        f"| First Contentful Paint — FCP (ms) | React 19 | {b['fcp_ms']['React']['n']} | {b['fcp_ms']['React']['mean']} ms | {b['fcp_ms']['React']['median']} ms | DE {b['fcp_ms']['React']['stdev']} |",
        f"| Memoria JS Heap (MB) | Angular 22 | {b['heap_mb']['Angular']['n']} | {b['heap_mb']['Angular']['mean']} MB | {b['heap_mb']['Angular']['median']} MB | DE {b['heap_mb']['Angular']['stdev']} |",
        f"| Memoria JS Heap (MB) | React 19 | {b['heap_mb']['React']['n']} | {b['heap_mb']['React']['mean']} MB | {b['heap_mb']['React']['median']} MB | DE {b['heap_mb']['React']['stdev']} |",
        f"| Bundle total (raw / gzip) | Angular 22 | 1 | {bundles['Angular']['total_raw_kb']} KB | {bundles['Angular']['total_gzip_kb']} KB gzip | {bundles['Angular']['chunks_count']} chunks |",
        f"| Bundle total (raw / gzip) | React 19 | 1 | {bundles['React']['total_raw_kb']} KB | {bundles['React']['total_gzip_kb']} KB gzip | {bundles['React']['chunks_count']} chunks |",
        "",
        "## 2. Comparación por volumen de registros (`/reservas`)",
        "",
        "| Volumen | Framework | Render listado (media ms) | Filtro en vivo (media ms) |",
        "| :---: | :--- | :---: | :---: |",
    ]
    for v in ["10", "100", "500"]:
        for fw in ["Angular", "React"]:
            r = b["reservations_render_ms_by_volume"][v][fw]
            f = b["reservations_filter_ms_by_volume"][v][fw]
            md.append(f"| {v} | {fw} | {r['mean']} ms (med {r['median']}) | {f['mean']} ms (med {f['median']}) |")

    out_md = BASE / "benchmark" / "BENCHMARK_REPORT.md"
    out_md.write_text("\n".join(md) + "\n", encoding="utf-8")
    print(f"\n[OK] Reportes finales guardados:\n  - {out_json}\n  - {out_md}")


if __name__ == "__main__":
    main()
