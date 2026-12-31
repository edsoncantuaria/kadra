/* Cada chave traz [en, pt-BR, es]: o tipo impede tradução faltando. */
const T = {
  "nav.create": ["Create", "Criar", "Crear"],
  "nav.queue": ["Queue", "Fila", "Cola"],
  "nav.library": ["Library", "Biblioteca", "Biblioteca"],
  "nav.main": ["Studio", "Estúdio", "Estudio"],
  "top.showcase": ["Showcase", "Vitrine", "Muestra"],
  "top.workflow": ["Workflow", "Fluxo", "Flujo"],
  "top.privacy": ["Privacy", "Privacidade", "Privacidad"],
  "top.signin": ["Sign in", "Entrar", "Iniciar sesión"],
  "top.open": ["Open studio", "Abrir estúdio", "Abrir estudio"],
  "top.lang": ["Language", "Idioma", "Idioma"],
  "brand.home": ["Kadra home", "Início da Kadra", "Inicio de Kadra"],
  "hero.title": [
    "Still frame in. Moving scene out.",
    "Entra a foto. Sai a cena em movimento.",
    "Entra la foto. Sale la escena en movimiento.",
  ],
  "hero.sub": [
    "Upload a photo, pick a camera move and queue the render. Status arrives live; the file is purged after {h}h.",
    "Envie uma foto, escolha o movimento de câmera e coloque o render na fila. O status chega ao vivo; o arquivo é apagado após {h}h.",
    "Sube una foto, elige el movimiento de cámara y pon el render en la cola. El estado llega en vivo; el archivo se borra tras {h}h.",
  ],
  "hero.cta": [
    "Start rendering",
    "Começar a renderizar",
    "Empezar a renderizar",
  ],
  "hero.install": ["Install app", "Instalar app", "Instalar app"],
  "strip.label": [
    "Camera move preview",
    "Prévia do movimento de câmera",
    "Vista previa del movimiento de cámara",
  ],
  "cam.push": ["Push-in", "Aproximação", "Acercamiento"],
  "cam.orbit": ["Orbit", "Órbita", "Órbita"],
  "cam.pan": ["Slow Pan", "Pan lento", "Paneo lento"],
  "stage.queued": ["Queued", "Na fila", "En cola"],
  "stage.rendering": ["Rendering", "Renderizando", "Renderizando"],
  "stage.ready": [
    "Ready · Auto-delete {h}h",
    "Pronto · Exclusão em {h}h",
    "Listo · Borrado en {h}h",
  ],
  "spec.title": [
    "Built for short turnarounds",
    "Feito para entregas curtas",
    "Hecho para entregas cortas",
  ],
  "spec.queue": [
    "Async webhook queue",
    "Fila assíncrona com webhook",
    "Cola asíncrona con webhook",
  ],
  "spec.queue.p": [
    "Renders run in the background. A signed webhook, with polling as fallback, updates the status; errors refund credits.",
    "O render roda em segundo plano. Um webhook assinado, com polling de reserva, atualiza o status; erro devolve os créditos.",
    "El render corre en segundo plano. Un webhook firmado, con sondeo de respaldo, actualiza el estado; un error devuelve los créditos.",
  ],
  "spec.formats": [
    "9:16 / 16:9 / 1:1 formats",
    "Formatos 9:16 / 16:9 / 1:1",
    "Formatos 9:16 / 16:9 / 1:1",
  ],
  "spec.formats.p": [
    "Vertical, landscape or square, in 5 or 10 seconds, with five camera moves.",
    "Vertical, horizontal ou quadrado, em 5 ou 10 segundos, com cinco movimentos de câmera.",
    "Vertical, horizontal o cuadrado, en 5 o 10 segundos, con cinco movimientos de cámara.",
  ],
  "spec.purge": [
    "Automatic {h}h privacy purge",
    "Exclusão automática em {h}h",
    "Borrado automático en {h}h",
  ],
  "spec.purge.p": [
    "Photo, reference and result are deleted on schedule. Share links expire with them.",
    "Foto, referência e resultado são apagados no prazo. Os links de compartilhamento expiram junto.",
    "Foto, referencia y resultado se borran en el plazo. Los enlaces compartidos caducan con ellos.",
  ],
  "final.title": [
    "The next scene starts with one photo.",
    "A próxima cena começa com uma foto.",
    "La próxima escena empieza con una foto.",
  ],
  "foot.purge": [
    "Files are deleted automatically after {h}h.",
    "Arquivos excluídos automaticamente após {h}h.",
    "Los archivos se borran automáticamente tras {h}h.",
  ],
  "foot.photos": ["Photos from", "Fotos do", "Fotos de"],
  "auth.signin": ["Sign in", "Entrar", "Iniciar sesión"],
  "auth.signin.sub": [
    "Open the studio and pick up the queue.",
    "Abra o estúdio e retome a fila.",
    "Abre el estudio y retoma la cola.",
  ],
  "auth.signup": ["Create account", "Criar conta", "Crear cuenta"],
  "auth.signup.sub": [
    "8 welcome credits, no card required.",
    "8 créditos de boas-vindas, sem cartão.",
    "8 créditos de bienvenida, sin tarjeta.",
  ],
  "auth.name": ["Name", "Nome", "Nombre"],
  "auth.email": ["Email", "E-mail", "Correo"],
  "auth.password": ["Password", "Senha", "Contraseña"],
  "auth.password.hint": [
    "At least 8 characters.",
    "Pelo menos 8 caracteres.",
    "Al menos 8 caracteres.",
  ],
  "auth.have": ["Already registered?", "Já tem conta?", "¿Ya tienes cuenta?"],
  "auth.none": ["No account yet?", "Ainda sem conta?", "¿Sin cuenta?"],
  "auth.hello": [
    "Signed in as {nome}. Balance: {n} credits.",
    "Sessão de {nome}. Saldo: {n} créditos.",
    "Sesión de {nome}. Saldo: {n} créditos.",
  ],
  "auth.forgot": [
    "Forgot password?",
    "Esqueceu a senha?",
    "¿Olvidaste tu contraseña?",
  ],
  "forgot.title": ["Recover access", "Recuperar acesso", "Recuperar acceso"],
  "forgot.sub": [
    "Enter the account email to get a reset link.",
    "Informe o e-mail da conta para receber o link de redefinição.",
    "Indica el correo de la cuenta para recibir el enlace.",
  ],
  "forgot.submit": ["Send reset link", "Enviar link", "Enviar enlace"],
  "forgot.sent": [
    "If an account exists for this email, a reset link is on its way.",
    "Se houver uma conta com este e-mail, um link de redefinição será enviado.",
    "Si existe una cuenta con este correo, se enviará un enlace.",
  ],
  "reset.title": ["New password", "Nova senha", "Contraseña nueva"],
  "reset.sub": [
    "Choose a new password for the account.",
    "Escolha uma nova senha para a conta.",
    "Elige una contraseña nueva para la cuenta.",
  ],
  "reset.confirm": [
    "Confirm password",
    "Confirmar senha",
    "Confirmar contraseña",
  ],
  "reset.submit": ["Save password", "Salvar senha", "Guardar contraseña"],
  "reset.done": [
    "Password updated. Sign in with the new one.",
    "Senha alterada. Entre com a nova senha.",
    "Contraseña actualizada. Inicia sesión con la nueva.",
  ],
  "reset.back": [
    "Back to sign in",
    "Voltar ao login",
    "Volver a iniciar sesión",
  ],
  "account.menu": ["Account menu", "Menu da conta", "Menú de la cuenta"],
  "account.billing": [
    "Credits & Billing",
    "Créditos e cobrança",
    "Créditos y facturación",
  ],
  "account.signout": ["Sign out", "Sair", "Cerrar sesión"],
  "account.low": ["Low balance", "Saldo baixo", "Saldo bajo"],
  "account.balance": ["{n} credits", "{n} créditos", "{n} créditos"],
  "create.title": ["Create", "Criar", "Crear"],
  "create.source": ["1. Source", "1. Origem", "1. Origen"],
  "create.scene": ["2. Scene", "2. Cena", "2. Escena"],
  "create.image": ["Source image", "Imagem de origem", "Imagen de origen"],
  "create.image.add": ["Upload photo", "Enviar foto", "Subir foto"],
  "create.image.hint": [
    "JPG, PNG or WebP · up to 10 MB",
    "JPG, PNG ou WebP · até 10 MB",
    "JPG, PNG o WebP · hasta 10 MB",
  ],
  "create.motion": [
    "Motion reference (optional)",
    "Referência de movimento (opcional)",
    "Referencia de movimiento (opcional)",
  ],
  "create.motion.add": [
    "Upload short video",
    "Enviar vídeo curto",
    "Subir video corto",
  ],
  "create.motion.hint": [
    "MP4, WebM or MOV · up to 15s · used when the model supports it",
    "MP4, WebM ou MOV · até 15s · usado quando o modelo aceita",
    "MP4, WebM o MOV · hasta 15s · se usa si el modelo lo admite",
  ],
  "create.replace": ["Replace", "Trocar", "Cambiar"],
  "create.prompt": [
    "Scene prompt",
    "Descrição da cena",
    "Descripción de la escena",
  ],
  "create.prompt.ph": [
    "Portrait breathes while window light sweeps across the face",
    "Retrato ganha respiro, luz da janela varre o rosto",
    "El retrato respira y la luz de la ventana recorre el rostro",
  ],
  "create.presets": ["Presets", "Modelos de cena", "Plantillas"],
  "preset.1": [
    "Product turns on a clean backdrop, soft shadow",
    "Produto gira sobre fundo limpo, sombra macia",
    "El producto gira sobre fondo limpio, sombra suave",
  ],
  "preset.2": [
    "Street at dusk, camera glides between signs",
    "Rua ao entardecer, câmera desliza entre letreiros",
    "Calle al atardecer, la cámara se desliza entre letreros",
  ],
  "preset.3": [
    "Tide rises on the sand, foam draws the edge",
    "Maré sobe na areia, espuma desenha a borda",
    "La marea sube en la arena y la espuma dibuja el borde",
  ],
  "create.model": ["Model", "Modelo", "Modelo"],
  "create.format": ["Format", "Formato", "Formato"],
  "create.duration": ["Duration", "Duração", "Duración"],
  "create.camera": ["Camera", "Câmera", "Cámara"],
  "create.seconds": ["{n} seconds", "{n} segundos", "{n} segundos"],
  "create.cost": [
    "{custo} credits · balance {saldo} · daily limit {limite}",
    "{custo} créditos · saldo {saldo} · limite diário {limite}",
    "{custo} créditos · saldo {saldo} · límite diario {limite}",
  ],
  "create.submit": ["Queue render", "Colocar na fila", "Poner en cola"],
  "create.sending": ["Sending…", "Enviando…", "Enviando…"],
  "model.kling-2.6-pro": [
    "Cinematic motion from the photo",
    "Movimento cinematográfico a partir da foto",
    "Movimiento cinematográfico a partir de la foto",
  ],
  "model.luma-ray2": [
    "Smooth loop and creative scenes",
    "Loop suave e cena criativa",
    "Bucle suave y escenas creativas",
  ],
  "model.minimax-hailuo": [
    "Stable for product and portrait",
    "Estável para produto e retrato",
    "Estable para producto y retrato",
  ],
  "move.aproximar": ["Push-in", "Aproximar", "Acercar"],
  "move.afastar": ["Pull-back", "Afastar", "Alejar"],
  "move.panoramica": ["Slow pan", "Panorâmica", "Paneo"],
  "move.orbitar": ["Orbit", "Orbitar", "Órbita"],
  "move.fixo": ["Locked camera", "Câmera fixa", "Cámara fija"],
  "queue.title": ["Queue", "Fila", "Cola"],
  "queue.sub": [
    "Live status for every render.",
    "Status ao vivo de cada render.",
    "Estado en vivo de cada render.",
  ],
  "queue.all": ["All", "Todos", "Todos"],
  "queue.active": ["Active", "Em andamento", "Activos"],
  "queue.done": ["Completed", "Concluídos", "Completados"],
  "queue.failed": ["Failed", "Com falha", "Fallidos"],
  "queue.empty": [
    "Nothing in this view",
    "Nada nesta aba",
    "Nada en esta pestaña",
  ],
  "queue.open": [
    "Open in Library",
    "Abrir na Biblioteca",
    "Abrir en Biblioteca",
  ],
  "queue.cancel": ["Cancel", "Cancelar", "Cancelar"],
  "queue.again": ["Render again", "Gerar de novo", "Generar de nuevo"],
  "queue.offline": [
    "{n} render(s) stored on this device, waiting for connection.",
    "{n} criação(ões) no aparelho, aguardando conexão.",
    "{n} creación(es) en el dispositivo, esperando conexión.",
  ],
  "queue.progress": ["Progress", "Progresso", "Progreso"],
  "status.na_fila": ["Queued", "Na fila", "En cola"],
  "status.processando": ["Rendering", "Renderizando", "Renderizando"],
  "status.pronto": ["Ready", "Pronto", "Listo"],
  "status.erro": ["Failed", "Falhou", "Falló"],
  "status.cancelado": ["Canceled", "Cancelado", "Cancelado"],
  "status.expirado": ["Expired", "Expirado", "Caducado"],
  "lib.title": ["Library", "Biblioteca", "Biblioteca"],
  "lib.sub": [
    "Finished scenes, deleted after {h}h.",
    "Cenas prontas, excluídas após {h}h.",
    "Escenas listas, borradas tras {h}h.",
  ],
  "lib.search": [
    "Search by prompt",
    "Buscar pela descrição",
    "Buscar por descripción",
  ],
  "lib.all": ["All", "Todos", "Todos"],
  "lib.format": [
    "Filter by format",
    "Filtrar por formato",
    "Filtrar por formato",
  ],
  "lib.empty": ["No scenes here", "Nenhuma cena aqui", "No hay escenas aquí"],
  "lib.watch": ["Watch", "Assistir", "Ver"],
  "lib.download": ["Download", "Baixar", "Descargar"],
  "lib.share": ["Share", "Compartilhar", "Compartir"],
  "lib.delete": ["Delete", "Excluir", "Eliminar"],
  "lib.left": ["{h}h left", "restam {h}h", "quedan {h}h"],
  "del.title": [
    "Delete this scene?",
    "Excluir esta cena?",
    "¿Eliminar esta escena?",
  ],
  "del.body": [
    "Photo, video and share links are removed now. This cannot be undone.",
    "Foto, vídeo e links somem agora. Não dá para desfazer.",
    "Foto, video y enlaces se borran ahora. No se puede deshacer.",
  ],
  "del.confirm": ["Delete now", "Excluir agora", "Eliminar ahora"],
  "cancel.title": [
    "Cancel this render?",
    "Cancelar este render?",
    "¿Cancelar este render?",
  ],
  "cancel.body": [
    "The render stops and the credits return to the balance.",
    "O render para e os créditos voltam ao saldo.",
    "El render se detiene y los créditos vuelven al saldo.",
  ],
  "cancel.confirm": ["Cancel render", "Cancelar render", "Cancelar render"],
  back: ["Back", "Voltar", "Volver"],
  close: ["Close", "Fechar", "Cerrar"],
  "share.title": [
    "Verifiable share link",
    "Link verificável",
    "Enlace verificable",
  ],
  "share.issuer": ["Issued by", "Emitido por", "Emitido por"],
  "share.code": ["Clip code", "Código do clipe", "Código del clip"],
  "share.until": ["Valid until", "Válido até", "Válido hasta"],
  "share.link": ["Public link", "Link público", "Enlace público"],
  "share.copy": ["Copy link", "Copiar link", "Copiar enlace"],
  "share.send": ["Send", "Enviar", "Enviar"],
  "public.title": [
    "A scene was shared",
    "Uma cena foi compartilhada",
    "Se compartió una escena",
  ],
  "public.check": [
    "Check the clip code with the sender before viewing.",
    "Confira o código do clipe com quem enviou antes de ver.",
    "Verifica el código del clip con quien lo envió antes de verlo.",
  ],
  "public.confirm": ["Confirm and view", "Confirmar e ver", "Confirmar y ver"],
  "public.expired": [
    "Link expired or invalid",
    "Link expirado ou inválido",
    "Enlace caducado o no válido",
  ],
  "public.expired.p": [
    "Ask the sender for a new link.",
    "Peça um novo link a quem enviou.",
    "Pide un enlace nuevo a quien lo envió.",
  ],
  "bill.title": [
    "Credits & Billing",
    "Créditos e cobrança",
    "Créditos y facturación",
  ],
  "bill.balance": [
    "Available credits",
    "Créditos disponíveis",
    "Créditos disponibles",
  ],
  "bill.buy": ["Buy credits", "Comprar créditos", "Comprar créditos"],
  "bill.history": [
    "Billing history",
    "Histórico de cobranças",
    "Historial de cobros",
  ],
  "bill.none": [
    "No charges yet.",
    "Nenhuma cobrança ainda.",
    "Aún no hay cobros.",
  ],
  "pack.avulso": ["Single pack", "Pacote avulso", "Paquete suelto"],
  "pack.criador": ["Creator pack", "Pacote criador", "Paquete creador"],
  "pack.estudio": ["Studio pack", "Pacote estúdio", "Paquete estudio"],
  "bill.receipt.n": ["Receipt", "Recibo", "Recibo"],
  "bill.pack": ["Pack", "Pacote", "Paquete"],
  "bill.total": ["Total", "Total", "Total"],
  "bill.method": ["Payment", "Pagamento", "Pago"],
  "bill.status": ["Status", "Status", "Estado"],
  "bill.actions": ["Actions", "Ações", "Acciones"],
  "bill.paid": ["Paid", "Pago", "Pagado"],
  "bill.partial": ["Partial", "Parcial", "Parcial"],
  "bill.pending": ["Pending", "Pendente", "Pendiente"],
  "bill.failed": ["Failed", "Falhou", "Fallido"],
  "bill.expired": ["Expired", "Expirado", "Caducado"],
  "bill.unavailable": [
    "Credit purchases are unavailable right now because online payment is not configured.",
    "A compra de créditos está indisponível no momento porque o pagamento online não está configurado.",
    "La compra de créditos no está disponible en este momento porque el pago en línea no está configurado.",
  ],
  "bill.paidnow": ["Paid", "Valor pago", "Valor pagado"],
  "bill.due": ["Remaining", "Restante", "Restante"],
  "bill.payrest": ["Pay remaining", "Pagar restante", "Pagar restante"],
  "bill.print": ["Print receipt", "Imprimir recibo", "Imprimir recibo"],
  "pay.pix": ["Pix", "Pix", "Pix"],
  "pay.cartao": ["Card", "Cartão", "Tarjeta"],
  "pay.boleto": ["Boleto", "Boleto", "Boleto"],
  "pay.installments": ["Installments", "Parcelas", "Cuotas"],
  "pay.half": ["Pay half now", "Pagar metade agora", "Pagar la mitad ahora"],
  "pay.half.p": [
    "Remainder in 7 days. Credits are released after full payment.",
    "Restante em 7 dias. Créditos liberados após o pagamento total.",
    "Resto en 7 días. Créditos liberados tras el pago total.",
  ],
  "pay.now": ["Now", "Agora", "Ahora"],
  "pay.later": ["Remaining in 7 days", "Restante em 7 dias", "Resto en 7 días"],
  "pay.released": [
    "Pack credits",
    "Créditos do pacote",
    "Créditos del paquete",
  ],
  "pay.confirm": ["Confirm purchase", "Confirmar compra", "Confirmar compra"],
  "sim.title": [
    "Simulate the payment",
    "Simular o pagamento",
    "Simular el pago",
  ],
  "sim.body": [
    "This checkout uses Stripe in test mode. No real amount is charged.",
    "Este checkout usa a Stripe em modo de teste. Nenhum valor real é cobrado.",
    "Este checkout usa Stripe en modo de prueba. No se cobra ningún importe real.",
  ],
  "sim.approve": [
    "To approve, use card {card}, any future expiry and any CVC.",
    "Para aprovar, use o cartão {card}, qualquer validade futura e qualquer CVC.",
    "Para aprobar, usa la tarjeta {card}, cualquier vencimiento futuro y cualquier CVC.",
  ],
  "sim.decline": [
    "To decline, use card {card}.",
    "Para recusar, use o cartão {card}.",
    "Para rechazar, usa la tarjeta {card}.",
  ],
  "sim.continue": [
    "Continue to checkout",
    "Continuar para o checkout",
    "Continuar al checkout",
  ],
  "sim.cancel": ["Cancel", "Cancelar", "Cancelar"],
  "toast.queued": ["Render queued.", "Render na fila.", "Render en cola."],
  "toast.offline": [
    "Offline: stored on this device and sent on reconnect.",
    "Sem conexão: guardado no aparelho e enviado ao reconectar.",
    "Sin conexión: guardado en el dispositivo y enviado al reconectar.",
  ],
  "toast.synced": [
    "Stored renders were queued.",
    "Criações guardadas foram para a fila.",
    "Las creaciones guardadas pasaron a la cola.",
  ],
  "toast.ready": [
    "Scene ready in the Library.",
    "Cena pronta na Biblioteca.",
    "Escena lista en la Biblioteca.",
  ],
  "toast.canceled": [
    "Render canceled. Credits refunded.",
    "Render cancelado. Créditos estornados.",
    "Render cancelado. Créditos devueltos.",
  ],
  "toast.copied": ["Link copied.", "Link copiado.", "Enlace copiado."],
  "toast.copyfail": [
    "Copy unavailable. Select the link manually.",
    "Cópia indisponível. Selecione o link.",
    "Copia no disponible. Selecciona el enlace.",
  ],
  "toast.deleted": ["Video deleted.", "Vídeo excluído.", "Video eliminado."],
  "toast.payment.ok": [
    "Payment received. Credits appear once the payment is confirmed.",
    "Pagamento recebido. Os créditos aparecem assim que o pagamento for confirmado.",
    "Pago recibido. Los créditos aparecen cuando se confirme el pago.",
  ],
  "toast.payment.cancel": [
    "Checkout closed. No credits were added.",
    "Checkout fechado. Nenhum crédito foi adicionado.",
    "Checkout cerrado. No se añadieron créditos.",
  ],
  "offline.banner": [
    "Offline. The cached library stays visible.",
    "Sem conexão. A biblioteca em cache continua visível.",
    "Sin conexión. La biblioteca en caché sigue visible.",
  ],
  "err.generic": [
    "The request failed. Try again.",
    "A solicitação falhou. Tente de novo.",
    "La solicitud falló. Inténtalo de nuevo.",
  ],
  "err.invalid_signup": [
    "Enter a name, a valid email and a password with 8+ characters.",
    "Informe nome, e-mail válido e senha com 8+ caracteres.",
    "Indica nombre, correo válido y contraseña de 8+ caracteres.",
  ],
  "err.invalid_login": [
    "Enter email and password.",
    "Informe e-mail e senha.",
    "Indica correo y contraseña.",
  ],
  "err.email_taken": [
    "Email already registered.",
    "E-mail já cadastrado.",
    "Correo ya registrado.",
  ],
  "err.bad_credentials": [
    "Wrong email or password.",
    "E-mail ou senha incorretos.",
    "Correo o contraseña incorrectos.",
  ],
  "err.session_expired": [
    "Session expired. Sign in again.",
    "Sessão expirada. Entre de novo.",
    "Sesión caducada. Inicia sesión de nuevo.",
  ],
  "err.prompt_length": [
    "Describe the scene in 3 to 500 characters.",
    "Descreva a cena em 3 a 500 caracteres.",
    "Describe la escena en 3 a 500 caracteres.",
  ],
  "err.photo_required": [
    "Upload the photo first.",
    "Envie a foto primeiro.",
    "Sube primero la foto.",
  ],
  "err.photo_too_big": [
    "Photo up to 10 MB.",
    "Foto até 10 MB.",
    "Foto de hasta 10 MB.",
  ],
  "err.photo_type": [
    "Photo must be JPG, PNG or WebP.",
    "Foto em JPG, PNG ou WebP.",
    "Foto en JPG, PNG o WebP.",
  ],
  "err.video_too_big": [
    "Reference video up to 30 MB.",
    "Vídeo de referência até 30 MB.",
    "Video de referencia de hasta 30 MB.",
  ],
  "err.video_type": [
    "Video must be MP4, WebM or MOV.",
    "Vídeo em MP4, WebM ou MOV.",
    "Video en MP4, WebM o MOV.",
  ],
  "err.video_too_long": [
    "Reference video up to 15 seconds.",
    "Vídeo de referência até 15 segundos.",
    "Video de referencia de hasta 15 segundos.",
  ],
  "err.daily_limit": [
    "Daily render limit reached.",
    "Limite diário de gerações atingido.",
    "Límite diario de renders alcanzado.",
  ],
  "err.insufficient_credits": [
    "Not enough credits for this render.",
    "Saldo insuficiente para este render.",
    "Saldo insuficiente para este render.",
  ],
  "err.source_expired": [
    "The original photo has expired.",
    "A foto original já expirou.",
    "La foto original ya caducó.",
  ],
  "err.not_cancellable": [
    "This render can no longer be canceled.",
    "Este render não pode mais ser cancelado.",
    "Este render ya no se puede cancelar.",
  ],
  "err.job_not_found": [
    "Render not found.",
    "Geração não encontrada.",
    "Render no encontrado.",
  ],
  "err.not_ready": [
    "The video is not ready to share.",
    "O vídeo não está pronto para compartilhar.",
    "El video no está listo para compartir.",
  ],
  "err.min_installment": [
    "Minimum installment is R$ 5.00.",
    "Parcela mínima de R$ 5,00.",
    "La cuota mínima es R$ 5,00.",
  ],
  "err.payment_unavailable": [
    "Online payment is not configured.",
    "O pagamento online não está configurado.",
    "El pago en línea no está configurado.",
  ],
  "err.payment_provider_error": [
    "The payment provider did not respond. Try again.",
    "O provedor de pagamento não respondeu. Tente de novo.",
    "El proveedor de pagos no respondió. Inténtalo de nuevo.",
  ],
  "err.nothing_due": [
    "Nothing left to pay on this order.",
    "Não há nada a pagar neste pedido.",
    "No queda nada por pagar en este pedido.",
  ],
  "err.invalid_email": [
    "Enter a valid email.",
    "Informe um e-mail válido.",
    "Indica un correo válido.",
  ],
  "err.invalid_password": [
    "The password needs 8 to 120 characters.",
    "A senha precisa de 8 a 120 caracteres.",
    "La contraseña necesita de 8 a 120 caracteres.",
  ],
  "err.password_mismatch": [
    "The passwords do not match.",
    "As senhas não conferem.",
    "Las contraseñas no coinciden.",
  ],
  "err.reset_invalid": [
    "This reset link is invalid or expired. Request a new one.",
    "Este link é inválido ou expirou. Peça um novo.",
    "Este enlace no es válido o caducó. Pide uno nuevo.",
  ],
  "err.rate_limited": [
    "Too many attempts. Wait 15 minutes.",
    "Muitas tentativas. Aguarde 15 minutos.",
    "Demasiados intentos. Espera 15 minutos.",
  ],
  "err.render_failed": [
    "The render failed. Credits refunded.",
    "O render falhou. Créditos estornados.",
    "El render falló. Créditos devueltos.",
  ],
  "err.submit_failed": [
    "The provider did not accept the render. Credits refunded.",
    "O provedor não aceitou o render. Créditos estornados.",
    "El proveedor no aceptó el render. Créditos devueltos.",
  ],
  "err.provider_timeout": [
    "The provider timed out. Credits refunded.",
    "Tempo esgotado no provedor. Créditos estornados.",
    "Tiempo agotado en el proveedor. Créditos devueltos.",
  ],
  "err.provider_error": [
    "The provider returned an error. Credits refunded.",
    "O provedor devolveu erro. Créditos estornados.",
    "El proveedor devolvió un error. Créditos devueltos.",
  ],
} satisfies Record<string, [string, string, string]>;

export type Chave = keyof typeof T;
export const IDIOMAS = ["en", "pt", "es"] as const;
export type Idioma = (typeof IDIOMAS)[number];
export const LOCALE: Record<Idioma, string> = {
  en: "en",
  pt: "pt-BR",
  es: "es",
};

const salvo = localStorage.getItem("kadra-lang") as Idioma | null;
let atual: Idioma = salvo && IDIOMAS.includes(salvo) ? salvo : "en";
document.documentElement.lang = LOCALE[atual];

export const idioma = () => atual;
export const locale = () => LOCALE[atual];

export function definirIdioma(novo: Idioma) {
  atual = novo;
  localStorage.setItem("kadra-lang", novo);
  document.documentElement.lang = LOCALE[novo];
}

export function t(
  chave: Chave,
  params: Record<string, string | number> = {},
): string {
  return T[chave][IDIOMAS.indexOf(atual)].replace(/\{(\w+)\}/g, (_, p) =>
    String(params[p] ?? ""),
  );
}

/** Chave montada em tempo de execução (código do servidor, id do modelo). */
export function tOu(chave: string, reserva: string): string {
  return chave in T ? t(chave as Chave) : reserva;
}

export const erroTexto = (codigo: string) =>
  tOu(`err.${codigo}`, t("err.generic"));
