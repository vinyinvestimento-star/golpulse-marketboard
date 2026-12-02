# GolPulse MarketBoard

Painel de mercados de futebol ao vivo da Polymarket, utilizando exclusivamente **iSports** como fonte de dados esportivos.

O painel valida a atualidade dos dados e bloqueia sinais quando as informações estão atrasadas ou incompletas. O score mínimo de elegibilidade é 70/100; ele mede os critérios configurados do mercado e não representa uma probabilidade garantida de acerto.

**Live app**: https://golpulse-marketboard.lovable.app

## Secret do servidor

Configure somente no ambiente/Secrets do servidor Lovable:

- `ISPORTS_API_KEY`

Nunca coloque essa credencial no código do frontend, em arquivos versionados ou em mensagens públicas.

## Desenvolvimento

```sh
npm install
npm run dev
npm test
npm run lint
npm run build
```

As alterações feitas no branch principal do GitHub sincronizam com o editor Lovable; publicar a aplicação no Lovable é uma etapa separada.
