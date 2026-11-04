/* Cimy FC — Gestão do Time */

const initialPlayers = ["Ícaro", "Gustavo", "Moisés", "Iago", "Caio", "Yuri", "Paulo Gabriel"];
let data = { players: [], records: [], warnings: [], videos: [] };
let currentRecordFilter = "all";

function parsePlayer(name){
  const m = String(name || "").match(/^(.*?)(?:\s*#(\d+))?$/);
  return { cleanName: m && m[1] ? m[1].trim() : name, number: m && m[2] ? m[2] : "" };
}

function esc(s){
  return String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[m]));
}

function playerName(id){
  const p = data.players.find(x => x.id === id);
  if(!p) return "Jogador removido";
  const parsed = parsePlayer(p.name);
  return parsed.number ? `${parsed.cleanName} (#${parsed.number})` : parsed.cleanName;
}

function fmtDate(d){
  if(!d) return "";
  return new Date(d + "T12:00:00").toLocaleDateString("pt-BR");
}

function setStatus(msg, ok = false){
  const el = document.getElementById("cloudStatus");
  if(!el) return;
  el.textContent = msg;
  el.className = ok ? "cloud-status ok" : "cloud-status";
}

/* --- Gerenciamento de Autenticação e Usuários Locais --- */

function getUsers(){
  try {
    return JSON.parse(localStorage.getItem("cimyfc_auth_users") || "[]");
  } catch {
    return [];
  }
}

function saveUsers(users){
  localStorage.setItem("cimyfc_auth_users", JSON.stringify(users));
}

function getCurrentSession(){
  try {
    return JSON.parse(localStorage.getItem("cimyfc_current_session") || "null");
  } catch {
    return null;
  }
}

function setSession(user){
  if(user){
    localStorage.setItem("cimyfc_current_session", JSON.stringify({ email: user.email, loggedAt: new Date().toISOString() }));
  } else {
    localStorage.removeItem("cimyfc_current_session");
  }
}

function showLogin(){
  document.getElementById("loginPanel").classList.remove("hidden");
  document.getElementById("appContent").classList.add("hidden");
  setStatus("Aguardando login...");
}

function hideLogin(email){
  document.getElementById("loginPanel").classList.add("hidden");
  document.getElementById("appContent").classList.remove("hidden");
  setStatus(`Conectado: ${email || "Usuário"}`, true);
}

async function login(){
  const emailInput = document.getElementById("loginEmail");
  const passInput = document.getElementById("loginPassword");
  const email = (emailInput.value || "").trim().toLowerCase();
  const password = passInput.value || "";

  if(!email || !password){
    return alert("Digite e-mail e senha.");
  }

  const users = getUsers();
  const user = users.find(u => u.email === email);

  if(!user){
    if(users.length === 0){
      if(confirm(`Nenhuma conta foi cadastrada ainda.\nDeseja cadastrar "${email}" agora com a senha informada?`)){
        return signup();
      }
      return;
    }
    return alert("E-mail não encontrado. Verifique a digitação ou clique em 'Criar conta'.");
  }

  if(user.password !== password){
    return alert("Senha incorreta. Tente novamente.");
  }

  setSession(user);
  hideLogin(user.email);
  data = loadLocalData();
  renderAll();
}

async function signup(){
  const emailInput = document.getElementById("loginEmail");
  const passInput = document.getElementById("loginPassword");
  const email = (emailInput.value || "").trim().toLowerCase();
  const password = passInput.value || "";

  if(!email || !email.includes("@")){
    return alert("Digite um e-mail válido.");
  }
  if(!password || password.length < 6){
    return alert("A senha deve ter pelo menos 6 caracteres.");
  }

  const users = getUsers();
  if(users.some(u => u.email === email)){
    return alert("Este e-mail já está cadastrado. Digite sua senha e clique em 'Entrar'.");
  }

  const newUser = {
    id: crypto.randomUUID(),
    email: email,
    password: password,
    createdAt: new Date().toISOString()
  };

  users.push(newUser);
  saveUsers(users);

  setSession(newUser);
  hideLogin(newUser.email);
  data = loadLocalData();
  renderAll();
  alert(`Conta criada com sucesso!\nVocê já está conectado como: ${email}`);
}

async function logout(){
  setSession(null);
  showLogin();
}

/* --- Persistência de Dados --- */

function loadLocalData(){
  try {
    const stored = JSON.parse(localStorage.getItem("cimyfc_data_v1") || "null");
    if(stored && Array.isArray(stored.players)){
      return stored;
    }
  } catch(e){
    console.error("Erro ao carregar dados locais:", e);
  }
  return {
    players: initialPlayers.map(name => ({ id: crypto.randomUUID(), name, createdAt: new Date().toISOString() })),
    records: [],
    warnings: [],
    videos: []
  };
}

function persistData(){
  try {
    localStorage.setItem("cimyfc_data_v1", JSON.stringify(data));
  } catch(e){
    console.error("Erro ao salvar dados locais:", e);
  }
  renderAll();
}

/* --- Inicialização (Boot) --- */

async function boot(){
  const session = getCurrentSession();
  if(!session){
    showLogin();
    return;
  }
  hideLogin(session.email);
  data = loadLocalData();
  renderAll();
}

/* --- Operações de Jogadores --- */

async function savePlayer(id){
  const rawName = document.getElementById("fName").value.trim();
  const num = document.getElementById("fNumber").value.trim();
  if(!rawName) return alert("Digite o nome do jogador.");
  const finalName = num ? `${rawName} #${num}` : rawName;

  if(id){
    const p = data.players.find(x => x.id === id);
    if(p) p.name = finalName;
  } else {
    data.players.push({
      id: crypto.randomUUID(),
      name: finalName,
      createdAt: new Date().toISOString()
    });
  }
  persistData();
  closeModal();
}

async function removePlayer(id){
  const p = data.players.find(x => x.id === id);
  if(!p) return;
  if(confirm(`Remover ${p.name}? Os registros históricos serão mantidos.`)){
    data.players = data.players.filter(x => x.id !== id);
    persistData();
  }
}

/* --- Filtros e Registros do Time --- */

function setRecordFilter(filter, btn){
  currentRecordFilter = filter;
  if(btn){
    btn.parentElement.querySelectorAll(".filter-tab").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
  }
  renderRecords();
}

function updateRecordForm(){
  const cat = document.getElementById("rCategory").value;
  const container = document.getElementById("rFormFields");
  const today = new Date().toISOString().slice(0, 10);

  if(cat === "Partida"){
    container.innerHTML = `
      <label>Time adversário</label>
      <input id="rOpponent" placeholder="Ex.: Manchester da Vila, Rival FC">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div><label>Gols Cimy FC</label><input id="rGoalsUs" type="number" min="0" value="0"></div>
        <div><label>Gols Adversário</label><input id="rGoalsThem" type="number" min="0" value="0"></div>
      </div>
      <label>Data da partida</label>
      <input id="rDate" type="date" value="${today}">
      <label>Local / Campo</label>
      <input id="rLocation" placeholder="Ex.: Campo Central, Arena Bairro">
      <label>Destaques / Gols / Escalação</label>
      <textarea id="rDesc" placeholder="Ex.: 2 gols de Ícaro, 1 de Moisés. Jogo pegado no 2º tempo."></textarea>
    `;
  } else if(cat === "Treino"){
    container.innerHTML = `
      <label>Data do treino</label>
      <input id="rDate" type="date" value="${today}">
      <label>Horário</label>
      <input id="rTime" type="time" value="19:00">
      <label>Local</label>
      <input id="rLocation" placeholder="Ex.: Campo de Treinamento">
      <label>Foco do treino</label>
      <input id="rFocus" placeholder="Ex.: Finalização, jogadas ensaiadas, tático">
      <label>Observações gerais</label>
      <textarea id="rDesc" placeholder="Orientações e avisos para o treino"></textarea>
    `;
  } else if(cat === "Evento"){
    container.innerHTML = `
      <label>Nome do evento / campeonato</label>
      <input id="rEventName" placeholder="Ex.: Torneio do Bairro, Confraternização">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div><label>Data</label><input id="rDate" type="date" value="${today}"></div>
        <div><label>Horário</label><input id="rTime" type="time" value="14:00"></div>
      </div>
      <label>Local</label>
      <input id="rLocation" placeholder="Ex.: Estádio Municipal">
      <label>Detalhes do evento</label>
      <textarea id="rDesc" placeholder="Regulamento, horário de chegada, observações"></textarea>
    `;
  } else {
    container.innerHTML = `
      <label>Título do aviso</label>
      <input id="rNoticeTitle" placeholder="Ex.: Mudança de data, Uniforme novo">
      <label>Data</label>
      <input id="rDate" type="date" value="${today}">
      <label>Mensagem / Comunicado</label>
      <textarea id="rDesc" placeholder="Escreva o aviso completo para o time"></textarea>
    `;
  }
}

function openRecordModal(){
  modal("Novo registro do time", `
    <label>Categoria do registro</label>
    <select id="rCategory" onchange="updateRecordForm()">
      <option value="Partida">⚽ Partida</option>
      <option value="Treino">🏃 Treino</option>
      <option value="Evento">🏆 Evento / Torneio</option>
      <option value="Aviso">📢 Aviso / Comunicado</option>
    </select>
    <div id="rFormFields"></div>
    <div class="form-actions">
      <button class="secondary" onclick="closeModal()">Cancelar</button>
      <button class="primary" onclick="saveRecord()">Salvar registro</button>
    </div>
  `);
  updateRecordForm();
}

async function saveRecord(){
  const cat = document.getElementById("rCategory").value;
  let code = "", details = "";

  if(cat === "Partida"){
    const opp = document.getElementById("rOpponent").value.trim() || "Adversário";
    const gus = document.getElementById("rGoalsUs").value || "0";
    const gth = document.getElementById("rGoalsThem").value || "0";
    const date = document.getElementById("rDate").value;
    const loc = document.getElementById("rLocation").value.trim();
    const desc = document.getElementById("rDesc").value.trim();
    code = `Cimy FC ${gus} x ${gth} ${opp}`;
    details = `Data: ${fmtDate(date)}${loc ? " | Local: " + loc : ""}\n${desc}`;
  } else if(cat === "Treino"){
    const date = document.getElementById("rDate").value;
    const time = document.getElementById("rTime").value;
    const loc = document.getElementById("rLocation").value.trim();
    const focus = document.getElementById("rFocus").value.trim();
    const desc = document.getElementById("rDesc").value.trim();
    code = focus ? `Treino: ${focus}` : "Treino do Cimy FC";
    details = `Data: ${fmtDate(date)}${time ? " às " + time : ""}${loc ? " | Local: " + loc : ""}\n${desc}`;
  } else if(cat === "Evento"){
    const evName = document.getElementById("rEventName").value.trim() || "Evento do time";
    const date = document.getElementById("rDate").value;
    const time = document.getElementById("rTime").value;
    const loc = document.getElementById("rLocation").value.trim();
    const desc = document.getElementById("rDesc").value.trim();
    code = evName;
    details = `Data: ${fmtDate(date)}${time ? " às " + time : ""}${loc ? " | Local: " + loc : ""}\n${desc}`;
  } else {
    const title = document.getElementById("rNoticeTitle").value.trim() || "Aviso do time";
    const date = document.getElementById("rDate").value;
    const desc = document.getElementById("rDesc").value.trim();
    code = title;
    details = `Data: ${fmtDate(date)}\n${desc}`;
  }

  const row = {
    id: crypto.randomUUID(),
    playerId: data.players[0]?.id || null,
    code: code,
    type: cat,
    desc: details.trim(),
    date: new Date().toISOString()
  };

  data.records.unshift(row);
  persistData();
  closeModal();
}

async function deleteRecord(id){
  if(confirm("Excluir este registro?")){
    data.records = data.records.filter(x => x.id !== id);
    persistData();
  }
}

/* --- Advertências --- */

async function saveWarning(){
  const pId = document.getElementById("wPlayer").value;
  const reason = document.getElementById("wReason").value.trim();
  const date = document.getElementById("wDate").value;
  const desc = document.getElementById("wDesc").value.trim();

  if(!pId || !reason || !date){
    return alert("Preencha o jogador, o motivo e a data.");
  }

  const row = {
    id: crypto.randomUUID(),
    playerId: pId,
    reason: reason,
    date: date,
    desc: desc
  };

  data.warnings.unshift(row);
  persistData();
  closeModal();
}

async function deleteWarning(id){
  if(confirm("Excluir esta advertência?")){
    data.warnings = data.warnings.filter(x => x.id !== id);
    persistData();
  }
}

/* --- Vídeos --- */

async function saveVideo(id){
  const title = document.getElementById("vTitle").value.trim();
  const date = document.getElementById("vDate").value;
  const time = document.getElementById("vTime").value;
  const status = document.getElementById("vStatus").value;
  const desc = document.getElementById("vDesc").value.trim();

  if(!title) return alert("Digite a ideia/título do vídeo.");
  if(!date) return alert("Selecione a data do vídeo.");

  if(id){
    const v = data.videos.find(x => x.id === id);
    if(v){
      v.title = title;
      v.date = date;
      v.time = time;
      v.status = status;
      v.desc = desc;
    }
  } else {
    data.videos.push({
      id: crypto.randomUUID(),
      title,
      date,
      time,
      status,
      desc
    });
  }
  persistData();
  closeModal();
}

async function deleteVideo(id){
  if(confirm("Excluir este vídeo?")){
    data.videos = data.videos.filter(x => x.id !== id);
    persistData();
  }
}

/* --- Modais e Helpers de UI --- */

function playerOptions(selected = ""){
  return data.players.map(p => `<option value="${p.id}" ${p.id === selected ? "selected" : ""}>${esc(p.name)}</option>`).join("");
}

function modal(title, body){
  document.getElementById("modalContent").innerHTML = `<h2>${title}</h2>${body}`;
  document.getElementById("modal").classList.remove("hidden");
}

function closeModal(){
  document.getElementById("modal").classList.add("hidden");
}

function openPlayerModal(id = null){
  const p = id ? data.players.find(x => x.id === id) : null;
  const parsed = p ? parsePlayer(p.name) : { cleanName: "", number: "" };
  modal(id ? "Editar jogador" : "Adicionar jogador", `
    <label>Nome do jogador</label>
    <input id="fName" value="${esc(parsed.cleanName)}" placeholder="Ex.: Ícaro">
    <label>Número da camisa (opcional)</label>
    <input id="fNumber" type="number" min="0" max="99" value="${esc(parsed.number)}" placeholder="Ex.: 10">
    <div class="form-actions">
      <button class="secondary" onclick="closeModal()">Cancelar</button>
      <button class="primary" onclick="savePlayer('${id || ""}')">Salvar</button>
    </div>
  `);
}

function openWarningModal(playerId = ""){
  modal("Nova advertência", `
    <label>Jogador</label>
    <select id="wPlayer">${playerOptions(playerId)}</select>
    <label>Motivo</label>
    <input id="wReason" placeholder="Ex.: Falta sem aviso, Atraso, Indisciplina">
    <label>Data</label>
    <input id="wDate" type="date" value="${new Date().toISOString().slice(0, 10)}">
    <label>Observação / Detalhes</label>
    <textarea id="wDesc" placeholder="Explique o que aconteceu..."></textarea>
    <div class="form-actions">
      <button class="secondary" onclick="closeModal()">Cancelar</button>
      <button class="primary" onclick="saveWarning()">Salvar</button>
    </div>
  `);
}

function openVideoModal(id = null){
  const v = id ? data.videos.find(x => x.id === id) : null;
  modal(id ? "Editar vídeo" : "Agendar vídeo", `
    <label>Título / Ideia do vídeo</label>
    <input id="vTitle" value="${esc(v ? v.title : "")}" placeholder="Ex.: Melhores momentos da final">
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
      <div><label>Data</label><input id="vDate" type="date" value="${v ? v.date : new Date().toISOString().slice(0, 10)}"></div>
      <div><label>Horário</label><input id="vTime" type="time" value="${v ? (v.time || "18:00") : "18:00"}"></div>
    </div>
    <label>Status</label>
    <select id="vStatus">
      <option value="Ideia" ${v && v.status === "Ideia" ? "selected" : ""}>Ideia</option>
      <option value="Gravando" ${v && v.status === "Gravando" ? "selected" : ""}>Gravando</option>
      <option value="Editando" ${v && v.status === "Editando" ? "selected" : ""}>Editando</option>
      <option value="Pronto" ${v && v.status === "Pronto" ? "selected" : ""}>Pronto para postar</option>
      <option value="Publicado" ${v && v.status === "Publicado" ? "selected" : ""}>Publicado</option>
    </select>
    <label>Descrição / Roteiro</label>
    <textarea id="vDesc" placeholder="Ideia das cenas, músicas, etc.">${esc(v ? v.desc : "")}</textarea>
    <div class="form-actions">
      <button class="secondary" onclick="closeModal()">Cancelar</button>
      <button class="primary" onclick="saveVideo('${id || ""}')">Salvar</button>
    </div>
  `);
}

/* --- Renderização das Telas --- */

function renderRecords(){
  const filtered = currentRecordFilter === "all"
    ? data.records
    : data.records.filter(r => r.type === currentRecordFilter);

  const icons = { "Partida": "⚽", "Treino": "🏃", "Evento": "🏆", "Aviso": "📢" };

  document.getElementById("recordsList").innerHTML = filtered.length
    ? [...filtered].map(r => {
        const icon = icons[r.type] || "📋";
        const lines = (r.desc || "").split("\n");
        const headerInfo = lines[0] || "";
        const bodyNotes = lines.slice(1).join("\n");
        return `
          <div class="item" style="border-left: 4px solid #2e8b57;">
            <div style="flex:1;">
              <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;">
                <span class="tag" style="background:#22303c;color:#4ade80;font-weight:bold;">${icon} ${esc(r.type || "Registro")}</span>
                ${headerInfo ? `<small class="muted">${esc(headerInfo)}</small>` : ""}
              </div>
              <h3 style="font-size:18px;margin-bottom:6px;color:#fff;">${esc(r.code || "Sem título")}</h3>
              ${bodyNotes ? `<p style="white-space:pre-wrap;margin-bottom:6px;color:#cbd5df;">${esc(bodyNotes)}</p>` : ""}
              <small class="muted" style="font-size:11px;">${r.date ? "Registrado em " + new Date(r.date).toLocaleString("pt-BR") : ""}</small>
            </div>
            <div class="actions">
              <button class="danger" onclick="deleteRecord('${r.id}')">Excluir</button>
            </div>
          </div>
        `;
      }).join("")
    : `<div class="empty">Nenhum registro encontrado nesta categoria.</div>`;
}

function renderAll(){
  document.getElementById("countPlayers").textContent = data.players.length;
  document.getElementById("countIds").textContent = data.records.length;
  document.getElementById("countWarnings").textContent = data.warnings.length;
  document.getElementById("countVideos").textContent = data.videos.length;

  document.getElementById("playersList").innerHTML = data.players.length ? data.players.map(p => {
    const ws = data.warnings.filter(w => w.playerId === p.id).length;
    const parsed = parsePlayer(p.name);
    return `<div class="item">
      <div>
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
          ${parsed.number ? `<span style="background:#2e8b57;color:white;font-weight:bold;border-radius:6px;padding:2px 8px;font-size:12px;">#${esc(parsed.number)}</span>` : ""}
          <h3 style="margin:0;">${esc(parsed.cleanName)}</h3>
        </div>
        <span class="tag">${ws} advertência(s)</span>
      </div>
      <div class="actions">
        <button onclick="openWarningModal('${p.id}')">+ Advertência</button>
        <button onclick="openPlayerModal('${p.id}')">Editar</button>
        <button class="danger" onclick="removePlayer('${p.id}')">Remover</button>
      </div>
    </div>`;
  }).join("") : `<div class="empty">Nenhum jogador cadastrado.</div>`;

  renderRecords();

  document.getElementById("warningsList").innerHTML = data.warnings.length ? [...data.warnings].map(w => `
    <div class="item warning">
      <div>
        <h3>${esc(playerName(w.playerId))}</h3>
        <strong>${esc(w.reason || "Advertência")}</strong>
        <p>${esc(w.desc)}</p>
        <small class="muted">${fmtDate(w.date)}</small>
      </div>
      <div class="actions">
        <button class="danger" onclick="deleteWarning('${w.id}')">Excluir</button>
      </div>
    </div>
  `).join("") : `<div class="empty">Nenhuma advertência registrada.</div>`;

  document.getElementById("videosList").innerHTML = data.videos.length ? [...data.videos].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).map(v => {
    const past = v.status !== "Publicado" && new Date(v.date + "T" + (v.time || "23:59")) < new Date();
    return `
      <div class="item ${past ? "overdue" : ""} ${v.status === "Publicado" ? "done" : ""}">
        <div>
          <h3>${esc(v.title)}</h3>
          <span class="tag">${esc(v.status)}</span>
          <p>${fmtDate(v.date)} ${v.time ? "às " + v.time : ""}</p>
          <p>${esc(v.desc)}</p>
        </div>
        <div class="actions">
          <button onclick="openVideoModal('${v.id}')">Editar</button>
          <button class="danger" onclick="deleteVideo('${v.id}')">Excluir</button>
        </div>
      </div>
    `;
  }).join("") : `<div class="empty">Nenhum vídeo agendado.</div>`;
}

/* --- Eventos Globais --- */

document.querySelectorAll(".tabs .tab").forEach(btn => btn.onclick = () => {
  document.querySelectorAll(".tabs .tab, .tab-content").forEach(x => x.classList.remove("active"));
  btn.classList.add("active");
  const target = document.getElementById(btn.dataset.tab);
  if(target) target.classList.add("active");
});

document.getElementById("modal").onclick = e => {
  if(e.target.id === "modal") closeModal();
};

document.getElementById("loginBtn").onclick = login;
document.getElementById("signupBtn").onclick = signup;
document.getElementById("logoutBtn").onclick = logout;

document.getElementById("loginPassword").addEventListener("keydown", e => {
  if(e.key === "Enter") login();
});

document.getElementById("exportBtn").onclick = () => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "cimyfc-backup.json";
  a.click();
  URL.revokeObjectURL(a.href);
};

boot();
