# GolPulse MarketBoard

Painel de análise de futebol ao vivo e pré-live. **iSports** é a fonte esportiva principal e **Sportmonks** é a fonte secundária automática para conferência e contingência. **Cloudbet Feed** fornece odds decimais; **OpenAI** interpreta somente os dados recebidos e não inventa informações ausentes.

O painel valida a atualidade dos dados, cruza as fontes esportivas quando ambas cobrem a partida e bloqueia sinais quando as informações estão atrasadas ou conflitantes. O score mínimo de elegibilidade é **75/100**; ele mede a qualidade dos critérios configurados e não representa probabilidade garantida de acerto. Dicas da IA abaixo de 75 ficam como observação, sem sinal acionável.

## Cloudbet Feed API

Foi criado um adaptador de servidor para consultar eventos de futebol e os mercados disponíveis de Match Odds, Asian Handicap e Total Goals. O adaptador normaliza seleções habilitadas, odds decimais, parâmetros de linha e estado do evento. Não cria volume, liquidez ou spread quando o provedor não os fornece.

A tela principal já foi substituída por um radar Black de odds Cloudbet, com filtros pré-live/ao vivo, mercados 1X2/handicap/totais, placares das fontes esportivas e painel de dicas OpenAI. As rotinas legadas de Polymarket ainda existem no código e serão removidas na limpeza final; não são usadas pelo novo painel principal. A validação de ponta a ponta ainda depende de uma chave ativa e de testes no ambiente Lovable.

A Feed API oficial usa `https://sports-api.cloudbet.com/pub/v2/odds` e autenticação no cabeçalho `X-API-Key`. Consulte https://www.cloudbet.com/api/ para detalhes e cobertura da conta.

**Live app**: https://golpulse-marketboard.lovable.app

## Secrets do servidor

Configure somente no ambiente/Secrets do servidor Lovable:

- `ISPORTS_API_KEY`
- `LOVABLE_API_KEY` e `UDC_SPORTMONKS_API_KEY`, gerenciados pela conexão Sportmonks
- `CLOUDBET_API_KEY`, chave nova da Feed API Cloudbet

Nunca coloque credenciais no frontend, em arquivos versionados ou em mensagens públicas. Se uma chave Cloudbet já foi compartilhada em conversa ou outro local público, revogue-a e gere outra antes de configurar o Secret.

## Desenvolvimento

```sh
npm install
npm run dev
npm test
npm run lint
npm run build
```

As alterações feitas no branch conectado do GitHub sincronizam com o editor Lovable; publicar a aplicação no Lovable é uma etapa separada.
