import { erroTexto, idioma, t } from "../i18n";
import { api, estado, postar } from "../state";
import { $, toast } from "../ui";
import { campo, molduraAuth } from "./auth";

const voltar = () =>
  `<p class="apoio"><a href="#/entrar">${t("reset.back")}</a></p>`;

function formulario(
  titulo: string,
  apoio: string,
  campos: string,
  acao: string,
  enviar: () => Promise<void>,
) {
  molduraAuth(`<h1>${titulo}</h1>
    <p class="apoio">${apoio}</p>
    <form id="form-senha" novalidate>${campos}
      <p class="erro-campo" id="erro-auth" role="alert"></p>
      <button class="btn btn-accent btn-grande" type="submit">${acao}</button>
    </form>
    ${voltar()}`);
  const form = $("#form-senha");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const botao = $<HTMLButtonElement>("button[type=submit]", form);
    botao.disabled = true;
    $("#erro-auth").textContent = "";
    try {
      await enviar();
    } catch (err) {
      $("#erro-auth").textContent = (err as Error).message;
    }
    botao.disabled = false;
  });
}

export function telaEsqueci() {
  formulario(
    t("forgot.title"),
    t("forgot.sub"),
    campo("email", t("auth.email"), "email", "email"),
    t("forgot.submit"),
    async () => {
      const email = $<HTMLInputElement>("#email").value.trim();
      if (!/^\S+@\S+\.\S+$/.test(email))
        throw new Error(erroTexto("invalid_email"));
      await postar("/api/auth/esqueci", { email, idioma: idioma() });
      $("#form-senha").outerHTML =
        `<p class="aviso" role="status">${t("forgot.sent")}</p>`;
    },
  );
}

export function telaRedefinir(token: string) {
  const senha = (id: string, rotulo: string, dica = "") =>
    campo(id, rotulo, "password", "new-password", dica);
  formulario(
    t("reset.title"),
    t("reset.sub"),
    senha("senha", t("reset.title"), t("auth.password.hint")) +
      senha("confirmacao", t("reset.confirm")),
    t("reset.submit"),
    async () => {
      const nova = $<HTMLInputElement>("#senha").value;
      if (nova.length < 8) throw new Error(erroTexto("invalid_password"));
      if (nova !== $<HTMLInputElement>("#confirmacao").value)
        throw new Error(erroTexto("password_mismatch"));
      await postar("/api/auth/redefinir", { token, senha: nova });
      // A troca derruba as sessões da conta; confere se a deste navegador caiu.
      if (!(await api("/api/auth/eu").catch(() => null))) {
        estado.usuario = null;
        estado.jobs = [];
      }
      location.hash = "#/entrar";
      toast(t("reset.done"));
    },
  );
}
