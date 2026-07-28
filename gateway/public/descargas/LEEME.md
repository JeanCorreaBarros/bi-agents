# Instaladores de la app de escritorio

Lo que haya en esta carpeta se ofrece para descargar desde el panel, en la
tarjeta **App de escritorio** de cada agente.

| Archivo | Sistema |
|---|---|
| `AgenteOrbe-Setup-win.exe` | Windows |
| `AgenteOrbe-Setup-mac.dmg` | macOS |

Los nombres importan: el panel busca exactamente esos.

## Cómo regenerarlos

```bash
cd desktop
npm run build:win     # y se copia el .exe aquí
npm run build:mac     # solo se puede desde un Mac
```

El de macOS hay que generarlo en un Mac: Apple no deja empaquetar un `.dmg`
desde Windows.
