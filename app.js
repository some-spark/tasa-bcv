// ============================================================
// APP.JS - Lista de Precios PWA
// ============================================================

// --- CONFIGURACIÓN ---
const CONFIG = {
  TASA_URL: 'https://raw.githubusercontent.com/some-spark/tasa-bcv/main/tasa.json',
  STORAGE_KEYS: {
    CATALOGO: 'catalogo_productos',
    CARRITO: 'carrito_actual',
    TASA: 'tasa_bcv_cache'
  },
  HORA_PUBLICACION_BCV: 16, // 4 PM VET (hora 16 en zona America/Caracas)
  INTERVALO_REINTENTO_HORA_BCV: 5 * 60 * 1000 // 5 min
};

// --- ESTADO GLOBAL ---
let estado = {
  tasa: null,           // { tasa, fechaValor, actualizado, fuente }
  catalogo: [],         // [{ id, nombre, precioUSD, creado }]
  carrito: [],          // [{ productoId, cantidad }]
  panelActivo: 'catalogo', // 'catalogo' | 'carrito'
  intervaloHoraBCV: null
};

// --- ELEMENTOS DOM ---
const els = {
  // Header
  tasaValor: document.getElementById('tasaValor'),
  tasaFecha: document.getElementById('tasaFecha'),
  btnActualizarTasa: document.getElementById('btnActualizarTasa'),

  // Tabs
  tabCatalogo: document.getElementById('tabCatalogo'),
  tabCarrito: document.getElementById('tabCarrito'),
  badgeCarrito: document.getElementById('badgeCarrito'),
  panelCatalogo: document.getElementById('panelCatalogo'),
  panelCarrito: document.getElementById('panelCarrito'),

  // Catálogo
  listaCatalogo: document.getElementById('listaCatalogo'),
  btnAñadirProducto: document.getElementById('btnAñadirProducto'),

  // Carrito
  listaCarrito: document.getElementById('listaCarrito'),
  carritoVacio: document.getElementById('carritoVacio'),
  carritoTotales: document.getElementById('carritoTotales'),
  carritoAcciones: document.getElementById('carritoAcciones'),
  totalUSD: document.getElementById('totalUSD'),
  totalVES: document.getElementById('totalVES'),
  btnVaciarCarrito: document.getElementById('btnVaciarCarrito'),
  btnCobrar: document.getElementById('btnCobrar'),

  // Modal
  modalProducto: document.getElementById('modalProducto'),
  modalTitulo: document.getElementById('modalTitulo'),
  modalProductoId: document.getElementById('modalProductoId'),
  modalNombre: document.getElementById('modalNombre'),
  modalPrecio: document.getElementById('modalPrecio'),
  btnGuardarProducto: document.getElementById('btnGuardarProducto')
};

// ============================================================
// INICIALIZACIÓN
// ============================================================
document.addEventListener('DOMContentLoaded', async () => {
  // 1. Cargar datos persistidos
  cargarDesdeStorage();

  // 2. Cargar tasa (cache + red)
  await cargarTasa();

  // 3. Render inicial
  renderTodo();

  // 4. Event listeners
  vincularEventos();

  // 5. Actualización automática de tasa
  configurarActualizacionAutomatica();

  // 6. Service Worker ya registrado en HTML inline
});

function cargarDesdeStorage() {
  try {
    const cat = localStorage.getItem(CONFIG.STORAGE_KEYS.CATALOGO);
    if (cat) estado.catalogo = JSON.parse(cat);

    const car = localStorage.getItem(CONFIG.STORAGE_KEYS.CARRITO);
    if (car) estado.carrito = JSON.parse(car);

    const tasaCache = localStorage.getItem(CONFIG.STORAGE_KEYS.TASA);
    if (tasaCache) {
      const parsed = JSON.parse(tasaCache);
      // Validar estructura mínima
      if (parsed.tasa && parsed.fechaValor) estado.tasa = parsed;
    }
  } catch (e) {
    console.warn('Error leyendo localStorage:', e);
  }
}

function guardarEnStorage() {
  try {
    localStorage.setItem(CONFIG.STORAGE_KEYS.CATALOGO, JSON.stringify(estado.catalogo));
    localStorage.setItem(CONFIG.STORAGE_KEYS.CARRITO, JSON.stringify(estado.carrito));
    if (estado.tasa) localStorage.setItem(CONFIG.STORAGE_KEYS.TASA, JSON.stringify(estado.tasa));
  } catch (e) {
    console.error('Error guardando en localStorage:', e);
  }
}

// ============================================================
// TASA BCV
// ============================================================
async function cargarTasa(forzar = false) {
  // Si no forzar y ya tenemos tasa en memoria, no hacer nada (evita parpadeo)
  if (!forzar && estado.tasa) return;

  try {
    const resp = await fetch(CONFIG.TASA_URL, { cache: 'no-store' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

    const data = await resp.json();

    // Validar estructura esperada
    if (!data.tasa || !data.fecha_valor) throw new Error('Formato inválido');

    estado.tasa = {
      tasa: Number(data.tasa),
      fechaValor: data.fecha_valor,
      actualizado: data.actualizado || new Date().toISOString(),
      fuente: 'BCV'
    };

    guardarEnStorage();
    actualizarHeaderTasa();
    renderCarrito(); // Recalcular totales VES
    console.log('Tasa actualizada:', estado.tasa);
  } catch (err) {
    console.warn('No se pudo obtener tasa fresca:', err.message);

    // Si no teníamos nada en memoria, intentar usar cache
    if (!estado.tasa) {
      const cache = localStorage.getItem(CONFIG.STORAGE_KEYS.TASA);
      if (cache) {
        try {
          estado.tasa = JSON.parse(cache);
          actualizarHeaderTasa(true); // true = modo offline
          renderCarrito();
        } catch (e) {
          console.error('Cache de tasa corrupto');
        }
      }
    }
  }
}

function actualizarHeaderTasa(offline = false) {
  if (!estado.tasa) {
    els.tasaValor.textContent = '\u2014';
    els.tasaFecha.textContent = '';
    return;
  }

  const tasaFormateada = formatearNumero(estado.tasa.tasa, 2);
  els.tasaValor.textContent = `${tasaFormateada} Bs`;

  // Fecha de valor (la que dice BCV)
  const fechaValor = formatearFechaCorta(estado.tasa.fechaValor);

  // Cuándo la bajamos nosotros
  let actualizadoTexto = '';
  if (estado.tasa.actualizado) {
    const fechaAct = new Date(estado.tasa.actualizado);
    actualizadoTexto = ` \u00b7 actualizada ${formatearHoraLocal(fechaAct)}`;
  }

  els.tasaFecha.textContent = `${fechaValor}${actualizadoTexto}${offline ? ' (offline)' : ''}`;
}

// ============================================================
// FORMATEO
// ============================================================
function formatearNumero(num, decimales = 2) {
  if (num === null || num === undefined || isNaN(num)) return '\u2014';
  return Number(num).toLocaleString('es-VE', {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales
  });
}

function formatearMonedaUSD(num) {
  return `$${formatearNumero(num, 2)}`;
}

function formatearMonedaVES(num) {
  return `${formatearNumero(num, 2)} Bs`;
}

function formatearFechaCorta(isoFecha) {
  // isoFecha: "2026-11-20"
  const [y, m, d] = isoFecha.split('-');
  return `${d}/${m}/${y}`;
}

function formatearHoraLocal(fecha) {
  return fecha.toLocaleTimeString('es-VE', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'America/Caracas'
  });
}

// ============================================================
// TABS
// ============================================================
function cambiarTab(tab) {
  estado.panelActivo = tab;

  if (tab === 'catalogo') {
    els.tabCatalogo.setAttribute('aria-selected', 'true');
    els.tabCarrito.setAttribute('aria-selected', 'false');
    els.panelCatalogo.classList.remove('oculto');
    els.panelCarrito.classList.add('oculto');
  } else {
    els.tabCatalogo.setAttribute('aria-selected', 'false');
    els.tabCarrito.setAttribute('aria-selected', 'true');
    els.panelCatalogo.classList.add('oculto');
    els.panelCarrito.classList.remove('oculto');
  }
}

function actualizarBadgeCarrito() {
  const totalItems = estado.carrito.reduce((sum, item) => sum + item.cantidad, 0);
  if (totalItems > 0) {
    els.badgeCarrito.textContent = totalItems > 99 ? '99+' : totalItems;
    els.badgeCarrito.hidden = false;
  } else {
    els.badgeCarrito.hidden = true;
  }
}

// ============================================================
// CATÁLOGO
// ============================================================
function renderCatalogo() {
  els.listaCatalogo.innerHTML = '';

  if (estado.catalogo.length === 0) {
    const li = document.createElement('li');
    li.style.cssText = 'text-align:center;color:var(--color-texto-secundario);padding:var(--espacio-6);';
    li.textContent = 'Catálogo vacío. Toca + para añadir productos.';
    els.listaCatalogo.appendChild(li);
    return;
  }

  estado.catalogo.forEach(prod => {
    const li = document.createElement('li');
    li.className = 'producto-item';
    li.dataset.id = prod.id;
    li.innerHTML = `
      <div class="producto-info">
        <div class="producto-nombre">${escapeHtml(prod.nombre)}</div>
      </div>
      <div class="producto-precio">${formatearMonedaUSD(prod.precioUSD)}</div>
      <button class="btn-editar" aria-label="Editar producto" data-id="${prod.id}">✎</button>
    `;
    // Click en el item (no en botón editar) → añadir al carrito
    li.addEventListener('click', (e) => {
      if (!e.target.classList.contains('btn-editar')) {
        añadirAlCarrito(prod.id);
      }
    });
    // Botón editar → abrir modal con datos
    li.querySelector('.btn-editar').addEventListener('click', (e) => {
      e.stopPropagation();
      abrirModalProducto(prod);
    });
    els.listaCatalogo.appendChild(li);
  });
}

function escapeHtml(str) {
  return str.replace(/[&<>"]'/g, c => {
    switch (c) {
      case '&': return '&';
      case '<': return '<';
      case '>': return '>';
      case '"': return '"';
      case "'": return '&apos;';
    }
  });
}

function abrirModalProducto(producto = null) {
  if (producto) {
    els.modalTitulo.textContent = 'Editar producto';
    els.modalProductoId.value = producto.id;
    els.modalNombre.value = producto.nombre;
    els.modalPrecio.value = producto.precioUSD;
  } else {
    els.modalTitulo.textContent = 'Añadir producto';
    els.modalProductoId.value = '';
    els.modalNombre.value = '';
    els.modalPrecio.value = '';
  }
  els.modalProducto.showModal();
  els.modalNombre.focus();
}

function cerrarModalProducto() {
  els.modalProducto.close();
}

function guardarProductoDesdeModal() {
  const id = els.modalProductoId.value ? parseInt(els.modalProductoId.value, 10) : null;
  const nombre = els.modalNombre.value.trim();
  const precioUSD = parseFloat(els.modalPrecio.value);

  if (!nombre || isNaN(precioUSD) || precioUSD < 0) return;

  if (id) {
    // Editar
    const idx = estado.catalogo.findIndex(p => p.id === id);
    if (idx !== -1) {
      estado.catalogo[idx].nombre = nombre;
      estado.catalogo[idx].precioUSD = precioUSD;
    }
  } else {
    // Nuevo
    const nuevoId = estado.catalogo.length > 0
      ? Math.max(...estado.catalogo.map(p => p.id)) + 1
      : 1;
    estado.catalogo.push({
      id: nuevoId,
      nombre,
      precioUSD,
      creado: new Date().toISOString()
    });
  }

  guardarEnStorage();
  renderCatalogo();
  cerrarModalProducto();
}

function eliminarProducto(id) {
  if (!confirm('¿Eliminar este producto del catálogo?')) return;
  estado.catalogo = estado.catalogo.filter(p => p.id !== id);
  // También quitar del carrito si estaba
  estado.carrito = estado.carrito.filter(item => item.productoId !== id);
  guardarEnStorage();
  renderCatalogo();
  renderCarrito();
}

// ============================================================
// CARRITO
// ============================================================
function añadirAlCarrito(productoId) {
  const producto = estado.catalogo.find(p => p.id === productoId);
  if (!producto) return;

  const itemExistente = estado.carrito.find(item => item.productoId === productoId);
  if (itemExistente) {
    itemExistente.cantidad += 1;
  } else {
    estado.carrito.push({ productoId, cantidad: 1 });
  }

  guardarEnStorage();
  renderCarrito();
  actualizarBadgeCarrito();
  cambiarTab('carrito'); // Cambiar a pestaña carrito automáticamente
}

function renderCarrito() {
  els.listaCarrito.innerHTML = '';

  if (estado.carrito.length === 0) {
    els.carritoVacio.classList.remove('oculto');
    els.carritoTotales.classList.add('oculto');
    els.carritoAcciones.classList.add('oculto');
    els.totalUSD.textContent = formatearMonedaUSD(0);
    els.totalVES.textContent = formatearMonedaVES(0);
    return;
  }

  els.carritoVacio.classList.add('oculto');
  els.carritoTotales.classList.remove('oculto');
  els.carritoAcciones.classList.remove('oculto');

  let totalUSD = 0;
  let totalVES = 0;

  estado.carrito.forEach(item => {
    const producto = estado.catalogo.find(p => p.id === item.productoId);
    if (!producto) return; // Producto borrado del catálogo

    const subtotalUSD = producto.precioUSD * item.cantidad;
    const subtotalVES = estado.tasa ? subtotalUSD * estado.tasa.tasa : 0;

    totalUSD += subtotalUSD;
    totalVES += subtotalVES;

    const li = document.createElement('li');
    li.className = 'carrito-item';
    li.dataset.id = item.productoId;
    li.innerHTML = `
      <div class="carrito-item-info">
        <div class="carrito-item-nombre">${escapeHtml(producto.nombre)}</div>
        <div class="carrito-item-precios">
          <span class="carrito-item-precio-usd">${formatearMonedaUSD(producto.precioUSD)} c/u</span>
          ${estado.tasa ? `<span class="carrito-item-precio-ves">${formatearMonedaVES(producto.precioUSD * estado.tasa.tasa)} c/u</span>` : ''}
        </div>
      </div>
      <div class="carrito-item-cantidad">
        <button class="btn-cantidad-menos" aria-label="Disminuir">−</button>
        <span>${item.cantidad}</span>
        <button class="btn-cantidad-mas" aria-label="Aumentar">+</button>
      </div>
      <div class="carrito-item-subtotales">
        <div class="carrito-item-subtotal-usd">${formatearMonedaUSD(subtotalUSD)}</div>
        ${estado.tasa ? `<div class="carrito-item-subtotal-ves">${formatearMonedaVES(subtotalVES)}</div>` : ''}
      </div>
      <button class="carrito-item-eliminar" aria-label="Eliminar">🗑</button>
    `;

    // Eventos botones cantidad
    li.querySelector('.btn-cantidad-menos').addEventListener('click', (e) => {
      e.stopPropagation();
      cambiarCantidad(item.productoId, item.cantidad - 1);
    });
    li.querySelector('.btn-cantidad-mas').addEventListener('click', (e) => {
      e.stopPropagation();
      cambiarCantidad(item.productoId, item.cantidad + 1);
    });
    li.querySelector('.carrito-item-eliminar').addEventListener('click', (e) => {
      e.stopPropagation();
      eliminarDelCarrito(item.productoId);
    });

    els.listaCarrito.appendChild(li);
  });

  els.totalUSD.textContent = formatearMonedaUSD(totalUSD);
  els.totalVES.textContent = estado.tasa ? formatearMonedaVES(totalVES) : '\u2014';
}

function cambiarCantidad(productoId, nuevaCantidad) {
  if (nuevaCantidad <= 0) {
    eliminarDelCarrito(productoId);
    return;
  }
  const item = estado.carrito.find(i => i.productoId === productoId);
  if (item) {
    item.cantidad = nuevaCantidad;
    guardarEnStorage();
    renderCarrito();
    actualizarBadgeCarrito();
  }
}

function eliminarDelCarrito(productoId) {
  estado.carrito = estado.carrito.filter(item => item.productoId !== productoId);
  guardarEnStorage();
  renderCarrito();
  actualizarBadgeCarrito();
}

function vaciarCarrito() {
  if (estado.carrito.length === 0) return;
  if (!confirm('¿Vaciar todo el carrito?')) return;
  estado.carrito = [];
  guardarEnStorage();
  renderCarrito();
  actualizarBadgeCarrito();
}

function cobrar() {
  if (estado.carrito.length === 0) return;

  let totalUSD = 0;
  let totalVES = 0;
  const items = [];

  estado.carrito.forEach(item => {
    const prod = estado.catalogo.find(p => p.id === item.productoId);
    if (!prod) return;
    const subUSD = prod.precioUSD * item.cantidad;
    const subVES = estado.tasa ? subUSD * estado.tasa.tasa : 0;
    totalUSD += subUSD;
    totalVES += subVES;
    items.push(`${prod.nombre} × ${item.cantidad} = ${formatearMonedaUSD(subUSD)} / ${formatearMonedaVES(subVES)}`);
  });

  const resumen = `VENTA FINALIZADA\n\n${items.join('\n')}\n\nTOTAL: ${formatearMonedaUSD(totalUSD)} / ${formatearMonedaVES(totalVES)}\nTasa: ${estado.tasa ? estado.tasa.tasa + ' Bs' : '\u2014'}\nFecha: ${new Date().toLocaleString('es-VE')}`;

  alert(resumen);

  // Opcional: guardar en historial (localStorage)
  // const historial = JSON.parse(localStorage.getItem('historial_ventas') || '[]');
  // historial.push({ fecha: new Date().toISOString(), items, totalUSD, totalVES, tasa: estado.tasa?.tasa });
  // localStorage.setItem('historial_ventas', JSON.stringify(historial));

  // Vaciar carrito tras cobrar
  estado.carrito = [];
  guardarEnStorage();
  renderCarrito();
  actualizarBadgeCarrito();
  cambiarTab('catalogo');
}

// ============================================================
// RENDER GENERAL
// ============================================================
function renderTodo() {
  renderCatalogo();
  renderCarrito();
  actualizarBadgeCarrito();
  actualizarHeaderTasa();
}

// ============================================================
// ACTUALIZACIÓN AUTOMÁTICA DE TASA
// ============================================================
function configurarActualizacionAutomatica() {
  // 1. Al volver a la pestaña (visibilitychange)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      cargarTasa(true); // forzar recarga
    }
  });

  // 2. Ventana 4-5 PM VET
  function esHoraPublicacionBCV() {
    try {
      const ahora = new Date();
      const horaVET = new Date(ahora.toLocaleString('en-US', { timeZone: 'America/Caracas' }));
      return horaVET.getHours() === CONFIG.HORA_PUBLICACION_BCV;
    } catch (e) {
      // Fallback: UTC-4 fijo
      const utc = new Date();
      const vetHour = (utc.getUTCHours() - 4 + 24) % 24;
      return vetHour === CONFIG.HORA_PUBLICACION_BCV;
    }
  }

  function iniciarIntervaloHoraBCV() {
    if (estado.intervaloHoraBCV) return; // ya corriendo
    if (esHoraPublicacionBCV()) {
      console.log('Ventana 4-5 PM VET: iniciando reintentos de tasa cada 5 min');
      estado.intervaloHoraBCV = setInterval(() => {
        if (!esHoraPublicacionBCV()) {
          clearInterval(estado.intervaloHoraBCV);
          estado.intervaloHoraBCV = null;
          console.log('Fuera de ventana 4-5 PM: deteniendo reintentos');
        } else {
          cargarTasa(true);
        }
      }, CONFIG.INTERVALO_REINTENTO_HORA_BCV);
    }
  }

  // Verificar al cargar y cada minuto
  iniciarIntervaloHoraBCV();
  setInterval(iniciarIntervaloHoraBCV, 60 * 1000);
}

// ============================================================
// EVENT LISTENERS
// ============================================================
function vincularEventos() {
  // Tabs
  els.tabCatalogo.addEventListener('click', () => cambiarTab('catalogo'));
  els.tabCarrito.addEventListener('click', () => cambiarTab('carrito'));

  // Header
  els.btnActualizarTasa.addEventListener('click', () => cargarTasa(true));

  // Catálogo
  els.btnAñadirProducto.addEventListener('click', () => abrirModalProducto());

  // Carrito
  els.btnVaciarCarrito.addEventListener('click', vaciarCarrito);
  els.btnCobrar.addEventListener('click', cobrar);

  // Modal
  els.modalProducto.addEventListener('close', () => {
    // Se cierra con ESC o click fuera (method="dialog")
  });
  els.modalProducto.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    guardarProductoDesdeModal();
  });
  // Botón cancelar del modal (value="cancel") cierra solo por method="dialog"
  // Botón guardar (value="default") dispara submit
}

// ============================================================
// EXPORTAR PARA DEBUG (opcional, consola del navegador)
// ============================================================
window.__APP_DEBUG__ = {
  getEstado: () => estado,
  recargarTasa: () => cargarTasa(true),
  limpiarTodo: () => {
    localStorage.clear();
    location.reload();
  }
};