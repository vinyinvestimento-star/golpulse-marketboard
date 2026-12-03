# GolPulse MarketBoard

Painel de análise de futebol ao vivo e pré-live. **iSports** é a fonte esportiva principal e **Sportmonks** a secundária para conferência e contingência. **The Odds API** fornece odds decimais de diferentes casas; **OpenAI** interpreta somente os dados recebidos.

O painel bloqueia sinais quando dados estão atrasados ou conflitantes. O score mínimo é **75/100** e mede a qualidade da evidência, não a probabilidade garantida de acerto.

## The Odds API
Integração server-side com API v4, mercados `h2h` (1X2), `spreads` (handicap) e `totals` (mais/menos gols). Agrega casas retornadas nas regiões configuradas, com odds decimais. Eventos com início passado são classificados como ao vivo. Odds com atualização superior a 10 minutos não são exibidas.

A lista padrão consulta Brasil, Premier League, La Liga, Serie A, Bundesliga, Ligue 1 e Champions League. A cobertura depende do plano e das casas disponíveis. Região padrão: `eu`, para controlar o consumo do plano gratuito. A consulta de odds é manual (botão Atualizar); isso evita gastar créditos em polling automático. A resposta mostra o saldo de créditos quando o provedor o informa. Para adicionar regiões, altere `THE_ODDS_API_REGIONS`, lembrando que cada região/mercado aumenta o consumo.

Documentação: https://the-odds-api.com/liveapi/guides/v4/
App: https://golpulse-marketboard.lovable.app

## Secrets do servidor
Configure no Lovable Secrets: `ISPORTS_API_KEY`, `THE_ODDS_API_KEY` e as credenciais Sportmonks gerenciadas pela conexão. Opcional: `THE_ODDS_API_SPORT_KEYS` e `THE_ODDS_API_REGIONS`. Nunca exponha chaves no frontend ou em arquivos versionados.

## Desenvolvimento
```sh
npm install
npm run dev
npm test
npm run lint
npm run build
```
A sincronização do GitHub com Lovable e a publicação são etapas separadas.
