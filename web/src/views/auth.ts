import { erroTexto, t } from "../i18n";
import { estado, postar, type Usuario } from "../state";
import { $, marca, seletorIdioma, toast } from "../ui";
import { quadro } from "./scenes";

export const campo = (
  id: string,
  rotulo: string,
  tipo: string,
  auto: string,
  dica = "",
) =>
  `<div class="campo"><label for="${id}">${rotulo}</label><input id="${id}" type="${tipo}" autocomplete="${auto}" />${dica ? `<small>${dica}</small>` : ""}</div>`;

/** Moldura das telas sem sessão: tira de filme, marca e idioma. */
export function molduraAuth(conteudo: string) {
  $("#app").innerHTML = `<main class="auth">
    <div class="auth-tira" aria-hidden="true">${[0, 3, 4, 2].map(quadro).join("")}</div>
    <section>
      <div class="auth-topo">${marca()}${seletorIdioma()}</div>
      ${conteudo}
    </section></main>`;
}

export function telaEntrar(cadastro: boolean, aoEntrar: () => Promise<void>) {
  molduraAuth(`<h1>${t(cadastro ? "auth.signup" : "auth.signin")}</h1>
      <p class="apoio">${t(cadastro ? "auth.signup.sub" : "auth.signin.sub")}</p>
      <form id="form-auth" novalidate>
        ${cadastro ? campo("nome", t("auth.name"), "text", "name") : ""}
        ${campo("email", t("auth.email"), "email", "email")}
        ${campo("senha", t("auth.password"), "password", cadastro ? "new-password" : "current-password", cadastro ? t("auth.password.hint") : "")}
        <p class="erro-campo" id="erro-auth" role="alert"></p>
        <button class="btn btn-accent btn-grande" type="submit">${t(cadastro ? "auth.signup" : "auth.signin")}</button>
      </form>
      ${cadastro ? "" : `<p class="apoio"><a href="#/esqueci">${t("auth.forgot")}</a></p>`}
      <p class="apoio">${t(cadastro ? "auth.have" : "auth.none")}
        <a href="#/${cadastro ? "entrar" : "cadastro"}">${t(cadastro ? "auth.signin" : "auth.signup")}</a></p>`);

  $("#form-auth").addEventListener("submit", async (e) => {
    e.preventDefault();
    const valor = (id: string) =>
      document.querySelector<HTMLInputElement>(`#${id}`)?.value.trim() ?? "";
    const corpo = {
      nome: valor("nome"),
      email: valor("email"),
      senha: $<HTMLInputElement>("#senha").value,
    };
    const emailOk = /^\S+@\S+\.\S+$/.test(corpo.email);
    const valido = cadastro
      ? corpo.nome.length >= 2 && emailOk && corpo.senha.length >= 8
      : emailOk && corpo.senha.length > 0;
    if (!valido) {
      $("#erro-auth").textContent = erroTexto(
        cadastro ? "invalid_signup" : "invalid_login",
      );
      return;
    }
    try {
      const r = await postar<{ usuario: Usuario }>(
        `/api/auth/${cadastro ? "cadastro" : "entrar"}`,
        corpo,
      );
      estado.usuario = r.usuario;
      await aoEntrar();
      toast(
        t("auth.hello", {
          nome: r.usuario.nome.split(" ")[0],
          n: r.usuario.creditos,
        }),
      );
    } catch (err) {
      $("#erro-auth").textContent = (err as Error).message;
    }
  });
}
