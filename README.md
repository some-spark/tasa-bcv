# tasa-bcv

> **API pública de tasas de cambio oficiales del BCV (Banco Central de Venezuela)**

[tasa.json](https://raw.githubusercontent.com/some-spark/tasa-bcv/main/tasa.json) · [tasa_full.json](https://raw.githubusercontent.com/some-spark/tasa-bcv/main/tasa_full.json) · [tasa_historico.json](https://raw.githubusercontent.com/some-spark/tasa-bcv/main/tasa_historico.json) · [GitHub Actions](https://github.com/some-spark/tasa-bcv/actions)

---

## 📋 Descripción

Este repositorio publica las tasas de cambio oficiales del **Banco Central de Venezuela (BCV)** en formato JSON, actualizadas automáticamente mediante GitHub Actions. Los datos se obtienen directamente del portal oficial del BCV y se publican en `raw.githubusercontent.com` para consumo directo por aplicaciones, bots y servicios.

**No hay scraping en tiempo de ejecución** — las aplicaciones consumen archivos estáticos ya generados.

---

## 📦 Endpoints Disponibles

| Archivo | Descripción | Actualización |
|---------|-------------|---------------|
| [`tasa.json`](https://raw.githubusercontent.com/some-spark/tasa-bcv/main/tasa.json) | Tasas principales (USD, EUR) + fecha | ~16:30-18:00 VET (días hábiles) |
| [`tasa_full.json`](https://raw.githubusercontent.com/some-spark/tasa-bcv/main/tasa_full.json) | Todas las monedas del BCV | ~16:30-18:00 VET (días hábiles) |
| [`tasa_historico.json`](https://raw.githubusercontent.com/some-spark/tasa-bcv/main/tasa_historico.json) | Últimas 30 tasas USD/EUR | ~16:30-18:00 VET (días hábiles) |

### Formato `tasa.json`
```json
{
  "usd": 928.55,
  "eur": 1016.30,
  "fecha_valor": "2026-11-30",
  "fuente": "BCV",
  "scraped_at": "2026-11-29T23:03:18Z"
}
```

### Formato `tasa_full.json`
```json
{
  "fecha_valor": "2026-11-30",
  "fuente": "BCV",
  "scraped_at": "2026-11-29T23:03:18Z",
  "tasas": {
    "USD": 928.55,
    "EUR": 1016.30,
    "CNY": 127.45,
    "TRY": 26.89,
    "RUB": 9.12
  }
}
```

### Formato `tasa_historico.json`
```json
{
  "actualizado": "2026-11-30",
  "historial": [
    {"fecha": "2026-11-30", "usd": 928.55, "eur": 1016.30},
    {"fecha": "2026-11-29", "usd": 925.10, "eur": 1012.45},
    ...
  ]
}
```

---

## 🚀 Uso Rápido

### cURL
```bash
# Tasas principales
curl -s https://raw.githubusercontent.com/some-spark/tasa-bcv/main/tasa.json | jq .

# Todas las monedas
curl -s https://raw.githubusercontent.com/some-spark/tasa-bcv/main/tasa_full.json | jq .

# Histórico
curl -s https://raw.githubusercontent.com/some-spark/tasa-bcv/main/tasa_historico.json | jq .
```

### Python
```python
import requests

url = "https://raw.githubusercontent.com/some-spark/tasa-bcv/main/tasa.json"
data = requests.get(url, timeout=10).json()

print(f"USD: {data['usd']} Bs")
print(f"EUR: {data['eur']} Bs")
print(f"Fecha BCV: {data['fecha_valor']}")
```

### JavaScript / Node.js
```javascript
const response = await fetch('https://raw.githubusercontent.com/some-spark/tasa-bcv/main/tasa.json');
const data = await response.json();

console.log(`USD: ${data.usd} Bs`);
console.log(`EUR: ${data.eur} Bs`);
console.log(`Fecha BCV: ${data.fecha_valor}`);
```

### Bash (jq)
```bash
USD=$(curl -s https://raw.githubusercontent.com/some-spark/tasa-bcv/main/tasa.json | jq -r .usd)
EUR=$(curl -s https://raw.githubusercontent.com/some-spark/tasa-bcv/main/tasa.json | jq -r .eur)
echo "1 USD = $USD Bs"
echo "1 EUR = $EUR Bs"
```

---

## 🤖 Integraciones Conocidas

| Proyecto | Descripción | Uso |
|----------|-------------|-----|
| **canaima-telegram-bot** | Bot de Telegram para Canaima GNU/Linux | `/dolar`, watchdog diario, resúmenes quincenales |
| **ventas-bot** | Bot de ventas con comandos `/bcv`, `/watchdog-dolar` | Consumo directo + Supabase fallback |
| **cache_dolar.py** | Script de actualización de cache local | Cron cada 15 min en horas BCV |

> ¿Usas tasa-bcv en tu proyecto? ¡Abre un PR para agregarlo a la lista!

---

## ⚙️ Cómo Funciona

1. **GitHub Actions** corre `obtener_tasa_extendido.py` en schedule (días hábiles ~16:30 VET)
2. El script hace scraping del portal oficial del BCV
3. Genera/actualiza los 3 archivos JSON en el repo
4. `raw.githubusercontent.com` sirve los archivos estáticos con CDN global
5. Los consumidores leen directamente sin autenticación ni rate limits estrictos

### Workflow de GitHub Actions
```yaml
# .github/workflows/update-tasas.yml
schedule:
  - cron: '30 20 * * 1-5'  # 16:30 VET (UTC-4) = 20:30 UTC
```

---

## 📊 Horarios y Disponibilidad

- **Publicación BCV**: Días hábiles, entre 16:00 y 18:00 VET (UTC-4)
- **Actualización en este repo**: ~16:30 VET (30 min después de publicación típica)
- **Disponibilidad**: 24/7 vía CDN de GitHub (raw.githubusercontent.com)
- **Historial**: 30 días en `tasa_historico.json`

> ⚠️ Los fines de semana y feriados bancarios **no hay actualización**. La última tasa válida permanece publicada.

---

## 🛡️ Confiabilidad

- **Sin rate limits** prácticos para uso razonable (CDN estático)
- **HTTPS obligatorio** — siempre usar `https://raw.githubusercontent.com/...`
- **Caché local recomendado** — guarda copia y reintenta si falla la red
- **Fallback sugerido**: Combina con otras fuentes (ej. Monitor Dólar, DolarToday) para sistemas críticos

---

## 📝 Licencia

Datos: **Dominio público** (información oficial del BCV)  
Código: **MIT License** — ver [LICENSE](LICENSE)

---

## 🙋 Soporte

- **Issues**: [GitHub Issues](https://github.com/some-spark/tasa-bcv/issues)
- **Actualizaciones**: Revisa [Actions](https://github.com/some-spark/tasa-bcv/actions) para ver últimas ejecuciones
- **Contacto**: @some-spark en GitHub

---

## 📈 Estadísticas

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/some-spark/tasa-bcv/update-tasas.yml?label=update-tasas)
![Last Commit](https://img.shields.io/github/last-commit/some-spark/tasa-bcv/main)
![Repo Size](https://img.shields.io/github/repo-size/some-spark/tasa-bcv)

*Última actualización automática: ver [tasa.json](https://raw.githubusercontent.com/some-spark/tasa-bcv/main/tasa.json)*