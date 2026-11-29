#!/usr/bin/env python3
"""
obtener_tasa_extendido.py - Scraper BCV para USD + EUR + histórico append-only
Outputs: tasa.json (actual), tasa_historico.json (append-only 2 años), tasa_full.json (repo privado, sin límite)
Exit codes: 0 = éxito, 1 = error red/parseo/validación
"""

import sys
import json
import warnings
from pathlib import Path
from datetime import datetime, timezone, timedelta
from decimal import Decimal, ROUND_HALF_UP

import requests
from bs4 import BeautifulSoup
from urllib3.exceptions import InsecureRequestWarning

# Silenciar warning SSL de forma robusta (API pública urllib3)
warnings.simplefilter("ignore", InsecureRequestWarning)

BCV_URL = "https://www.bcv.org.ve/"
OUT_ACTUAL = Path("tasa.json")
OUT_HISTORICO = Path("tasa_historico.json")
OUT_FULL = Path("tasa_full.json")  # solo se usa si se pushea a repo privado

# Retención público: 2 años
RETENCION_DIAS = 730

MESES_ES = {
    'Enero': 1, 'Febrero': 2, 'Marzo': 3, 'Abril': 4, 'Mayo': 5, 'Junio': 6,
    'Julio': 7, 'Agosto': 8, 'Septiembre': 9, 'Octubre': 10, 'Noviembre': 11, 'Diciembre': 12
}


def log(msg: str):
    print(msg, flush=True)


def error_exit(msg: str, code: int = 1):
    log(f"❌ {msg}")
    sys.exit(code)


def fetch_bcv_html() -> str:
    # Headers completos como navegador real — BCV bloquea User-Agents simples
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
        "Accept-Language": "es-VE,es;q=0.9,en;q=0.8",
        "Accept-Encoding": "gzip, deflate, br",
        "Connection": "keep-alive",
        "Upgrade-Insecure-Requests": "1",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Sec-Fetch-User": "?1",
        "Cache-Control": "max-age=0",
    }
    try:
        resp = requests.get(BCV_URL, headers=headers, timeout=15, verify=False)
        resp.raise_for_status()
        return resp.text
    except requests.RequestException as e:
        error_exit(f"Error de red descargando BCV: {e}")


def extraer_tasa(html: str, moneda_id: str) -> float | None:
    """Extrae tasa de div#dolar o div#euro -> <strong class='strong-tb'> 919,8227 </strong>"""
    import re
    # Busca el bloque del id y luego el strong-tb dentro
    pattern = rf'id="{moneda_id}"[\s\S]*?<strong class="strong-tb">\s*([\d.,]+)\s*</strong>'
    match = re.search(pattern, html)
    if not match:
        return None
    # "919,82270000" -> Decimal -> quantize(0.01) -> float
    valor_str = match.group(1).replace('.', '').replace(',', '.')
    try:
        return float(Decimal(valor_str).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))
    except Exception:
        return None


def extraer_fecha_valor(html: str) -> str | None:
    """Extrae fecha valor del span[property='dc:date'] -> content='2026-11-29T00:00:00-04:00'"""
    soup = BeautifulSoup(html, "html.parser")
    span = soup.find('span', property='dc:date')
    if not span:
        return None
    content = span.get('content')
    if not content:
        return None
    # Tomar solo YYYY-MM-DD
    fecha_corta = content.split('T')[0]
    # Validar formato básico
    try:
        datetime.strptime(fecha_corta, '%Y-%m-%d')
        return fecha_corta
    except ValueError:
        return None


def cargar_json(path: Path, default):
    if path.exists():
        try:
            with open(path, 'r', encoding='utf-8') as f:
                return json.load(f)
        except json.JSONDecodeError:
            log(f"⚠️ {path} corrupto, reiniciando")
    return default


def guardar_atomico(path: Path, data):
    tmp = path.with_suffix('.tmp')
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    tmp.replace(path)


def main():
    log("🔍 Iniciando scraper BCV extendido...")

    # 1. Descargar y parsear
    html = fetch_bcv_html()

    usd = extraer_tasa(html, 'dolar')
    eur = extraer_tasa(html, 'euro')
    fecha = extraer_fecha_valor(html)
    ahora_utc = datetime.now(timezone.utc)
    scraped_at = ahora_utc.strftime("%Y-%m-%dT%H:%M:%SZ")  # ISO con Z

    # 2. Validaciones críticas
    if usd is None:
        error_exit("No se pudo extraer USD (¿cambió el HTML del BCV?)")
    if eur is None:
        error_exit("No se pudo extraer EUR (¿cambió el HTML del BCV?)")
    if fecha is None:
        error_exit("No se pudo extraer fecha valor (¿cambió el HTML del BCV?)")

    # Validar que fecha es hoy o ayer en VET (UTC-4) — tolerancia 1 día por hora de publicación
    hoy_vet = (ahora_utc - timedelta(hours=4)).date().isoformat()
    ayer_vet = (ahora_utc - timedelta(hours=28)).date().isoformat()
    if fecha not in (hoy_vet, ayer_vet):
        log(f"⚠️ Fecha BCV ({fecha}) no coincide con hoy/ayer VET ({hoy_vet}/{ayer_vet}) — continuando")

    # 3. Preparar registro actual
    actual = {
        "usd": usd,
        "eur": eur,
        "fecha_valor": fecha,
        "fuente": "BCV",
        "scraped_at": scraped_at,
        "version": 2
    }

    # 4. Leer tasa.json previo para evitar commit innecesario si no hay cambios reales
    previo = cargar_json(OUT_ACTUAL, {})
    datos_cambian = (
        previo.get('usd') != usd or
        previo.get('eur') != eur or
        previo.get('fecha_valor') != fecha
    )

    # 5. tasa.json (actual, público) — siempre se escribe para actualizar scraped_at
    guardar_atomico(OUT_ACTUAL, actual)
    log(f"✅ tasa.json: USD={usd} EUR={eur} Fecha={fecha} Scraped={scraped_at}")

    # 6. tasa_historico.json (append-only, público, retención 2 años)
    historico = cargar_json(OUT_HISTORICO, [])
    # Evitar duplicado por misma fecha_valor
    historico = [h for h in historico if h.get('fecha_valor') != fecha]
    historico.append({
        "fecha_valor": fecha,
        "usd": usd,
        "eur": eur,
        "scraped_at": scraped_at
    })
    # Retención 2 años
    corte = (ahora_utc - timedelta(days=RETENCION_DIAS)).date().isoformat()
    historico = [h for h in historico if h.get('fecha_valor', '') >= corte]
    historico.sort(key=lambda x: x['fecha_valor'])
    guardar_atomico(OUT_HISTORICO, historico)
    log(f"📚 tasa_historico.json: {len(historico)} registros (retención {RETENCION_DIAS} días)")

    # 7. tasa_full.json (repo privado, sin límite de retención)
    full = cargar_json(OUT_FULL, {"actual": {}, "historial": [], "metadata": {}})
    full["actual"] = actual
    full["historial"] = [h for h in full["historial"] if h.get('fecha_valor') != fecha]
    full["historial"].append({
        "fecha_valor": fecha,
        "usd": usd,
        "eur": eur,
        "scraped_at": scraped_at
    })
    full["historial"].sort(key=lambda x: x['fecha_valor'])
    full["metadata"] = {
        "ultima_actualizacion": scraped_at,
        "total_registros": len(full["historial"])
    }
    guardar_atomico(OUT_FULL, full)
    log(f"🗄️ tasa_full.json: {len(full['historial'])} registros totales")

    # 8. Outputs para GitHub Actions (stdout)
    print(f"usd={usd}")
    print(f"eur={eur}")
    print(f"fecha={fecha}")
    print(f"cambia={'true' if datos_cambian else 'false'}")

    # Exit code 0 = éxito
    sys.exit(0)


if __name__ == "__main__":
    main()