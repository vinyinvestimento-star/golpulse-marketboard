# GolPulse MarketBoard

Painel de análise de futebol ao vivo e pré-live. **iSports** é a fonte esportiva principal e **Sportmonks** é a fonte secundária automática para conferência e contingência.

O painel valida a atualidade dos dados, cruza as fontes quando ambas cobrem a partida e bloqueia sinais quando as informações estão atrasadas ou conflitantes. O score mínimo de elegibilidade é **75/100**; ele mede a qualidade dos critérios configurados e não representa probabilidade garantida de acerto.

## Integração de odds em andamento

A migração do provedor de mercados para **Cloudbet Feed API** está em andamento. O painel ainda contém partes da integração anterior; não considere a troca concluída até a implementação do adaptador, validação dos mercados e publicação no Lovable.

A Feed API oficial usa o endpoint `https://sports-api.cloudbet.com/pub/v2/odds` e autenticação no cabeçalho `X-API-Key`. Consulte https://www.cloudbet.com/api/ para os endpoints e mercados disponíveis para sua conta.

**Live app**: https://golpulse-marketboard.lovable.app

## Secrets do servidor

Configure somente no ambiente/Secrets do servidor Lovable:

- `ISPORTS_API_KEY`
- `LOVABLE_API_KEY` e `UDC_SPORTMONKS_API_KEY`, gerenciados pela conexão Sportmonks
- `CLOUDBET_API_KEY`, chave nova da Feed API Cloudbet

Nunca coloque essas credenciais no código do frontend, em arquivos versionados ou em mensagens públicas. Se uma chave Cloudbet já foi compartilhada em conversa ou outro local público, revogue-a e gere outra antes de configurar o Secret.

## Desenvolvimento

```sh
npm install
npm run dev
npm test
npm run lint
npm run build
```

As alterações feitas no branch conectado do GitHub sincronizam com o editor Lovable; publicar a aplicação no Lovable é uma etapa separada.
