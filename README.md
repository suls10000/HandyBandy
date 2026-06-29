# DocCrop — Recorte automático de documentos

Herramienta web para recortar imágenes y documentos de forma automática y precisa. Detecta cédulas, pasaportes, carnets y cualquier tipo de documento.

**Sin servidor. Sin subida de datos. Todo ocurre en tu navegador.**

## 🚀 Demo en vivo

> [https://TU_USUARIO.github.io/doccrop](https://TU_USUARIO.github.io/doccrop)

## ✨ Características

- **Detección automática** de bordes del documento usando algoritmo Sobel
- **Recorte manual** con selección de área libre
- **Presets** para documentos estándar: cédula/DNI, pasaporte, carnet, licencia, A4
- **Corrección de perspectiva** y enderezamiento automático
- **Cámara integrada** para capturar documentos en tiempo real
- Múltiples formatos de salida: PNG, JPEG, WebP
- Control de calidad de compresión
- Procesamiento por lotes de múltiples imágenes
- 100% privado — no se envían datos a ningún servidor

## 📦 Instalación en GitHub Pages

### 1. Crear el repositorio

```bash
# Opción A: Clonar / fork
git clone https://github.com/TU_USUARIO/doccrop.git

# Opción B: Crear desde cero
mkdir doccrop && cd doccrop
git init
git remote add origin https://github.com/TU_USUARIO/doccrop.git
```

### 2. Subir los archivos

Copia los tres archivos al repositorio:
- `index.html`
- `style.css`
- `app.js`

```bash
git add .
git commit -m "Initial commit — DocCrop"
git push -u origin main
```

### 3. Activar GitHub Pages

1. Ve a tu repositorio en GitHub
2. Haz clic en **Settings** (Configuración)
3. En el menú lateral, selecciona **Pages**
4. En **Source**, elige `Deploy from a branch`
5. Selecciona la rama `main` y carpeta `/ (root)`
6. Haz clic en **Save**

En 1-2 minutos tu sitio estará disponible en:
```
https://TU_USUARIO.github.io/doccrop
```

## 🛠 Estructura del proyecto

```
doccrop/
├── index.html      # Estructura HTML de la aplicación
├── style.css       # Estilos y diseño responsivo
├── app.js          # Lógica de detección y recorte
└── README.md       # Este archivo
```

## ⚙️ Cómo funciona la detección automática

1. **Conversión a escala de grises** — La imagen se convierte pixel a pixel a luminancia
2. **Filtro Sobel** — Se calculan gradientes horizontales y verticales para detectar bordes
3. **Umbral de corte** — Se filtran bordes débiles (ruido) con un umbral configurable
4. **Bounding box** — Se encuentra el rectángulo mínimo que contiene todos los bordes detectados
5. **Refinamiento** — Se recorta un 8% adicional para eliminar bordes ruidosos del fondo
6. **Corrección de perspectiva** — Si el documento está inclinado, se aplica rotación

## 🎯 Modos de uso

| Modo | Cuándo usarlo |
|------|--------------|
| **Auto** | Documentos sobre fondo contrastante (mesa, superficie oscura) |
| **Manual** | Control total — dibuja el área exacta con el mouse |
| **Presets** | Cuando conoces el tipo de documento y quieres dimensiones estándar |

## 🔧 Personalización

Para agregar nuevos presets, edita en `app.js`:

```javascript
const PRESETS = {
  cedula:    { w: 856, h: 540 },    // ID Card estándar
  pasaporte: { w: 1250, h: 880 },
  // Agrega aquí tu preset:
  mi_doc:    { w: 400, h: 600 },
};
```

Y en `index.html` agrega el botón correspondiente en la sección `.preset-grid`.

## 📱 Compatibilidad

| Navegador | Soporte |
|-----------|---------|
| Chrome 80+ | ✅ Completo |
| Firefox 78+ | ✅ Completo |
| Safari 14+ | ✅ Completo |
| Edge 80+ | ✅ Completo |
| iOS Safari | ✅ Cámara incluida |
| Android Chrome | ✅ Cámara incluida |

## 📄 Licencia

MIT © 2025 — Libre para uso personal y comercial.
