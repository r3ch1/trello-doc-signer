# Releases & Auto-updater

## Setup único

### 1. Definir o repo no `tauri.conf.json`

Substitua `SEU_USUARIO` pelo dono do repo no GitHub em `src-tauri/tauri.conf.json`:

```json
"endpoints": [
  "https://github.com/SEU_USUARIO/jusfy-signer/releases/latest/download/latest.json"
]
```

### 2. Adicionar secrets no GitHub

Em `Settings → Secrets and variables → Actions → New repository secret`:

| Nome | Valor |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | Conteúdo de `~/.tauri/jusfy-signer.key` (cole o arquivo todo) |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Vazio (a chave foi gerada sem senha) |

Pra ver o conteúdo da chave privada:
```bash
cat ~/.tauri/jusfy-signer.key
```

**Guarde também um backup off-site dessa chave.** Se perder, perde a capacidade de publicar updates assinados — usuários vão ter que reinstalar manualmente.

### 3. Manter a chave pública sincronizada

A chave pública já está embutida em `src-tauri/tauri.conf.json` (`pubkey`). Se você gerar nova chave, atualize esse campo.

## Publicando uma versão

```bash
# Bump da versão no package.json e tauri.conf.json
npm version patch  # ou minor / major

# Push da tag (dispara o workflow)
git push --follow-tags
```

O workflow `.github/workflows/release.yml` vai:
1. Buildar `.deb` e `.AppImage`
2. Assinar com a chave privada (via secret)
3. Criar release no GitHub com os artefatos
4. Gerar `latest.json` com o manifesto pro updater

Em ~30 segundos depois da publicação, qualquer instalação do app vai detectar a nova versão na próxima abertura (ou no botão "Verificar atualizações" em Configurações).

## Build local manual (sem release)

```bash
TAURI_SIGNING_PRIVATE_KEY=$(cat ~/.tauri/jusfy-signer.key) \
TAURI_SIGNING_PRIVATE_KEY_PASSWORD="" \
  npm run tauri build
```

Saídas em:
- `src-tauri/target/release/bundle/deb/jusfy-signer_*.deb`
- `src-tauri/target/release/bundle/appimage/jusfy-signer_*.AppImage`
- `src-tauri/target/release/bundle/appimage/*.AppImage.sig` (assinatura)
