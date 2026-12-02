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
 */
export function abrirConvite(ctx = {}) {
  const lugar = document.getElementById("convite-lugar");
  if (!lugar || document.getElementById(ID)) return;
  const el = document.createElement("aside");
  el.id = ID;
  el.className = "convite";
  el.setAttribute("aria-label", "Conheça o JUES");
  // Curto de propósito: uma pergunta que o advogado já se faz, a resposta em
  // uma linha e um botão só. O resto o JUES conta.
  el.innerHTML = `
    <img class="convite-logo" src="/public/logos/jues.png" alt="" width="34" height="36">
    <p class="convite-texto"><strong>Como cada desembargador decide?</strong>
      <span>O JUES mostra. Advogado da OAB/ES tem 15 dias grátis.</span></p>
    <a class="botao botao-principal botao-pequeno convite-cta" href="${JUES.site("convite")}" target="_blank" rel="noopener noreferrer">
      Ver no JUES ${icone("externo")}</a>
    <button type="button" class="botao-icone convite-x" aria-label="Fechar o aviso">${icone("fechar")}</button>`;
  el.querySelector(".convite-x").addEventListener("click", () => {
    el.remove();
    document.getElementById("q")?.focus({ preventScroll: true });
  });
  lugar.appendChild(el);
}
