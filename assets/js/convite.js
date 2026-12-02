// ============================================================================
// O CONVITE DO JUES, DEPOIS QUE A INSCRIÇÃO É CONFERIDA.
//
// Era um diálogo por cima da busca. Agora é uma faixa acima da lista, que se
// fecha num clique: quem só quer pesquisar não precisa tirar nada da frente, e
// a busca é a primeira coisa que se vê (o estudo anti-slop pede «nada
// sobreposto», e um modal no primeiro uso era isso).
//
// O texto não promete o que esta busca não entrega. O acervo aqui é o texto
// do tribunal, na íntegra e sem análise: nada de taxa de concessão, perfil de
// desembargador ou tese. Essa é a diferença que justifica o cadastro no JUES.
//
// Nada é guardado: a faixa volta na próxima visita, como a porta.
// ============================================================================
import { JUES } from "./jues.js";
import { icone } from "./icones.js";

const ID = "convite-jues";

/**
 * Mostra o convite em `#convite-lugar`. Chamado uma vez, depois do `valido`.
 *
 * @param {{recursos?: number}} ctx  quantos recursos a página carregou, para o
 *        texto falar do acervo real; sem o número, a frase não cita número.
 */
export function abrirConvite(ctx = {}) {
  const lugar = document.getElementById("convite-lugar");
  if (!lugar || document.getElementById(ID)) return;
  const classes = ctx.recursos > 0 ? `${ctx.recursos} classes recursais criminais` : "as classes recursais criminais";

  const el = document.createElement("aside");
  el.id = ID;
  el.className = "convite";
  el.setAttribute("aria-label", "Sobre a parceria com o JUES");
  el.innerHTML = `
    <span class="convite-marcas" aria-hidden="true">
      <img src="/public/logos/jues.png" alt="" width="36" height="36">
    </span>
    <div class="convite-texto">
      <p><strong>Inscrição conferida.</strong> Esta busca abre o inteiro teor do TJES em ${classes}, como o tribunal publicou.
        Taxa de concessão e perfil de cada desembargador ficam no JUES.</p>
      <p>Advogado inscrito na OAB/ES tem 15 dias de acesso integral ao JUES no cadastro.</p>
    </div>
    <div class="convite-acoes">
      <a class="botao botao-contorno botao-pequeno" href="${JUES.cadastro("convite")}" target="_blank" rel="noopener noreferrer">
        Conhecer o JUES ${icone("externo")}</a>
      <button type="button" class="botao-icone convite-x" aria-label="Fechar o aviso">${icone("fechar")}</button>
    </div>`;
  el.querySelector(".convite-x").addEventListener("click", () => {
    el.remove();
    document.getElementById("q")?.focus({ preventScroll: true });
  });
  lugar.appendChild(el);
}
