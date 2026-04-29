# Plano de Implementação — Jusfy Signer

App **multi-device** (Linux desktop + Android) para advogada gerenciar clientes, gerar documentos jurídicos e enviar para assinatura digital. Trello como fonte canônica compartilhada, SQLite local como cache sincronizado em cada device.

---

## Sumário

1. [Princípios e Stack](#1-princípios-e-stack)
2. [Boards do Trello existentes](#2-boards-do-trello-existentes)
3. [Modelo de Dados](#3-modelo-de-dados)
4. [Estratégia de Sincronização Multi-Device](#4-estratégia-de-sincronização-multi-device) ⭐
5. [Templates de Documento](#5-templates-de-documento)
6. [Estrutura de Diretórios](#6-estrutura-de-diretórios)
7. [Fluxos do Usuário](#7-fluxos-do-usuário)
8. [Implementação por Fases](#8-implementação-por-fases)
9. [Comandos de Setup](#9-comandos-de-setup)
10. [Decisões Registradas](#10-decisões-registradas)
11. [Riscos e Mitigações](#11-riscos-e-mitigações)
12. [Checklist de Testes Multi-Device](#12-checklist-de-testes-multi-device)
13. [O que precisa do humano](#13-o-que-precisa-do-humano)

---

## 1. Princípios e Stack

### 1.1. Princípios

- **Trello é a fonte canônica compartilhada** entre devices (PC + celular)
- **SQLite local é cache sincronizado** em cada device, não fonte da verdade
- **Last-write-wins por campo** (granularidade fina, evita falsos conflitos)
- **Funciona offline** com sincronização automática ao voltar online
- **Sigilo profissional**: dados sensíveis ficam locais; Trello dela é privado
- **Templates extensíveis** sem recompilar (arquivos `.txt` na pasta de config)
- **Sem loja oficial**, distribuição direta (`.deb`/`.AppImage`/`.apk`)
- **Mesmo código** no desktop e mobile via Tauri 2

### 1.2. Stack Técnica

| Camada | Tecnologia | Por quê |
|---|---|---|
| Shell | **Tauri 2.x** | Desktop + Android com mesmo código, leve, seguro |
| Frontend | **Next.js 14 + TypeScript + Tailwind** | SSG via `output: 'export'` |
| UI | **shadcn/ui + lucide-react + sonner** | Acessível, touch-friendly, toasts modernos |
| Banco local | **SQLite** via `tauri-plugin-sql` | Offline, rápido, criptografável (futuro) |
| Sincronização | **Trello REST API** via `fetch` | Fonte canônica multi-device |
| Geração de PDF | **pdf-lib** | Texto selecionável, leve, mobile-friendly |
| Templates | Arquivos `.txt` em pasta de config | Editáveis sem recompilar |
| Config | JSON em pasta de config do usuário | Fora do bundle |
| Updates | **tauri-plugin-updater** + GitHub Releases privado | Sem loja |
| Assinatura | **Jusfy API** (interface plugável `IDocumentSigner`) | MVP funciona sem ela |

---

## 2. Boards do Trello existentes

### 2.1. Board "Funil de Vendas" (`qVAd26ji`)
Etapas do **lead até virar cliente**.

| Lista | Significado |
|---|---|
| 🗄️ Novos Leads (Entrada) | Lead recém-chegado |
| 📞 Primeiro Contato | Já houve conversa inicial |
| 📋 Análise de Documentos | Avaliando viabilidade do caso |
| 💼 Proposta Enviada | Aguardando aceite do contrato |
| ✅ Cliente Convertido | Fechou — vai pro board de casos |
| ❌ Lead Perdido | Não fechou |

### 2.2. Board "Gestão de Casos Trabalhistas" (`asGVbNEh`)
Etapas do **caso após virar cliente**.

| Lista | Significado |
|---|---|
| 📂 Coleta de Documentos | Reunindo provas e documentos |
| 🔍 Análise Estratégica | Definindo tese jurídica |
| 📝 Elaborar Notificação | Preparando notificação extrajudicial |
| 📨 Notificação Enviada | Aguardando resposta da parte contrária |
| ⏳ Em Negociação | Tentativa de acordo extrajudicial |
| ✅ Acordo Homologado | Sucesso extrajudicial |
| ❌ Acordo Frustrado | Indo pro judicial |
| 📄 Petição Inicial | Elaborando inicial |
| ⚖️ Processo Distribuído | Protocolado |
| 📬 Aguardando Citação | Citação da parte contrária |
| 📥 Contestação Recebida | Réu respondeu |
| 🔬 Instrução Probatória | Audiências, provas |
| ⚖️ Sentença | Decisão de 1ª instância |
| 📚 Fase Recursal | Em recurso |
| 💰 Liquidação/Execução | Cumprimento de sentença |
| 🏁 Arquivado/Baixado | Encerrado |
| 📊 Análise de Resultado | Pós-mortem do caso |

### 2.3. Comportamento do app

- **Cliente novo no app** → card criado em "Novos Leads (Entrada)"
- **Card movido pra "Cliente Convertido"** (em qualquer device, ou no Trello direto) → app detecta na próxima sync e cria card correspondente em "Coleta de Documentos" do board de casos
- **Cada cliente** tem `trello_funil_card_id` e/ou `trello_caso_card_id` no SQLite
- **Lista atual = status atual do cliente** (única coisa que o Trello "manda" no app)
- **Edição de dados** no app atualiza descrição estruturada do card

---

## 3. Modelo de Dados

### 3.1. SQLite — Schema completo

```sql
-- ============================================
-- Tabela principal: clientes
-- ============================================
CREATE TABLE clientes (
  id TEXT PRIMARY KEY,                      -- UUID v4 (gerado localmente)
  nome TEXT NOT NULL,
  email TEXT,
  telefone TEXT,
  cpf_cnpj TEXT,
  rg TEXT,
  nacionalidade TEXT DEFAULT 'brasileiro(a)',
  estado_civil TEXT,
  profissao TEXT,
  endereco_completo TEXT,
  renda_mensal TEXT,
  observacoes TEXT,                         -- anotações privadas (NÃO vão pro Trello)

  -- Relação com Trello
  trello_funil_card_id TEXT,
  trello_caso_card_id TEXT,
  status_atual TEXT,                        -- nome da lista atual
  board_atual TEXT,                         -- 'funil' | 'casos'

  -- Sincronização
  sync_status TEXT NOT NULL DEFAULT 'synced',  -- 'synced' | 'pending_push' | 'pending_pull' | 'conflict'
  trello_last_activity TEXT,                -- dateLastActivity vindo do Trello (ISO 8601)

  -- Soft delete
  deleted_at TEXT,                          -- NULL = ativo

  -- Timestamps gerais
  criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_clientes_nome ON clientes(nome);
CREATE INDEX idx_clientes_cpf ON clientes(cpf_cnpj);
CREATE INDEX idx_clientes_status ON clientes(status_atual);
CREATE INDEX idx_clientes_sync ON clientes(sync_status);
CREATE INDEX idx_clientes_funil_card ON clientes(trello_funil_card_id);
CREATE INDEX idx_clientes_caso_card ON clientes(trello_caso_card_id);

-- ============================================
-- Timestamps por campo (granularidade fina pra LWW)
-- ============================================
CREATE TABLE clientes_field_timestamps (
  cliente_id TEXT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  field_name TEXT NOT NULL,                 -- 'email', 'telefone', 'cpf_cnpj', etc.
  updated_at_unix INTEGER NOT NULL,         -- Unix timestamp (segundos)
  PRIMARY KEY (cliente_id, field_name)
);

CREATE INDEX idx_field_ts_cliente ON clientes_field_timestamps(cliente_id);

-- ============================================
-- Documentos gerados (histórico, local-only)
-- ============================================
CREATE TABLE documentos_gerados (
  id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  template_id TEXT NOT NULL,
  template_nome TEXT NOT NULL,              -- snapshot
  variaveis_extras TEXT,                    -- JSON
  arquivo_path TEXT,                        -- caminho local do PDF
  jusfy_envelope_id TEXT,
  status_assinatura TEXT,                   -- 'local' | 'pendente' | 'assinado' | 'recusado'
  criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  assinado_em TEXT
);

CREATE INDEX idx_docs_cliente ON documentos_gerados(cliente_id);

-- ============================================
-- Log de sincronização (debug e auditoria)
-- ============================================
CREATE TABLE sync_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  acao TEXT NOT NULL,                       -- 'pull' | 'push' | 'conflict_resolved' | 'error'
  cliente_id TEXT,
  campo TEXT,                               -- se for conflito por campo
  valor_local TEXT,
  valor_remoto TEXT,
  vencedor TEXT,                            -- 'local' | 'remoto'
  detalhes TEXT,                            -- JSON livre
  criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_synclog_cliente ON sync_log(cliente_id);
CREATE INDEX idx_synclog_data ON sync_log(criado_em);

-- ============================================
-- Estado global de sincronização
-- ============================================
CREATE TABLE sync_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
-- Exemplos de keys:
-- 'last_pull_at_unix' = '1738012800'
-- 'device_id' = 'uuid-deste-device'
```

### 3.2. Card do Trello (formato canônico)

**Título:** Nome do cliente (sincronizado com `clientes.nome`)

**Descrição:** Bloco gerado pelo app, com timestamps Unix por campo embutidos como comentários HTML.

```markdown
<!-- jusfy-signer:start id=550e8400-e29b-41d4-a716-446655440000 v=2 -->
**📞 Telefone:** (11) 99999-9999 <!-- t=1738012700 -->
**📧 Email:** joao@email.com <!-- t=1738012800 -->
**🆔 CPF/CNPJ:** 123.456.789-00 <!-- t=1738012600 -->
**📄 RG:** 12.345.678-9 <!-- t=1738012600 -->
**🌎 Nacionalidade:** brasileiro <!-- t=1738012600 -->
**💍 Estado Civil:** solteiro <!-- t=1738012600 -->
**👔 Profissão:** pedreiro <!-- t=1738012600 -->
**📍 Endereço:** Rua X, 123, Bairro Y, Cidade/UF <!-- t=1738012700 -->
**💰 Renda Mensal:** R$ 1.500,00 <!-- t=1738012600 -->
<!-- jusfy-signer:end -->

*Edite os dados acima usando o Jusfy Signer. Texto adicionado abaixo desta linha é preservado.*
```

**Convenções importantes:**
- `id=` no marcador inicial é o UUID do cliente no SQLite (mesmo em todos os devices)
- `v=` é versão do formato da descrição (se mudarmos schema, sabemos como migrar)
- `t=` é Unix timestamp do último update **daquele campo específico**
- Texto fora dos marcadores `<!-- jusfy-signer:start -->` e `<!-- jusfy-signer:end -->` é **preservado** entre syncs (ela pode adicionar comentários manuais)
- Campos `observacoes` (privadas) **nunca** vão pro Trello
- Campos vazios não aparecem na descrição (linha é omitida)

### 3.3. `~/.config/jusfy-signer/config.json`

```json
{
  "device_id": "uuid-gerado-na-primeira-execucao",
  "trello": {
    "apiKey": "",
    "token": "",
    "boards": {
      "funil": {
        "id": "qVAd26ji",
        "lists": {
          "novos_leads": "",
          "primeiro_contato": "",
          "analise_documentos": "",
          "proposta_enviada": "",
          "cliente_convertido": "",
          "lead_perdido": ""
        }
      },
      "casos": {
        "id": "asGVbNEh",
        "lists": {
          "coleta_documentos": "",
          "analise_estrategica": "",
          "elaborar_notificacao": "",
          "notificacao_enviada": "",
          "em_negociacao": "",
          "acordo_homologado": "",
          "acordo_frustrado": "",
          "peticao_inicial": "",
          "processo_distribuido": "",
          "aguardando_citacao": "",
          "contestacao_recebida": "",
          "instrucao_probatoria": "",
          "sentenca": "",
          "fase_recursal": "",
          "liquidacao_execucao": "",
          "arquivado_baixado": "",
          "analise_resultado": ""
        }
      }
    }
  },
  "jusfy": {
    "apiKey": "",
    "enabled": false,
    "endpoint": "https://api.jusfy.com.br"
  },
  "advogada": {
    "nome": "",
    "oab": "",
    "uf": "",
    "cpf": "",
    "endereco_escritorio": "",
    "telefone_escritorio": "",
    "email_escritorio": "",
    "logo_path": ""
  },
  "app": {
    "auto_sync": true,
    "sync_interval_seconds": 300,
    "anexar_pdf_no_trello": true,
    "cidade_padrao": ""
  }
}
```

---

## 4. Estratégia de Sincronização Multi-Device

⭐ **Esta é a seção mais importante do plano.** Tudo aqui decorre de um princípio: **Trello é a fonte canônica compartilhada, cada SQLite é cache sincronizado.**

### 4.1. Arquitetura

```
   ┌─────────────────────┐         ┌─────────────────────┐
   │   PC Linux          │         │   Celular Android   │
   │                     │         │                     │
   │  Jusfy Signer App   │         │  Jusfy Signer App   │
   │       ↕              │         │       ↕              │
   │  SQLite local A     │         │  SQLite local B     │
   └──────────┬──────────┘         └──────────┬──────────┘
              │                                │
              │  push/pull                     │  push/pull
              │                                │
              └────────────┬───────────────────┘
                           ↓
                  ┌─────────────────┐
                  │  Trello API     │  ← Fonte canônica
                  │  (boards dela)  │
                  └─────────────────┘
```

### 4.2. Estados de sincronização (por cliente)

| Estado | Significado | Próxima ação |
|---|---|---|
| `synced` | Local == Trello | Nada |
| `pending_push` | Local mais novo, ainda não enviado | Push pro Trello |
| `pending_pull` | Trello mais novo (detectado em pull anterior) | Pull do Trello |
| `conflict` | Mesmo campo editado em local e remoto | LWW automático + log; UI mostra aviso |

### 4.3. Algoritmo de sincronização (pseudo-código)

```typescript
// =====================================================
// FUNÇÃO PRINCIPAL: chamada ao abrir app + a cada N min
// =====================================================
async function sync() {
  if (!isOnline()) return;

  await pullChanges();   // 1. Trello → SQLite
  await pushChanges();   // 2. SQLite → Trello
  await processTransitions(); // 3. Lead que virou cliente, etc.

  setLastSyncAt(now());
  emitEvent('sync:complete');
}

// =====================================================
// 1. PULL: Trello → SQLite
// =====================================================
async function pullChanges() {
  const lastPull = getLastPullAt(); // Unix timestamp
  const boards = ['funil', 'casos'];

  for (const boardKey of boards) {
    const cards = await trello.getBoardCards(
      config.trello.boards[boardKey].id,
      { since: lastPull } // só cards modificados desde o último pull
    );

    for (const card of cards) {
      await reconcileCard(card, boardKey);
    }
  }
}

async function reconcileCard(card, boardKey) {
  const parsed = parseCardDescription(card.desc);
  if (!parsed) return; // card sem nosso marcador, ignora

  const localCliente = await db.getClienteById(parsed.id);

  if (!localCliente) {
    // Novo cliente vindo de outro device
    await createClienteFromCard(card, parsed, boardKey);
    log('pull', { cliente_id: parsed.id, acao: 'create_from_card' });
    return;
  }

  // Cliente já existe localmente — comparar campo a campo
  for (const [field, remoteData] of Object.entries(parsed.fields)) {
    const localTs = await db.getFieldTimestamp(parsed.id, field);
    const remoteTs = remoteData.timestamp;

    if (remoteTs > localTs) {
      // Trello mais novo neste campo → atualiza local
      await db.updateClienteField(parsed.id, field, remoteData.value, remoteTs);
      log('pull', { cliente_id: parsed.id, campo: field, vencedor: 'remoto' });
    }
    // Se localTs > remoteTs, fica pendente pra push
  }

  // Atualiza status (lista atual)
  if (card.idList !== localCliente.trello_list_id) {
    const listName = await trello.getListName(card.idList);
    await db.updateClienteStatus(parsed.id, listName, boardKey);
  }

  await db.setClienteSyncStatus(parsed.id, 'synced');
}

// =====================================================
// 2. PUSH: SQLite → Trello
// =====================================================
async function pushChanges() {
  const pendentes = await db.getClientesPendingPush();

  for (const cliente of pendentes) {
    try {
      const cardId = cliente.trello_caso_card_id || cliente.trello_funil_card_id;

      if (!cardId) {
        // Cliente nunca foi pro Trello → criar card
        await createCardForCliente(cliente);
      } else {
        // Atualizar card existente
        await updateCardForCliente(cliente, cardId);
      }

      await db.setClienteSyncStatus(cliente.id, 'synced');
      log('push', { cliente_id: cliente.id, acao: 'updated' });
    } catch (err) {
      log('error', { cliente_id: cliente.id, erro: err.message });
      // Tentará de novo na próxima sync
    }
  }
}

async function updateCardForCliente(cliente, cardId) {
  const fieldTimestamps = await db.getAllFieldTimestamps(cliente.id);
  const newDesc = renderDescription(cliente, fieldTimestamps);

  // Preserva texto manual fora dos marcadores
  const currentCard = await trello.getCard(cardId);
  const finalDesc = mergeDescription(currentCard.desc, newDesc);

  await trello.updateCard(cardId, {
    name: cliente.nome,
    desc: finalDesc,
  });
}

// =====================================================
// 3. PROCESSAR TRANSIÇÕES (lead → cliente)
// =====================================================
async function processTransitions() {
  // Cliente foi movido pra "Cliente Convertido" no funil → criar no board de casos
  const novos = await db.getClientesParaTransicao();

  for (const cliente of novos) {
    const cardCasos = await trello.createCard({
      idList: config.trello.boards.casos.lists.coleta_documentos,
      name: cliente.nome,
      desc: renderDescription(cliente, await db.getAllFieldTimestamps(cliente.id)),
    });

    await db.updateCliente(cliente.id, {
      trello_caso_card_id: cardCasos.id,
      board_atual: 'casos',
      status_atual: 'Coleta de Documentos',
    });

    log('transition', { cliente_id: cliente.id, para: 'casos' });
  }
}

// =====================================================
// HOOK: sempre que app altera um campo
// =====================================================
async function updateClienteField(clienteId, field, value) {
  const now = Math.floor(Date.now() / 1000);
  await db.transaction(async (tx) => {
    await tx.updateClienteField(clienteId, field, value);
    await tx.upsertFieldTimestamp(clienteId, field, now);
    await tx.setClienteSyncStatus(clienteId, 'pending_push');
  });

  // Tenta push imediato (não bloqueia UI)
  if (isOnline()) {
    pushChanges().catch(err => console.warn('Push falhou, tentará depois', err));
  }
}
```

### 4.4. Resolução de conflitos (LWW por campo)

**Regra:** o campo com maior timestamp Unix vence. Sempre.

**Sempre é logado** em `sync_log` com:
- `cliente_id`, `campo`, `valor_local`, `valor_remoto`, `vencedor`

Na tela do cliente, se houver entradas de conflito recentes (últimos 7 dias), aparece um banner:

> ⚠️ Este campo foi alterado em outro dispositivo. Valor anterior: `(11) 1111-1111`. Valor atual: `(11) 2222-2222`. [Reverter] [Manter atual]

Se ela clicar "Reverter", app cria nova edição com timestamp atual e valor antigo, propagando pelo fluxo normal.

### 4.5. Soft delete

- Excluir no app não apaga: marca `deleted_at = now` e push pro Trello
- No Trello, isso vira: card arquivado (`closed: true`) + label "Excluído"
- Pull em outros devices: detecta `closed: true` → marca `deleted_at` local
- App esconde clientes com `deleted_at != NULL` da listagem (mas mantém em "Lixeira" por 30 dias antes de deletar fisicamente)

### 4.6. Primeira sincronização num device novo

Cenário: ela instala o app no celular pela primeira vez.

1. Wizard pede credenciais Trello (ou ela importa `config.json` do PC via QR code/Drive)
2. App detecta SQLite vazio + credenciais válidas
3. Faz **full pull**: lista todos os cards dos dois boards, cria registros no SQLite
4. Pra cards sem marcador `jusfy-signer:start` (criados manualmente fora do app), oferece importação assistida
5. `last_pull_at_unix = now` → sync incremental dali em diante

### 4.7. Comportamento offline

- Toda escrita marca `pending_push` no SQLite
- Banner persistente no app: "📵 Offline — 3 alterações pendentes"
- Ao detectar conexão (Tauri network listener), faz push automaticamente
- Pull também roda automaticamente ao voltar online

### 4.8. Indicador de sync na UI

Canto superior direito, sempre visível:

| Visual | Estado |
|---|---|
| 🟢 "Sincronizado às 14:32" | Tudo ok |
| 🔵 "Sincronizando…" + spinner | Em progresso |
| 🟡 "3 pendentes" | Há alterações locais não enviadas |
| 🔴 "Offline" | Sem conexão |
| ⚠️ "1 conflito — clique pra ver" | Conflito recente, abre tela de log |

### 4.9. Rate limit do Trello

- Limite oficial: **300 req / 10s por API key**, **100 req / 10s por token**
- Estratégias:
  - Pull incremental usa `?since=...` (puxa só modificados)
  - Em uso normal (~50 clientes), uma sync custa ~3-5 requests
  - Se receber HTTP 429: backoff exponencial (1s, 2s, 4s, 8s, max 60s)
  - Sync nunca dispara mais que 1x a cada 30s, mesmo se múltiplas edições

---

## 5. Templates de Documento

### 5.1. Estrutura

```
~/.config/jusfy-signer/templates/
├── manifest.json
├── contrato-honorarios.txt
├── procuracao.txt
└── hipossuficiencia.txt
```

### 5.2. `manifest.json`

```json
{
  "documentos": [
    {
      "id": "contrato-honorarios",
      "nome": "Contrato de Honorários Advocatícios",
      "arquivo": "contrato-honorarios.txt",
      "campos_obrigatorios": ["nome", "cpf_cnpj", "endereco_completo"],
      "variaveis_extras": [
        { "nome": "valor_honorarios", "tipo": "moeda", "label": "Valor dos honorários" },
        { "nome": "forma_pagamento", "tipo": "texto", "label": "Forma de pagamento" }
      ]
    },
    {
      "id": "procuracao",
      "nome": "Procuração (Poderes Extrajudiciais)",
      "arquivo": "procuracao.txt",
      "campos_obrigatorios": ["nome", "cpf_cnpj", "rg", "nacionalidade", "estado_civil", "profissao", "endereco_completo"],
      "variaveis_extras": []
    },
    {
      "id": "hipossuficiencia",
      "nome": "Declaração de Hipossuficiência Econômica",
      "arquivo": "hipossuficiencia.txt",
      "campos_obrigatorios": ["nome", "cpf_cnpj", "endereco_completo", "renda_mensal"],
      "variaveis_extras": [
        { "nome": "despesas_mensais", "tipo": "moeda", "label": "Despesas mensais" }
      ]
    }
  ]
}
```

### 5.3. Sintaxe de variáveis nos `.txt`

- `{{cliente.<campo>}}` — dado do SQLite (`nome`, `cpf_cnpj`, `endereco_completo`, etc.)
- `{{advogada.<campo>}}` — dado do `config.json` (`nome`, `oab`, `uf`, `endereco_escritorio`, etc.)
- `{{extras.<campo>}}` — preenchido na hora de gerar (definidos em `variaveis_extras`)
- `{{cidade}}`, `{{data_atual}}`, `{{data_extenso}}` — automáticos
- `{{advogada.oab}}/{{advogada.uf}}` — concatenação livre

### 5.4. Adicionar documento novo

**Caminho técnico:**
1. Criar arquivo `.txt` em `~/.config/jusfy-signer/templates/`
2. Adicionar entrada no `manifest.json`
3. App detecta automaticamente na próxima abertura

**Caminho via UI (Fase 3):**
- Tela "Gerenciar Templates" → "+ Novo Template" → editor com preview ao vivo
- Botão "Importar de .docx" → app extrai texto do .docx e ela marca variáveis manualmente

---

## 6. Estrutura de Diretórios

```
jusfy-signer/
├── src-tauri/
│   ├── src/
│   │   ├── main.rs
│   │   ├── lib.rs
│   │   └── commands/
│   │       ├── config.rs        # ler/escrever config.json
│   │       ├── db.rs            # migrations, helpers SQLite
│   │       ├── templates.rs     # listar/ler/escrever templates
│   │       └── network.rs       # detectar online/offline
│   ├── migrations/
│   │   └── 001_initial.sql
│   ├── tauri.conf.json
│   ├── Cargo.toml
│   └── icons/
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx                  # Tela principal (lista clientes)
│   │   ├── cliente/[id]/page.tsx     # Detalhe do cliente
│   │   ├── settings/page.tsx
│   │   ├── templates/page.tsx
│   │   ├── sync-log/page.tsx         # Histórico de sincronização
│   │   └── setup/page.tsx            # Wizard inicial
│   ├── components/
│   │   ├── ClientesTable.tsx
│   │   ├── ClienteForm.tsx
│   │   ├── ClienteDetail.tsx
│   │   ├── KanbanView.tsx
│   │   ├── GerarDocumentoModal.tsx
│   │   ├── DocumentosHistorico.tsx
│   │   ├── SyncStatusBadge.tsx       # indicador no canto superior
│   │   ├── ConflictBanner.tsx        # aviso de conflito no detalhe
│   │   ├── ConfigForm.tsx
│   │   └── ui/                       # shadcn
│   ├── lib/
│   │   ├── db.ts                     # wrapper tauri-plugin-sql
│   │   ├── trello.ts                 # cliente Trello API
│   │   ├── jusfy.ts                  # interface IDocumentSigner + impl
│   │   ├── pdf.ts                    # geração com pdf-lib
│   │   ├── templates.ts              # parser de variáveis
│   │   ├── config.ts                 # get/set config
│   │   ├── sync/
│   │   │   ├── index.ts              # orquestrador `sync()`
│   │   │   ├── pull.ts               # Trello → SQLite
│   │   │   ├── push.ts               # SQLite → Trello
│   │   │   ├── reconcile.ts          # comparação por campo
│   │   │   ├── description-parser.ts # parse/render bloco do card
│   │   │   └── transitions.ts        # lead → cliente
│   │   └── types.ts
│   └── styles/globals.css
├── resources/
│   └── templates-default/            # copiados na 1ª execução
│       ├── manifest.json
│       ├── contrato-honorarios.txt
│       ├── procuracao.txt
│       └── hipossuficiencia.txt
├── scripts/
│   ├── build-linux.sh
│   └── build-android.sh
├── package.json
├── next.config.js
├── tailwind.config.ts
├── tsconfig.json
└── README.md
```

---

## 7. Fluxos do Usuário

### 7.1. Primeira execução (Wizard)

1. **Boas-vindas** → "Vamos configurar seu app"
2. **Dados profissionais** (nome, OAB, UF, endereço escritório, logo opcional)
3. **Trello: API key + token** (com link `https://trello.com/power-ups/admin` e instruções)
4. **Selecionar boards** → app lista todos os boards dela; ela escolhe "Funil de Vendas" e "Gestão de Casos Trabalhistas"
5. **Mapear listas** automaticamente pelos nomes (com fallback manual se nomes diferirem)
6. **Copiar templates default** pra `~/.config/jusfy-signer/templates/`
7. **Importar clientes existentes?** → faz full pull dos cards atuais
8. Salva config, gera `device_id`, vai pra tela principal

### 7.2. Tela principal

- **Visão Tabela** ou **Visão Kanban** (toggle no canto)
- **Filtros**: por board (funil/casos), por lista, por status
- **Busca** por nome/CPF/telefone
- **Cada linha**: nome, status atual, telefone, email, ações (Ver, Editar, Gerar Documento)
- **Botões**: "+ Novo Cliente", "🔄 Sincronizar agora"
- **Indicador de sync** no canto superior direito

### 7.3. Detalhe do cliente

- **Aba "Dados"** — formulário com todos os campos editáveis
- **Aba "Documentos"** — histórico de PDFs gerados, status de assinatura
- **Aba "Trello"** — link direto pro card, status visual atual
- **Aba "Histórico de sync"** — log de mudanças deste cliente
- **Banner de conflito** se houver edição cruzada recente

### 7.4. Gerar documento

1. Modal lista templates do `manifest.json`
2. Valida campos obrigatórios; se faltar, abre form inline pra completar
3. Se template tem `variaveis_extras`, formulário pra preenchê-las
4. **Preview do PDF** dentro do modal (renderizado com pdf-lib)
5. Ações:
   - **Salvar PDF localmente** (sempre)
   - **Anexar ao card Trello** (se config habilitada)
   - **Enviar pra Jusfy** (se Jusfy habilitado)
6. Registra em `documentos_gerados`

### 7.5. Mover estágio

- **Pelo app**: dropdown com listas do board atual; ao mudar → push imediato pro Trello
- **Pelo Trello (mobile dela ou web)**: app detecta na próxima sync e atualiza `status_atual`

### 7.6. Conflito detectado

1. Sync executa LWW automaticamente
2. Próxima vez que ela abrir o cliente, banner amarelo aparece:
   > ⚠️ O telefone foi alterado em outro dispositivo às 14:05.
   > Valor anterior: `(11) 1111-1111` → valor atual: `(11) 2222-2222`
   > [Reverter] [Manter atual] [Ver histórico]

---

## 8. Implementação por Fases

### **Fase 1 — Base local (sem Trello, sem Jusfy)**

Objetivo: app funcional 100% offline.

- [ ] Setup Tauri 2 + Next.js + Tailwind + shadcn + sonner
- [ ] Configurar `tauri-plugin-sql` com migrations
- [ ] Tauri commands: ler/escrever `config.json`
- [ ] Wizard inicial (sem Trello ainda)
- [ ] CRUD de clientes em SQLite
- [ ] Tabela `clientes_field_timestamps` populada em toda escrita
- [ ] Tela principal (tabela + busca + filtros)
- [ ] Form de cliente (criar/editar)
- [ ] Sistema de templates: parser de variáveis, manifest, leitura
- [ ] Geração de PDF com pdf-lib
- [ ] Histórico de documentos gerados
- [ ] **Entregável: app funcional 100% offline**

### **Fase 2 — Sincronização Trello multi-device** ⭐

Objetivo: tudo da Seção 4 funcionando.

- [ ] Cliente Trello API (auth, boards, lists, cards CRUD)
- [ ] Wizard de Trello: importar credenciais, listar boards, mapear listas
- [ ] Parser/renderer de descrição com marcadores HTML e timestamps
- [ ] Função `sync()` central com pull/push/transitions
- [ ] Detecção e resolução de conflitos (LWW por campo)
- [ ] Sync log com UI dedicada
- [ ] Detecção de online/offline (Tauri network listener)
- [ ] Indicador de sync na UI principal
- [ ] Banner de conflito no detalhe do cliente
- [ ] Auto-criação de card no board de casos ao virar "Cliente Convertido"
- [ ] Soft delete sincronizado
- [ ] Anexar PDFs gerados ao card automaticamente
- [ ] Backoff exponencial para HTTP 429
- [ ] **Entregável: PC e celular convergem corretamente em todos os cenários da Seção 12**

### **Fase 3 — Polimento e build desktop**

- [ ] Logo/timbrado no PDF
- [ ] Formatação rica nos templates (negrito, itálico via marcação leve)
- [ ] Tela "Gerenciar Templates" via UI
- [ ] Importação de `.docx` → texto + marcação manual de variáveis
- [ ] Tema escuro/claro
- [ ] Auto-updater contra GitHub Releases privado
- [ ] Backup/restore do `.db` (export/import)
- [ ] Build `.deb` e `.AppImage`
- [ ] **Entregável: instaladores desktop prontos**

### **Fase 4 — Jusfy**

- [ ] Implementar `IDocumentSigner` real após receber doc oficial
- [ ] Tela "Envelopes" (status de assinatura por documento)
- [ ] Polling de status (ou webhook se Jusfy oferecer)
- [ ] **Entregável: assinatura digital end-to-end**

### **Fase 5 — Mobile (Android)**

- [ ] `npm run tauri android init`
- [ ] Adaptar UI pra responsiva (Tailwind facilita)
- [ ] Testar fluxo de PDF no Android
- [ ] Configurar permissões (storage pra salvar PDFs em Documentos)
- [ ] Build `.apk` assinado localmente (chave gerada uma vez)
- [ ] Importação de `config.json` via QR code (PC mostra QR, celular escaneia)
- [ ] **Entregável: `.apk` instalável**

---

## 9. Comandos de Setup

### 9.1. Pré-requisitos Linux (Ubuntu 22.04+)

```bash
sudo apt update
sudo apt install -y libwebkit2gtk-4.1-dev libssl-dev libgtk-3-dev \
  libayatana-appindicator3-dev librsvg2-dev build-essential curl wget file \
  pkg-config

# Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env

# Node 20+
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
nvm install 20 && nvm use 20
```

### 9.2. Criar projeto

```bash
npx create-next-app@latest jusfy-signer \
  --typescript --tailwind --app --no-src-dir --import-alias "@/*"
cd jusfy-signer
npm install --save-dev @tauri-apps/cli@latest
npx tauri init
# Responder:
# - App name: jusfy-signer
# - Window title: Jusfy Signer
# - Frontend dist: ../out
# - Dev URL: http://localhost:3000
# - Dev cmd: npm run dev
# - Build cmd: npm run build
```

### 9.3. Dependências do projeto

```bash
# App
npm install pdf-lib lucide-react sonner zod uuid date-fns

# Tauri plugins
npm install @tauri-apps/api \
  @tauri-apps/plugin-sql \
  @tauri-apps/plugin-fs \
  @tauri-apps/plugin-dialog \
  @tauri-apps/plugin-updater \
  @tauri-apps/plugin-http \
  @tauri-apps/plugin-os

# shadcn/ui
npx shadcn@latest init
npx shadcn@latest add button input label table dialog form toast tabs card \
  select dropdown-menu badge separator textarea alert checkbox
```

### 9.4. Comandos de desenvolvimento

```bash
# Dev (hot reload)
npm run tauri dev

# Build de produção
npm run tauri build
# Saídas em src-tauri/target/release/bundle/{deb,appimage}/

# Android (Fase 5)
npm run tauri android init
npm run tauri android dev
npm run tauri android build
```

### 9.5. `next.config.js`

```javascript
/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  images: { unoptimized: true },
  distDir: 'out',
};
module.exports = nextConfig;
```

---

## 10. Decisões Registradas

1. **Trello é fonte canônica multi-device**, SQLite é cache local sincronizado
2. **Last-write-wins por campo** (não por registro inteiro)
3. **Timestamps Unix embutidos como comentários HTML** na descrição do card
4. **Marcadores `<!-- jusfy-signer:start/end -->`** isolam conteúdo gerenciado pelo app
5. **Plano free do Trello é suficiente** — descrição estruturada substitui custom fields
6. **Dois boards refletidos no app**: funil (lead) e casos (cliente ativo)
7. **Transição automática entre boards** ao virar "Cliente Convertido"
8. **Templates fora do bundle** — extensíveis sem recompilar
9. **Jusfy plugável** — interface `IDocumentSigner`; MVP funciona sem ela
10. **Sem login** — segurança via PC/celular dela
11. **Sem nuvem própria, sem analytics, sem telemetria** — sigilo profissional
12. **Updates por GitHub Releases privado** — sem loja
13. **Mobile reutiliza 100% do código** (Fase 5)
14. **Soft delete sincronizado** com período de retenção (30 dias na "Lixeira")
15. **Backoff exponencial** em rate limit do Trello
16. **Sync incremental** com `?since=` no Trello API
17. **Conflitos sempre logados** em `sync_log` pra auditoria
18. **Documentos gerados são local-only** (PDFs ficam no disco do device que gerou)

---

## 11. Riscos e Mitigações

| Risco | Mitigação |
|---|---|
| Rate limit Trello (300 req/10s) | Sync incremental (`since=`), backoff exponencial, mínimo 30s entre syncs |
| Trello fora do ar | App funciona 100% offline; resume sync ao voltar |
| Conflito de edição (PC vs celular) | LWW por campo + log + banner de aviso |
| Edição manual no Trello fora dos marcadores | Marcadores isolam conteúdo do app; texto externo é preservado |
| Ela editar **dentro** dos marcadores manualmente | Próxima sync sobrescreve; documentar pra ela não fazer |
| Doc Jusfy indisponível | Interface plugável; MVP gera PDF local sem Jusfy |
| Build Android imaturo (Tauri 2) | Fase 5, depois do desktop estável |
| `.db` corrompido | Backup automático ao iniciar; export manual via UI |
| Auto-updater quebrar | Fallback: download manual do `.deb` |
| Card criado manualmente no Trello sem marcador | Wizard de "importação assistida" detecta e oferece adoção |
| Cliente excluído num device, ainda visível em outro | Soft delete propaga via `closed: true` no card |
| Relógio do celular dessincronizado (afeta LWW) | Usa `Date.now()` confiando no SO; baixo risco com tempo médio sincronizado por NTP |
| Credenciais Trello vazarem | Config local, não vai pro bundle; rotação via tela Settings |

---

## 12. Checklist de Testes Multi-Device

Validar antes de entregar pra ela. Use **PC + celular** (ou dois perfis Linux com configs diferentes).

### 12.1. Sincronização básica

- [ ] Criar cliente no PC → aparece no celular após sync
- [ ] Editar email no PC → aparece atualizado no celular
- [ ] Criar cliente no celular → aparece no PC
- [ ] Editar nome do cliente no app → título do card no Trello atualiza
- [ ] Editar telefone do cliente no app → descrição do card no Trello atualiza, texto fora dos marcadores intocado

### 12.2. Sincronização via Trello (sem app)

- [ ] Mover card no Trello web → app detecta novo `status_atual` no próximo pull
- [ ] Editar título do card no Trello web → app detecta nova `nome` do cliente
- [ ] Adicionar texto manual fora dos marcadores → texto preservado após próxima sync do app

### 12.3. Conflitos

- [ ] Editar mesmo campo no PC e celular (offline) → após reconectar, vence o de timestamp maior; log criado
- [ ] Editar campos diferentes no PC e celular simultaneamente → ambos persistem, sem conflito
- [ ] Verificar banner de conflito aparecendo no detalhe do cliente
- [ ] Botão "Reverter" funciona e propaga novo valor

### 12.4. Offline

- [ ] Desligar wifi, criar cliente, editar campos → tudo funciona, indicador mostra "pendente"
- [ ] Religar wifi → sync automática dispara, pendentes vão pro Trello
- [ ] Desligar wifi durante sync ativa → app não trava, retoma quando voltar

### 12.5. Transições

- [ ] Mover card pra "Cliente Convertido" no PC → no próximo pull, card aparece em "Coleta de Documentos" do board de casos
- [ ] Mover card pra "Cliente Convertido" no Trello web (sem app) → idem, próximo pull cria no board de casos

### 12.6. Soft delete

- [ ] Excluir cliente no PC → some da lista, vai pra "Lixeira"
- [ ] Card no Trello é arquivado com label "Excluído"
- [ ] Celular detecta e remove da lista também
- [ ] Restaurar da Lixeira → reaparece em ambos devices

### 12.7. First-run em device novo

- [ ] Instalar no celular (SQLite vazio) → wizard pede credenciais
- [ ] Full pull importa todos os clientes existentes
- [ ] Marcadores `jusfy-signer:start` são reconhecidos; cards sem marcador entram em "importação assistida"

### 12.8. Documentos

- [ ] Gerar contrato-honorarios pra um cliente → PDF criado, registro em `documentos_gerados`
- [ ] Anexar ao Trello → arquivo aparece nos anexos do card
- [ ] PDFs gerados no PC NÃO aparecem no histórico do celular (esperado: local-only)

### 12.9. Templates

- [ ] Adicionar novo `.txt` em `~/.config/jusfy-signer/templates/` + entrada no manifest → app reconhece após reabrir
- [ ] Variáveis `{{cliente.nome}}`, `{{advogada.oab}}`, `{{extras.valor}}` substituem corretamente

### 12.10. Edge cases

- [ ] Cliente sem email/telefone → card é criado, descrição omite linhas vazias
- [ ] Renda mensal com texto livre ("não declarada") → aceita, gera PDF de hipossuficiência mesmo assim com aviso
- [ ] Trocar API key do Trello → sync passa a funcionar com nova key sem perder dados locais

---

## 13. O que precisa do humano

Tudo configurável via UI do app. Nada hardcoded:

- [ ] Dados profissionais dela (Configurações → Dados da Advogada)
- [ ] API key + token Trello (Configurações → Trello, com link de instruções)
- [ ] Mapeamento de listas (auto-detectado, ajuste manual se precisar)
- [ ] API key Jusfy (Configurações → Jusfy, quando disponível)
- [ ] Modelos `.docx`/`.pdf` dela → ela cola texto na tela "Gerenciar Templates" e marca variáveis com sintaxe `{{cliente.nome}}`
- [ ] Pareamento de devices (no celular: importar `config.json` do PC via QR code ou copiar manualmente)

---

## 14. Como pedir pra mim executar

Quando quiser que eu implemente em ambiente local (Claude Code ou similar), use:

> "Roda o plano. Comece pela Fase 1, no diretório `~/projetos/jusfy-signer`."

Eu sigo este documento como referência canônica. Pauso entre fases pra você testar e validar com o checklist da Seção 12.

Sub-comandos úteis:
- "Pula pra Fase 2 sem buildar"
- "Roda só o checklist da Seção 12.3 (conflitos)"
- "Mostra o estado do sync_log do meu SQLite"
