# ArtStudio Pro (v1.0.1)

Plataforma profissional de desenho digital (web + APK Android).

## Recursos
- Galeria de projetos com busca, pastas e miniaturas
- Criação de canvas com presets (Ilustração, Impressão, Redes sociais, Animação) e tamanho personalizado
- Editor com pincel, borracha, eyedropper, balde, seleção, texto, formas
- Camadas (criar, ocultar, opacidade, renomear, duplicar, excluir)
- Paleta de cores (HSV, HEX, recentes, paletas)
- Exportação (PNG/JPG/WEBP/JSON do projeto)
- Salva projetos localmente (IndexedDB no WebView/navegador)
- Importar imagem e abrir projeto `.artstudio` / `.json`

## Rodar no navegador (Windows)
```bat
start.bat
```
Abra: `http://127.0.0.1:4174`

## APK Android
- APK pronto (debug): `ArtStudioPro-debug.apk`
- Projeto Android: `android_apk/`

### Build do APK
Requer JDK 21 + Android SDK.
```bat
cd android_apk
set JAVA_HOME=C:\Program Files\Java\jdk-21
set ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk
gradlew.bat assembleDebug
```

## Estrutura
- `index.html` - app web
- `css/` - estilos
- `js/` - lógica (core, storage, ui, drawing, brushes, layers, color, export)
- `android_apk/` - wrapper WebView Android


## Release 1.0.1
- Galeria: abrir, renomear, duplicar, mover para pasta, excluir.
- Novo desenho: modal completo (nome, tamanho, DPI, fundo, presets).
- Android: WebView est?vel, MainActivity Java, fallback de erro.
- APK release: ArtStudioPro-v1.0.1-release.apk
