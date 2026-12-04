# GolPulse MarketBoard

Painel de mercados de futebol ao vivo da Polymarket, utilizando **iSports** como fonte principal e **Sportmonks** como reserva automática.

O painel valida a atualidade dos dados, cruza as fontes quando ambas cobrem a partida e bloqueia sinais quando as informações estão atrasadas ou conflitantes. O score mínimo de elegibilidade é 70/100; ele mede os critérios configurados do mercado e não representa uma probabilidade garantida de acerto. A cobertura da Sportmonks depende das ligas incluídas no plano da conta conectada.

**Live app**: https://golpulse-marketboard.lovable.app

## Secrets do servidor

Configure somente no ambiente/Secrets do servidor Lovable:

- `ISPORTS_API_KEY`
- `LOVABLE_API_KEY` e `UDC_SPORTMONKS_API_KEY`, gerenciados pela conexão Sportmonks

Nunca coloque essas credenciais no código do frontend, em arquivos versionados ou em mensagens públicas.

## Desenvolvimento

```sh
npm install
npm run dev
npm test
npm run lint
npm run build
```

As alterações feitas no branch principal do GitHub sincronizam com o editor Lovable; publicar a aplicação no Lovable é uma etapa separada.
