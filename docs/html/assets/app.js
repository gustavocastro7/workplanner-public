(function () {
  "use strict"

  var D = window.DOCS_DATA || {}
  var CL = window.DocsChecklist
  var POLL_MS = 15000
  var TABS = ["architecture", "features", "runbooks", "observability", "links"]

  var checks = {}
  var storageOk = true
  var pollTimer = null
  var tickTimer = null
  var nextPollAt = 0
  var lastStatus = null
  var lastLive = false
  var lastDeploy = null
  var DEPLOY_LABEL = {
    current: "Atualizado",
    outdated: "Defasado",
    ahead: "Local atrás da produção",
    unknown: "Desconhecido",
  }

  function getStorage() {
    try { return window.localStorage } catch (e) { return null }
  }

  function h(tag, attrs) {
    var el = document.createElement(tag)
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k]
        if (v === null || v === undefined || v === false) return
        if (k === "class") el.className = v
        else if (k.indexOf("on") === 0) el.addEventListener(k.slice(2), v)
        else el.setAttribute(k, v === true ? "" : v)
      })
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i])
    return el
  }

  function append(el, child) {
    if (child === null || child === undefined || child === false) return
    if (Array.isArray(child)) { child.forEach(function (c) { append(el, c) }); return }
    el.appendChild(typeof child === "string" ? document.createTextNode(child) : child)
  }

  function ul(items) {
    return h("ul", null, items.map(function (t) { return h("li", null, t) }))
  }

  function confirmButton(label, onConfirm) {
    var timer = null
    var btn = h("button", { class: "btn danger", type: "button" }, label)
    btn.addEventListener("click", function () {
      if (btn.classList.contains("armed")) {
        clearTimeout(timer)
        btn.classList.remove("armed")
        btn.textContent = label
        onConfirm()
        return
      }
      btn.classList.add("armed")
      btn.textContent = "Confirmar?"
      timer = setTimeout(function () {
        btn.classList.remove("armed")
        btn.textContent = label
      }, 3000)
    })
    return btn
  }

  function renderArchitecture() {
    var a = D.architecture
    return h("div", null,
      h("h1", null, "Arquitetura"),
      h("p", { class: "sub" }, "SaaS multi-tenant: Next.js 16, TypeScript strict, MongoDB/Mongoose, Auth.js, Vercel."),
      h("div", { class: "grid" }, a.layers.map(function (l) {
        return h("div", { class: "card" }, h("h3", null, l.title), ul(l.items))
      })),
      h("h2", null, "Containers locais"),
      h("table", null,
        h("thead", null, h("tr", null, h("th", null, "Serviço"), h("th", null, "Porta"), h("th", null, "Descrição"))),
        h("tbody", null, a.containers.map(function (c) {
          return h("tr", null, h("td", { class: "mono" }, c.name), h("td", { class: "mono" }, String(c.port)), h("td", null, c.note))
        }))),
      h("h2", null, "Deploy e isolamento"),
      h("div", { class: "card" }, ul(a.deploy)))
  }

  function renderFeatures() {
    var f = D.features
    return h("div", null,
      h("h1", null, "Features e fluxos"),
      h("p", { class: "sub" }, "O que cada perfil faz e o ciclo operacional central."),
      h("div", { class: "grid" }, f.roles.map(function (r) {
        return h("div", { class: "card" },
          h("h3", null, r.name + " "), h("span", { class: "badge mono" }, r.route),
          h("p", { class: "note" }, r.summary), ul(r.items))
      })),
      h("h2", null, "Fluxo central"),
      h("ol", null, f.flow.map(function (s) { return h("li", null, s) })))
  }

  function persist() {
    storageOk = CL.save(getStorage(), checks)
    var warn = document.getElementById("storage-warn")
    if (warn) warn.hidden = storageOk
  }

  function renderRunbooks() {
    var root = document.getElementById("tab-runbooks")
    var open = {}
    Array.prototype.forEach.call(root.querySelectorAll("details[open]"), function (d) { open[d.id] = true })

    var list = D.runbooks.map(function (rb) {
      var p = CL.progress(rb, checks)
      return h("details", { class: "rb", id: "rb-" + rb.id, open: open["rb-" + rb.id] ? true : null },
        h("summary", null,
          h("strong", null, rb.title),
          h("span", { class: "meta" }, p.done + "/" + p.total + " · " + p.percent + "%")),
        h("div", { class: "bar" }, h("i", { style: "width:" + p.percent + "%" })),
        h("p", { class: "note" }, rb.goal),
        h("ul", { class: "steps" }, rb.steps.map(function (s) {
          var input = h("input", { type: "checkbox", id: "cb-" + rb.id + "-" + s.id })
          input.checked = !!checks[CL.stepKey(rb.id, s.id)]
          input.addEventListener("change", function () {
            checks = CL.toggle(checks, rb.id, s.id)
            persist()
            renderRunbooks()
          })
          return h("li", null, h("label", null, input, h("span", null, s.text)))
        })),
        h("div", { class: "row" },
          confirmButton("Reset do roteiro", function () {
            checks = CL.resetRunbook(checks, rb.id)
            persist()
            renderRunbooks()
          })))
    })

    root.textContent = ""
    append(root, h("h1", null, "Roteiros"))
    append(root, h("p", { class: "sub" }, "Treinamento passo a passo. O progresso fica salvo neste navegador."))
    append(root, h("p", { class: "note stale", id: "storage-warn", hidden: storageOk ? true : null },
      "Armazenamento local indisponível: o progresso não será salvo."))
    append(root, h("div", { class: "row" }, confirmButton("Reset all", function () {
      checks = {}
      persist()
      renderRunbooks()
    })))
    append(root, list)
  }

  function renderLinks() {
    var l = D.links
    return h("div", null,
      h("h1", null, "Links"),
      h("p", { class: "sub" }, "Notion, produção e ambiente local."),
      h("div", { class: "card" },
        h("h3", null, "Notion"),
        l.notion
          ? h("p", null, h("a", { href: l.notion, target: "_blank", rel: "noopener" }, l.notion))
          : h("p", { class: "note" }, "Link do Notion ainda não cadastrado (docs/html/data/links.js).")),
      h("h2", null, "Ambientes"),
      h("table", null,
        h("thead", null, h("tr", null, h("th", null, "Nome"), h("th", null, "URL"), h("th", null, "Nota"))),
        h("tbody", null, l.items.map(function (i) {
          return h("tr", null, h("td", null, i.label),
            h("td", null, h("a", { href: i.url, target: "_blank", rel: "noopener" }, i.url)),
            h("td", { class: "note" }, i.note))
        }))))
  }

  function fmtTime(iso) {
    var d = new Date(iso)
    return isNaN(d) ? "—" : d.toLocaleTimeString("pt-BR")
  }

  function docsToken() {
    var meta = document.querySelector('meta[name="docs-token"]')
    var token = meta ? meta.getAttribute("content") : ""
    return token && token !== "__DOCS_TOKEN__" ? token : null
  }

  var ATLAS_COMMAND = "npm run db:reset -- --target=atlas --atlas-confirmed"

  function renderDbBlock() {
    var token = docsToken()
    var out = h("pre", { class: "mono out", hidden: true })
    var input = h("input", { type: "text", class: "confirm-input", placeholder: "Digite ZERAR", autocomplete: "off" })
    var run = h("button", { class: "btn danger", type: "button", disabled: true }, "Executar reset local")
    var step = h("div", { class: "row", hidden: true }, input, run)
    var open = h("button", { class: "btn danger", type: "button", disabled: token ? null : true }, "Zerar banco local")
    var copy = h("button", { class: "btn", type: "button" }, "Copiar")

    open.addEventListener("click", function () { step.hidden = false; input.focus() })
    input.addEventListener("input", function () { run.disabled = input.value !== "ZERAR" })
    run.addEventListener("click", function () {
      run.disabled = true
      out.hidden = false
      out.textContent = "Executando..."
      fetch("/db/reset-local", { method: "POST", headers: { "X-Docs-Token": token } })
        .then(function (r) {
          return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status } })
        })
        .then(function (d) { out.textContent = (d.ok ? "OK\n" : "ERRO\n") + (d.output || d.error || "") })
        .catch(function (e) { out.textContent = "ERRO\n" + e.message })
        .then(function () { input.value = ""; step.hidden = true; poll() })
    })
    copy.addEventListener("click", function () {
      try {
        navigator.clipboard.writeText(ATLAS_COMMAND).then(function () { copy.textContent = "Copiado" })
      } catch (e) {
        copy.textContent = "Copie manualmente"
      }
    })

    return h("div", { class: "grid" },
      h("div", { class: "card" },
        h("h3", null, "Banco local (docker)"),
        h("p", { class: "note" }, "Apaga todo o banco local (backup em backups/) e refaz a seed. Exige o container mongo em running."),
        token ? null : h("p", { class: "note stale" }, "Desativado: abra a página por npm run docs:serve."),
        h("div", { class: "row" }, open), step, out),
      h("div", { class: "card" },
        h("h3", null, "Atlas (produção)"),
        h("p", { class: "note" }, "Só pelo terminal, com backup, digitando o nome do banco. O HTML nunca executa no Atlas."),
        h("pre", { class: "mono out" }, ATLAS_COMMAND),
        h("div", { class: "row" }, copy)))
  }

  function renderObservability() {
    var root = document.getElementById("tab-observability")
    root.textContent = ""
    append(root, h("h1", null, "Observabilidade"))
    append(root, h("p", { class: "sub" }, "Estado dos containers do docker compose. Atualiza a cada 15 s quando o servidor local está no ar (npm run docs:serve)."))
    append(root, h("div", { class: "row" },
      h("button", { class: "btn", type: "button", onclick: function () { poll() } }, "Atualizar agora"),
      h("span", { class: "note", id: "obs-meta" })))
    append(root, h("div", { id: "obs-body" }))
    append(root, h("h2", null, "Deploy"))
    append(root, h("div", { id: "deploy-body" }))
    append(root, h("h2", null, "Banco de dados"))
    append(root, renderDbBlock())
    paintStatus()
    paintDeploy()
  }

  function paintStatus() {
    var body = document.getElementById("obs-body")
    var meta = document.getElementById("obs-meta")
    if (!body || !meta) return
    body.textContent = ""
    if (!lastStatus) {
      meta.textContent = ""
      append(body, h("div", { class: "card" }, "Sem dados. Rode npm run docs:serve (ao vivo) ou npm run docs:status (snapshot)."))
      return
    }
    var s = lastStatus
    var secs = Math.max(0, Math.ceil((nextPollAt - Date.now()) / 1000))
    meta.textContent = (lastLive ? "Ao vivo" : "Desatualizado (snapshot)") +
      " · coletado às " + fmtTime(s.collectedAt) +
      (lastLive && pollTimer ? " · próximo refresh em " + secs + "s" : "")
    meta.className = "note" + (lastLive ? "" : " stale")
    if (s.docker === "unavailable") {
      append(body, h("div", { class: "card stale" }, "Docker indisponível: " + (s.reason || "sem detalhes")))
    }
    append(body, h("table", null,
      h("thead", null, h("tr", null, ["Serviço", "Estado", "Health", "Portas", "Imagem"].map(function (t) { return h("th", null, t) }))),
      h("tbody", null, s.services.map(function (svc) {
        return h("tr", null,
          h("td", { class: "mono" }, svc.name),
          h("td", null, h("span", { class: "badge " + svc.state.replace(/\s/g, "-") }, svc.state)),
          h("td", null, svc.health === "none" ? "—" : h("span", { class: "badge " + svc.health }, svc.health)),
          h("td", { class: "mono" }, svc.ports.length ? svc.ports.join(", ") : "—"),
          h("td", { class: "mono" }, svc.image || "—"))
      }))))
  }

  function shortSha(sha) { return sha ? sha.slice(0, 7) : "—" }

  function paintDeploy() {
    var box = document.getElementById("deploy-body")
    if (!box) return
    box.textContent = ""
    if (!lastDeploy) {
      append(box, h("div", { class: "card note" }, "Indisponível sem o servidor de docs (npm run docs:serve)."))
      return
    }
    var d = lastDeploy
    append(box, h("div", { class: "card" },
      h("span", { class: "badge deploy-" + d.state }, DEPLOY_LABEL[d.state] || d.state),
      h("p", { class: "note" }, d.reason),
      h("table", null,
        h("thead", null, h("tr", null, ["", "Versão", "Commit", "Extra"].map(function (t) { return h("th", null, t) }))),
        h("tbody", null,
          h("tr", null, h("td", null, "Local"), h("td", { class: "mono" }, "v" + d.local.version),
            h("td", { class: "mono" }, shortSha(d.local.commit)),
            h("td", { class: "note" }, (d.local.tag || "sem tag") + (d.local.dirty ? " · alterações não commitadas" : ""))),
          h("tr", null, h("td", null, "Produção"), h("td", { class: "mono" }, d.deployed.version ? "v" + d.deployed.version : "—"),
            h("td", { class: "mono" }, shortSha(d.deployed.commit)),
            h("td", { class: "note" }, d.deployed.reachable ? "acessível" : "inacessível"))))))
  }

  function pollDeploy() {
    return fetch("/deploy", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("deploy " + r.status); return r.json() })
      .then(function (data) { lastDeploy = data })
      .catch(function () { lastDeploy = null })
      .then(paintDeploy)
  }

  function poll() {
    nextPollAt = Date.now() + POLL_MS
    pollDeploy()
    return fetch("/status", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("status " + r.status); return r.json() })
      .then(function (data) { lastStatus = data; lastLive = true })
      .catch(function () {
        lastStatus = window.DOCS_STATUS || lastStatus
        lastLive = false
      })
      .then(paintStatus)
  }

  function startPolling() {
    stopPolling()
    poll()
    pollTimer = setInterval(function () { if (!document.hidden) poll() }, POLL_MS)
    tickTimer = setInterval(paintStatus, 1000)
  }

  function stopPolling() {
    clearInterval(pollTimer)
    clearInterval(tickTimer)
    pollTimer = null
    tickTimer = null
  }

  var renderers = {
    architecture: renderArchitecture,
    features: renderFeatures,
    links: renderLinks,
  }

  function showTab(id) {
    if (TABS.indexOf(id) === -1) id = "architecture"
    TABS.forEach(function (t) { document.getElementById("tab-" + t).hidden = t !== id })
    Array.prototype.forEach.call(document.querySelectorAll("#tabs button"), function (b) {
      b.setAttribute("aria-selected", String(b.dataset.tab === id))
    })
    if (location.hash !== "#" + id) history.replaceState(null, "", "#" + id)
    if (id === "observability") { renderObservability(); startPolling() } else { stopPolling() }
  }

  function init() {
    checks = CL.load(getStorage())
    Object.keys(renderers).forEach(function (id) {
      var el = document.getElementById("tab-" + id)
      el.textContent = ""
      el.appendChild(renderers[id]())
    })
    renderRunbooks()
    Array.prototype.forEach.call(document.querySelectorAll("#tabs button"), function (b) {
      b.addEventListener("click", function () { showTab(b.dataset.tab) })
    })
    window.addEventListener("hashchange", function () { showTab(location.hash.slice(1)) })
    showTab(location.hash.slice(1))
  }

  init()
})()
