# Diagramas — Jusfy Signer

## 1. Arquitetura geral

```mermaid
graph TB
    PC[💻 PC Linux<br/>Jusfy Signer]
    Cel[📱 Celular Android<br/>Jusfy Signer]
    DBA[(SQLite Local A)]
    DBB[(SQLite Local B)]
    Trello[☁️ Trello API<br/>Fonte canônica]
    Jusfy[✍️ Jusfy API<br/>Assinatura digital]
    PDF[📄 PDFs locais]

    PC <--> DBA
    Cel <--> DBB
    DBA <-.sync.-> Trello
    DBB <-.sync.-> Trello
    PC -.gera.-> PDF
    Cel -.gera.-> PDF
    PC -.envia.-> Jusfy
    Cel -.envia.-> Jusfy
```

## 2. Fluxo de sincronização (sync())

```mermaid
flowchart TD
    Start([App abre ou timer 5min]) --> CheckOnline{Online?}
    CheckOnline -->|Não| Wait[Aguarda voltar online]
    Wait --> Start
    CheckOnline -->|Sim| Pull

    subgraph Pull[1️⃣ PULL: Trello → SQLite]
        P1[GET cards modificados desde last_pull] --> P2{Cliente existe<br/>local?}
        P2 -->|Não| P3[Cria no SQLite]
        P2 -->|Sim| P4[Compara timestamps<br/>campo a campo]
        P4 --> P5{Remoto<br/>mais novo?}
        P5 -->|Sim| P6[Atualiza local<br/>+ log]
        P5 -->|Não| P7[Mantém local<br/>marca pending_push]
    end

    Pull --> Push

    subgraph Push[2️⃣ PUSH: SQLite → Trello]
        Pu1[Buscar pending_push] --> Pu2{Tem card<br/>no Trello?}
        Pu2 -->|Não| Pu3[Criar card]
        Pu2 -->|Sim| Pu4[Atualizar card<br/>preservando texto manual]
        Pu3 --> Pu5[Marcar synced]
        Pu4 --> Pu5
    end

    Push --> Transitions

    subgraph Transitions[3️⃣ TRANSIÇÕES]
        T1{Card foi pra<br/>Cliente Convertido?} -->|Sim| T2[Criar card no<br/>board de casos]
        T1 -->|Não| T3[Skip]
        T2 --> T4[Atualizar trello_caso_card_id]
    end

    Transitions --> SaveTime[Salva last_pull_at_unix = now]
    SaveTime --> EmitEvent[Emite sync:complete]
    EmitEvent --> End([Pronto])
```

## 3. Resolução de conflito (LWW por campo)

```mermaid
sequenceDiagram
    participant PC as 💻 PC<br/>(SQLite A)
    participant Trello as ☁️ Trello
    participant Cel as 📱 Celular<br/>(SQLite B)

    Note over PC,Cel: T0: Estado inicial — cliente "João" sincronizado
    PC->>PC: Edita telefone = "1111"<br/>timestamp=100
    PC->>Trello: PUSH desc com t=100
    Note over Trello: Telefone: 1111 (t=100)

    Note over Cel: Está offline...
    Cel->>Cel: Edita telefone = "2222"<br/>timestamp=105
    Cel->>Cel: Marca pending_push

    Note over Cel: Volta online
    Cel->>Trello: PULL — recebe Telefone: 1111 (t=100)
    Cel->>Cel: Compara: local t=105 > remoto t=100<br/>→ mantém local "2222"
    Cel->>Trello: PUSH — atualiza Telefone: 2222 (t=105)
    Note over Trello: Telefone: 2222 (t=105)

    Note over PC: Próxima sync do PC...
    PC->>Trello: PULL — recebe Telefone: 2222 (t=105)
    PC->>PC: Compara: local t=100 < remoto t=105<br/>→ atualiza local "2222"<br/>+ log conflict_resolved
    PC->>PC: Banner: "Telefone alterado<br/>em outro dispositivo"
```

## 4. Transição lead → cliente

```mermaid
stateDiagram-v2
    [*] --> NovosLeads: Cliente criado no app
    NovosLeads --> PrimeiroContato: Move pelo app/Trello
    PrimeiroContato --> AnaliseDoc: Move
    AnaliseDoc --> PropostaEnviada: Move
    PropostaEnviada --> ClienteConvertido: 🎯 Move
    PropostaEnviada --> LeadPerdido: Não fechou

    ClienteConvertido --> ColetaDoc: ✨ App detecta na sync<br/>e cria card no board de casos

    state "Board: Funil de Vendas" as Funil {
        NovosLeads
        PrimeiroContato
        AnaliseDoc
        PropostaEnviada
        ClienteConvertido
        LeadPerdido
    }

    state "Board: Gestão de Casos" as Casos {
        ColetaDoc
        AnaliseEstrat
        ColetaDoc --> AnaliseEstrat: ...e segue o fluxo
    }
```

## 5. Estados de sync de um cliente

```mermaid
stateDiagram-v2
    [*] --> synced: Criado e sincronizado
    synced --> pending_push: App edita campo localmente
    pending_push --> synced: Push bem-sucedido
    pending_push --> pending_push: Offline ou rate limit<br/>(retry)

    synced --> pending_pull: Detectado em pull<br/>(remoto mais novo)
    pending_pull --> synced: Aplicado localmente

    pending_push --> conflict: Pull traz mudança no mesmo campo
    conflict --> synced: LWW resolve + log<br/>banner pra usuário

    synced --> [*]: Soft delete<br/>(deleted_at != null)
```
