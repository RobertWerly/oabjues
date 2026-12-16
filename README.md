# Busca de Jurisprudência — OAB/ES

Página de pesquisa de jurisprudência do TJES, penal e cível, para o site da OAB-ES,
servida pelo acervo do **JurimetriaES**.

**HTML, CSS e JavaScript de navegador. Sem build, sem `npm install`.**
Copiou os arquivos para o servidor, está no ar.

---

## O que é de quem

```
├─ PARA O PORTAL DA OAB ─────────────────────────────────────────────
│  index.html      a busca            → servida em  /
│  acordao.html    um acórdão         → servida em  /acordao/{id}
│  .htaccess       as duas rotas acima, para Apache
│  assets/         CSS e JS das páginas (sem Bootstrap, sem Font Awesome)
│  public/         logos
│  bff/            o intermediário que guarda a chave e assina (PHP)
│
├─ SÓ DO PROTÓTIPO NA VERCEL — NÃO COPIAR PARA O PORTAL ─────────────
│  api/            o mesmo BFF, em Node (ver api/README.md)
│  vercel.json     rotas do deploy na Vercel
│  .vercelignore   mantém o .php fora do deploy da Vercel
```

O protótipo publicado (`jurimetriaoabes.com`; `oabjues.vercel.app` e o www redirecionam para ele) usa a metade de baixo porque a
Vercel não roda PHP. No portal da OAB o papel inteiro é do
`bff/jurisprudencia.php`, e a pasta `api/` não deve existir lá.

A divisão que faz a segurança valer: **a OAB fica com a página, o BFF e a
chave; o JurimetriaES fica com a API, o banco e o motor de busca.** A OAB
assina as chamadas; quem lê o acervo é o JurimetriaES. Se a chave vazar, ela é
revogada de um lado só e nada mais muda.

**`busca` e `recentes` só respondem a quem passou pela porta.** Quando a
identificação (CPF + inscrição) dá `valido`, o BFF devolve junto uma sessão
assinada que vale 2 horas. A página a guarda numa variável — sem cookie, sem
`localStorage`, sem `sessionStorage` — e a manda no cabeçalho
`x-oabjus-sessao`. Recarregou, a sessão some e a porta pergunta de novo. Sem
ela, o BFF responde `401 {"campo": "sessao"}` sem chamar a API. `acordao`
continua aberto por id (ids só saem dessas duas rotas), e o link de um
acórdão aberto em outra aba funciona. Os dois BFFs (PHP e Node) emitem e
aceitam o mesmo bilhete, derivado de `OABJUS_SEGREDO` — nada novo a
configurar.

---

## Os endereços

| endereço | página |
|---|---|
| `/` | a busca |
| `/acordao/{id}` | um acórdão, com inteiro teor |

Sem extensão e sem query. `/index.html` e `/acordao.html` redirecionam para a
forma limpa, para o mesmo conteúdo não existir em dois endereços. A página do
acórdão ainda **lê** `?id=…`, para link antigo que alguém tenha guardado não
virar 404 — mas é só leitura: o endereço que ela gera é o limpo.

---

## Publicar no portal

1. **Copie** `index.html`, `acordao.html`, `.htaccess`, `assets/`, `public/` e
   `bff/` (inclusive o `.htaccess` de dentro de `bff/`, que é outro e bloqueia
   arquivo oculto na pasta).

   As páginas esperam ficar na **raiz do site** — é o caso de um subdomínio.
   Os caminhos de `assets/`, `public/` e do BFF são **absolutos** (`/assets/…`),
   e precisam ser: a página do acórdão vive em `/acordao/{id}`, e um caminho
   relativo ali resolveria para `/acordao/assets/…`, que não existe.

   Para publicar numa subpasta em vez de um subdomínio, os caminhos das duas
   páginas viram relativos de novo e a `<meta name="oabjus-bff">` passa a
   apontar o PHP — veja o passo 3.

2. **Configure as três variáveis** no processo PHP — nunca no código, nunca
   no Git. Os valores reais chegam por canal fechado, junto com a chave:

   | variável | valor |
   |---|---|
   | `OABJUS_URL` | endereço da API (chega com a chave) |
   | `OABJUS_CHAVE` | identificador da chave |
   | `OABJUS_SEGREDO` | segredo correspondente |

   **Renomear `bff/.env.example` para `.env` não funciona** — o PHP não
   carrega `.env` sozinho, e o arquivo ficaria dentro da pasta publicada. O
   `.env.example` traz o trecho pronto para Apache (`SetEnv`), PHP-FPM
   (`env[...]`) e nginx (`fastcgi_param`), com as pegadinhas de cada um.

3. **Diga à página onde o BFF está**, se ele não ficar ao lado dela.
   Descomente no `<head>` das duas páginas:

   ```html
   <meta name="oabjus-bff" content="/servicos/jurisprudencia-bff.php">
   ```

   Sem isso o caminho é relativo à página — numa subpasta, aponta para um
   lugar que não existe e tudo responde 404 sem dizer por quê.

4. **Confira** pelo próprio servidor:

   ```
   curl "https://<portal>/bff/jurisprudencia.php?rota=vocabulario&recurso=habeas_corpus"
   ```

   | resposta | significado |
   |---|---|
   | JSON com câmaras e assuntos | está certo |
   | `{"erro":"...não configurado"}` | as variáveis não chegaram ao PHP |
   | o código-fonte PHP na tela | o `.php` não está sendo executado |

   A página já sobe falando com o acervo; `?demo=1` mostra a interface com
   dados fictícios, sem tocar no serviço.

### Embutir no template do portal

Nas duas páginas:

- a folha é uma só, `assets/css/oab.css`, e **não depende de Bootstrap**: toda
  regra fica sob `.oabj` (os tokens, sob o `<html data-tema>`), então ela convive
  com o Bootstrap 5.3.3 do portal sem as duas brigarem. Ao embutir, ponha a
  classe `oabj` no elemento que envolve a página;
- os ícones são SVG desenhados no próprio código (`assets/js/icones.js`), sem
  Font Awesome; as fontes (Source Serif 4, Public Sans, IBM Plex Mono) vêm
  do Google Fonts pelo `<link>` do `<head>`;
- o tema (claro, papel, escuro) e o tamanho da letra do acórdão ficam no
  `localStorage` (`oabjus-tema`, `oabjus-letra`): só essas duas palavras,
  nada da pessoa nem da busca. O script pequeno do `<head>` aplica o tema
  antes de pintar; leve-o junto;
- `assets/` e `public/` são referenciados por **caminho relativo** — mudou a
  página de pasta, ou os arquivos vão junto, ou os caminhos viram absolutos;
- o JavaScript é **módulo ES** (`<script type="module">`); se o portal tiver
  CSP, `script-src` precisa admitir os arquivos de `assets/js/`.

As cores são as da OAB: o azul Pantone 301 C (`#0B3D73`), o vermelho da
marca (`#C42529`) e as faixas da bandeira do Espírito Santo, em variáveis no
topo de `assets/css/oab.css`, uma vez por tema.

---

## O que a API entrega

Por acórdão: **número do processo, data de julgamento, magistrado, câmara,
assunto, resultado e o inteiro teor** — o texto do tribunal, verbatim, já na
listagem. Abrir o acórdão não custa segunda requisição. O assunto é o
**canônico**: o mesmo valor que o filtro oferece.

Vem também **quantos acórdãos a resposta contém** e **em quantas páginas** —
o número entregue, capado no teto de 200; nunca o tamanho do acervo.

**Não são devolvidos**, e não existem no contrato: dados de jurimetria,
perfil decisório, teses, classificações, resumos gerados por IA, facetas ou
contagens do acervo.

### Rotas (todas exigem assinatura — o BFF cuida disso)

| método | rota | devolve |
|---|---|---|
| `POST` | `/busca` | resultados da pesquisa |
| `GET` | `/recentes/{recurso}` | os últimos acórdãos (7 dias) |
| `GET` | `/acordao/{id}` | um acórdão, com inteiro teor |
| `GET` | `/vocabulario?recurso={recurso}` | valores aceitos pelos filtros e as bordas do período |

### O cível (16/12/2026)

O cível entra nos mesmos termos do penal: os mesmos campos por acórdão, a mesma porta, a mesma cota e o mesmo teto de 200.

- `GET /vocabulario?ramo=todos` devolve todos os recursos, cada um com `ramo` (`penal` ou `civel`). Sem `ramo=todos`, a
  lista é só a penal: a página antiga, que alguém ainda tenha no portal, continua igual.
- Recursos cíveis: Apelação Cível, Agravo de Instrumento, Recurso Inominado, Apelação / Remessa Necessária, Remessa
  Necessária, Mandado de Segurança e Conflito de Competência.
- No cível, a busca vai sempre numa **área** (Consumidor, Família…), como no JUES. Com recurso cível, o
  `/vocabulario` devolve `areas: [{nome, palavras?}]`, do mais julgado ao menos e sem número. `?area=` recorta as outras
  listas. Na `/busca`, `area` só vale com recurso cível.
- No cível, o desembargador vem sempre com `camara: null`: não há cadastro de titulares.
- **Para o portal:** recopie `index.html`, `assets/` e `bff/`. O BFF passou a deixar atravessar `ramo` e `area` no
  `/vocabulario` (o PHP precisa da extensão `mbstring`, que vem em quase todo servidor).

### Limites

- **200 resultados por pesquisa** (10 páginas de 20); além disso, refine os
  filtros.
- **Tipo de recurso é obrigatório** — uma pesquisa não cruza recursos.
- Assunto, comarca, câmara e desembargador aceitam **um valor cada**.
- O `/vocabulario` devolve o desembargador como `{nome, camara}` — a câmara que
  ele **compõe hoje**, e são quatro titulares por câmara. `camara: null` é
  convocado ou substituto: julgou, mas não compõe. É assim que o seletor da
  página se separa, na mesma ordem em que a API entrega.
- **Período é opcional.** Em branco, a busca é a mesma de sempre. Preenchido,
  vai em `AAAA-MM-DD`, com as duas pontas inclusivas e qualquer uma delas
  sozinha ("de tal data em diante", "até tal data"). O `/vocabulario` devolve
  `periodo: {min, max}` — o acórdão mais antigo e o mais novo **do recurso
  escolhido**, que é o que a página usa como borda do calendário.
- A lista de últimos acórdãos **não** aceita período: a janela de 7 dias é
  fixada pelo servidor.

---

## Onde mexer

| para mudar | mexa em |
|---|---|
| cor, espaçamento, tamanho | `assets/css/oab.css` — variáveis no topo, por tema |
| os temas e o tamanho da letra | `assets/js/tema.js` |
| um ícone | `assets/js/icones.js` |
| texto de rótulo ou aviso | `index.html` e `assets/js/jurisprudencia.js` |
| endereço do BFF | a `<meta name="oabjus-bff">` no `<head>` das duas páginas |
| as rotas limpas | `.htaccess` da raiz (Apache) e `vercel.json` (protótipo) |
| o que aparece no cartão | função `cartao()` em `assets/js/jurisprudencia.js` |
| os grupos do seletor de desembargador | função `encherMagistrados()` no mesmo arquivo |
| a página do acórdão | `acordao.html` e `assets/js/acordao.js` |

---

## Suporte

Dúvidas sobre a API, a chave ou o acervo: JurimetriaES.
