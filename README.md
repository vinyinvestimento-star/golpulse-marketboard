# GolPulse MarketBoard

Painel de mercados de futebol ao vivo da Polymarket, com dados esportivos de duas fontes:

- **iSports** — provedor principal.
- **Sportmonks Football API v3** — provedor secundário/fallback.

O fluxo de futebol não utiliza API-Football. O painel aplica validação de partidas, reconciliação entre fontes e bloqueia sinais quando os dados estão atrasados ou conflitantes. O score mínimo de elegibilidade é 70/100; ele mede os critérios configurados do mercado e não representa uma probabilidade garantida de acerto.

**Live app**: https://golpulse-marketboard.lovable.app

## Secrets do servidor

Configure somente no ambiente/Secrets do servidor Lovable:

- `ISPORTS_API_KEY`
- `SPORTMONKS_API_TOKEN`

Nunca coloque essas credenciais no código do frontend, em arquivos versionados ou em mensagens públicas. A cobertura do endpoint de livescores do Sportmonks depende do plano contratado.

## Desenvolvimento

```sh
npm install
npm run dev
npm test
npm run lint
npm run build
```

As alterações feitas no branch principal do GitHub sincronizam com o editor Lovable; publicar a aplicação no Lovable é uma etapa separada.
