/* Cimy FC — Gestão do Time */

const initialPlayers = ["Ícaro", "Gustavo", "Moisés", "Iago", "Caio", "Yuri", "Paulo Gabriel"];
let data = { players: [], records: [], warnings: [], videos: [], teamDiary: [] };
let currentTeamDiaryFilter = "all";
let selectedMonthlyMonth = null;
let currentMonthlyFilter = "all";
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

function getRatingInfo(val) {
  if (val === null || val === undefined || val === "" || isNaN(Number(val))) return null;
  const num = Number(val);
  const formatted = num.toFixed(1).replace('.', ',');
  if (num <= 4.0) {
    return {
      num,
      formatted,
      level: "baixa",
      label: "Nota Baixa",
      fullLabel: "Nota Baixa (0 a 4)",
      color: "#ef4444",
      accent: "#f87171",
      bgTag: "#7f1d1d",
      textTag: "#fca5a5",
      borderTag: "#ef4444",
      bgCard: "rgba(239, 68, 68, 0.20)",
      desc: "Desempenho abaixo do esperado no mês • Necessita atenção e evolução"
    };
  } else if (num < 7.0) {
    return {
      num,
      formatted,
      level: "regular",
      label: "Nota Regular",
      fullLabel: "Nota Regular (4 a 6)",
      color: "#facc15",
      accent: "#fde047",
      bgTag: "#78350f",
      textTag: "#fef08a",
      borderTag: "#f59e0b",
      bgCard: "rgba(234, 179, 8, 0.20)",
      desc: "Desempenho e comportamento regulares dentro do padrão mensal"
    };
  } else {
    return {
      num,
      formatted,
      level: "alta",
      label: "Nota Alta",
      fullLabel: "Nota Alta (7 a 10)",
      color: "#4ade80",
      accent: "#86efac",
      bgTag: "#064e3b",
      textTag: "#a7f3d0",
      borderTag: "#059669",
      bgCard: "rgba(34, 197, 94, 0.20)",
      desc: "Excelente rendimento, disciplina e atitude exemplar no mês"
    };
  }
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
      if(!Array.isArray(stored.records)) stored.records = [];
      if(!Array.isArray(stored.warnings)) stored.warnings = [];
      if(!Array.isArray(stored.videos)) stored.videos = [];
      if(!Array.isArray(stored.teamDiary)) stored.teamDiary = [];
      return stored;
    }
  } catch(e){
    console.error("Erro ao carregar dados locais:", e);
  }
  return {
    players: initialPlayers.map(name => ({ id: crypto.randomUUID(), name, createdAt: new Date().toISOString() })),
    records: [],
    warnings: [],
    videos: [],
    teamDiary: []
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

  const rawRating = document.getElementById("fRating") ? document.getElementById("fRating").value.trim().replace(",", ".") : "";
  const rating = (rawRating !== "" && !isNaN(Number(rawRating))) ? Math.min(10, Math.max(0, parseFloat(rawRating))) : null;

  const rawExitRisk = document.getElementById("fExitRiskScore") ? document.getElementById("fExitRiskScore").value.trim().replace(",", ".") : "";
  const exitRiskScore = (rawExitRisk !== "" && !isNaN(Number(rawExitRisk))) ? Math.min(10, Math.max(0, parseFloat(rawExitRisk))) : null;

  if(id){
    const p = data.players.find(x => x.id === id);
    if(p) {
      p.name = finalName;
      p.photo = currentEditingPlayerPhoto || null;
      p.rating = rating;
      p.exitRiskScore = exitRiskScore;
    }
  } else {
    data.players.push({
      id: crypto.randomUUID(),
      name: finalName,
      photo: currentEditingPlayerPhoto || null,
      rating,
      exitRiskScore,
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

function updateMatchStatusFields(){
  const st = document.getElementById("rMatchStatus") ? document.getElementById("rMatchStatus").value : "realizado";
  const box = document.getElementById("rMatchSpecificFields");
  if(!box) return;
  const today = new Date().toISOString().slice(0, 10);

  if(st === "agendado"){
    box.innerHTML = `
      <label>Time adversário</label>
      <input id="rOpponent" placeholder="Ex.: Rival FC, Manchester da Vila">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div><label>Data prevista do jogo</label><input id="rDate" type="date" value="${today}"></div>
        <div><label>Horário previsto</label><input id="rTime" type="time" value="16:00"></div>
      </div>
      <label>Local / Campo</label>
      <input id="rLocation" placeholder="Ex.: Campo Central, Arena Bairro">
      <label>Convocação / Instruções para o time</label>
      <textarea id="rDesc" placeholder="Ex.: Uniforme titular verde. Chegar com 30 minutos de antecedência."></textarea>
    `;
  } else {
    box.innerHTML = `
      <label>Time adversário</label>
      <input id="rOpponent" placeholder="Ex.: Manchester da Vila, Rival FC">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div><label>Gols Cimy FC</label><input id="rGoalsUs" type="number" min="0" value="0"></div>
        <div><label>Gols Adversário</label><input id="rGoalsThem" type="number" min="0" value="0"></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div><label>Data da partida</label><input id="rDate" type="date" value="${today}"></div>
        <div><label>Horário (opcional)</label><input id="rTime" type="time" value="16:00"></div>
      </div>
      <label>Local / Campo</label>
      <input id="rLocation" placeholder="Ex.: Campo Central, Arena Bairro">
      <label>Destaques / Gols / Escalação</label>
      <textarea id="rDesc" placeholder="Ex.: 2 gols de Ícaro, 1 de Moisés. Jogo pegado no 2º tempo."></textarea>
    `;
  }
}

function updateRecordForm(){
  const cat = document.getElementById("rCategory").value;
  const container = document.getElementById("rFormFields");
  const today = new Date().toISOString().slice(0, 10);

  if(cat === "Partida"){
    container.innerHTML = `
      <label>Opção da Partida</label>
      <select id="rMatchStatus" onchange="updateMatchStatusFields()">
        <option value="agendado">📅 Agendar Jogo (Partida Futura / Programada)</option>
        <option value="realizado" selected>⚽ Salvar Jogo Realizado (Resultado / Placar)</option>
      </select>
      <div id="rMatchSpecificFields" style="margin-top:10px;"></div>
    `;
    updateMatchStatusFields();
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
  modal("Novo Registro de Partida ou Treino", `
    <label>Categoria do registro</label>
    <select id="rCategory" onchange="updateRecordForm()">
      <option value="Partida">⚽ Partida (Agendar ou Salvar Jogo)</option>
      <option value="Treino">🏃 Treino</option>
      <option value="Evento">🏆 Evento / Torneio</option>
    </select>
    <div id="rFormFields"></div>
    <div class="form-actions">
      <button class="secondary" onclick="closeModal()">Cancelar</button>
      <button class="primary" onclick="saveRecord()">Salvar registro</button>
    </div>
  `);
  updateRecordForm();
}

function openFinishMatchModal(recordId){
  const r = data.records.find(x => x.id === recordId);
  if(!r) return;
  const opp = r.opponent || "Adversário";
  modal("Registrar Placar do Jogo", `
    <p style="color:#cbd5df;margin-bottom:12px;">Preencha o placar final do confronto contra <strong>${esc(opp)}</strong>:</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;">
      <div><label>Gols Cimy FC</label><input id="finGoalsUs" type="number" min="0" value="0"></div>
      <div><label>Gols ${esc(opp)}</label><input id="finGoalsThem" type="number" min="0" value="0"></div>
    </div>
    <label>Destaques / Gols / Observações</label>
    <textarea id="finDesc" placeholder="Quem fez os gols, observações do jogo..."></textarea>
    <div class="form-actions">
      <button class="secondary" onclick="closeModal()">Cancelar</button>
      <button class="primary" onclick="saveFinishedMatch('${r.id}')">Salvar Placar Final</button>
    </div>
  `);
}

function saveFinishedMatch(recordId){
  const r = data.records.find(x => x.id === recordId);
  if(!r) return;
  const opp = r.opponent || "Adversário";
  const gus = document.getElementById("finGoalsUs") ? document.getElementById("finGoalsUs").value || "0" : "0";
  const gth = document.getElementById("finGoalsThem") ? document.getElementById("finGoalsThem").value || "0" : "0";
  const desc = document.getElementById("finDesc") ? document.getElementById("finDesc").value.trim() : "";

  r.matchStatus = "realizado";
  r.goalsUs = gus;
  r.goalsThem = gth;
  r.code = `Cimy FC ${gus} x ${gth} ${opp} (Realizado)`;
  const dateStr = r.matchDate || (r.date ? r.date.slice(0, 10) : "");
  r.desc = `Status: ⚽ Jogo Realizado (Placar: Cimy FC ${gus} x ${gth} ${opp})\nData: ${fmtDate(dateStr)}${r.location ? " | Local: " + r.location : ""}\n${desc}`;
  persistData();
  closeModal();
  renderAll();
}

async function saveRecord(){
  const cat = document.getElementById("rCategory").value;
  let code = "", details = "";
  let matchStatus = "realizado";
  let opp = "", gus = "0", gth = "0", mDate = "", mTime = "", loc = "", desc = "";

  if(cat === "Partida"){
    matchStatus = document.getElementById("rMatchStatus") ? document.getElementById("rMatchStatus").value : "realizado";
    opp = (document.getElementById("rOpponent")?.value || "").trim() || "Adversário";
    mDate = document.getElementById("rDate")?.value || new Date().toISOString().slice(0, 10);
    mTime = document.getElementById("rTime")?.value || "";
    loc = (document.getElementById("rLocation")?.value || "").trim();
    desc = (document.getElementById("rDesc")?.value || "").trim();

    if(matchStatus === "agendado"){
      code = `Cimy FC vs ${opp} (Agendado)`;
      details = `Status: 📅 Jogo Agendado\nData: ${fmtDate(mDate)}${mTime ? " às " + mTime : ""}${loc ? " | Local: " + loc : ""}\n${desc}`;
    } else {
      gus = document.getElementById("rGoalsUs")?.value || "0";
      gth = document.getElementById("rGoalsThem")?.value || "0";
      code = `Cimy FC ${gus} x ${gth} ${opp} (Realizado)`;
      details = `Status: ⚽ Jogo Realizado (Placar: Cimy FC ${gus} x ${gth} ${opp})\nData: ${fmtDate(mDate)}${mTime ? " às " + mTime : ""}${loc ? " | Local: " + loc : ""}\n${desc}`;
    }

    const row = {
      id: crypto.randomUUID(),
      playerId: data.players[0]?.id || null,
      code: code,
      type: "Partida",
      matchStatus: matchStatus,
      opponent: opp,
      goalsUs: gus,
      goalsThem: gth,
      matchDate: mDate,
      matchTime: mTime,
      location: loc,
      desc: details.trim(),
      date: mDate ? new Date(mDate + "T12:00:00").toISOString() : new Date().toISOString()
    };
    data.records.unshift(row);
    persistData();
    closeModal();
    renderAll();
    return;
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
    postedAt: new Date().toISOString(),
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
  const notes = document.getElementById("vNotes") ? document.getElementById("vNotes").value.trim() : "";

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
      v.notes = notes;
    }
  } else {
    data.videos.push({
      id: crypto.randomUUID(),
      title,
      date,
      time,
      status,
      desc,
      notes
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

let currentEditingPlayerPhoto = null;

function handlePlayerPhotoUpload(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Por favor, selecione um arquivo de imagem válido (JPG, PNG ou WEBP).");
    return;
  }

  const reader = new FileReader();
  reader.onload = function(e) {
    const rawData = e.target.result;
    const img = new Image();
    img.onload = function() {
      const maxDim = 400;
      let w = img.width;
      let h = img.height;
      if (w > maxDim || h > maxDim) {
        if (w > h) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
      }
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      currentEditingPlayerPhoto = c.toDataURL("image/jpeg", 0.85);
      updatePhotoModalPreview();
    };
    img.src = rawData;
  };
  reader.readAsDataURL(file);
}

function removeEditingPlayerPhoto() {
  currentEditingPlayerPhoto = null;
  updatePhotoModalPreview();
}

function updatePhotoModalPreview() {
  const previewDiv = document.getElementById("playerPhotoPreviewContainer");
  if (!previewDiv) return;
  if (currentEditingPlayerPhoto) {
    previewDiv.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;">
        <img src="${currentEditingPlayerPhoto}" alt="Foto do atleta" style="width:75px;height:75px;border-radius:12px;object-fit:cover;border:2px solid #2e8b57;box-shadow:0 3px 10px rgba(0,0,0,0.4);display:block;">
        <div>
          <div style="font-size:13px;color:#4ade80;font-weight:bold;margin-bottom:4px;">✓ Foto do rosto pronta</div>
          <button type="button" class="secondary" style="font-size:12px;padding:4px 10px;border-color:#ef4444;color:#ef4444;" onclick="removeEditingPlayerPhoto()">🗑️ Remover Foto</button>
        </div>
      </div>
    `;
  } else {
    previewDiv.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;">
        <div style="width:75px;height:75px;border-radius:12px;background:#0f172a;border:2px dashed #475569;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:30px;">
          👤
        </div>
        <div>
          <div style="font-size:13px;color:#94a3b8;font-weight:bold;">Nenhuma foto selecionada</div>
          <div style="font-size:11px;color:#64748b;">A foto aparecerá no time e no relatório estilo currículo.</div>
        </div>
      </div>
    `;
  }
}

function openPlayerModal(id = null){
  const p = id ? data.players.find(x => x.id === id) : null;
  const parsed = p ? parsePlayer(p.name) : { cleanName: "", number: "" };
  currentEditingPlayerPhoto = p ? (p.photo || null) : null;

  modal(id ? "Editar jogador" : "Adicionar jogador", `
    <label>Nome do jogador</label>
    <input id="fName" value="${esc(parsed.cleanName)}" placeholder="Ex.: Ícaro">
    
    <label>Número da camisa (opcional)</label>
    <input id="fNumber" type="number" min="0" max="99" value="${esc(parsed.number)}" placeholder="Ex.: 10">

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px;background:#0f172a;padding:12px;border-radius:10px;border:1px solid #334155;">
      <div>
        <label style="margin-top:0;font-weight:bold;color:#cbd5df;font-size:13px;">⭐ Nota Mensal do Jogador (0 a 10)</label>
        <input id="fRating" type="number" min="0" max="10" step="0.1" value="${p && p.rating !== undefined && p.rating !== null ? p.rating : ''}" placeholder="Ex.: 8.5">
        <small style="color:#94a3b8;font-size:11px;display:block;margin-top:2px;">Avaliação mensal de conduta e rendimento. Cores: 🔴 0 a 4 (Baixa), 🟡 4 a 6 (Regular), 🟢 7 a 10 (Alta).</small>
      </div>
      <div>
        <label style="margin-top:0;font-weight:bold;color:#cbd5df;font-size:13px;">📉 Risco de Saída (0 a 10)</label>
        <input id="fExitRiskScore" type="number" min="0" max="10" step="0.1" value="${p && p.exitRiskScore !== undefined && p.exitRiskScore !== null ? p.exitRiskScore : ''}" placeholder="Ex.: 7.0">
        <small style="color:#94a3b8;font-size:11px;display:block;margin-top:2px;">Chance de sair do elenco (opcional).</small>
      </div>
    </div>

    <label style="margin-top:14px;display:block;font-weight:bold;">Foto do Rosto (Identificação do Atleta)</label>
    <div id="playerPhotoPreviewContainer" style="margin-bottom:12px;background:#0f172a;padding:10px;border-radius:10px;border:1px solid #334155;"></div>

    <div style="margin-bottom:16px;">
      <label for="fPhotoInput" style="display:inline-flex;align-items:center;gap:6px;padding:9px 15px;background:#2e8b57;color:#fff;border-radius:8px;font-size:13px;font-weight:bold;cursor:pointer;">
        📷 Escolher Foto do Rosto
      </label>
      <input id="fPhotoInput" type="file" accept="image/*" onchange="handlePlayerPhotoUpload(event)" style="display:none;">
      <small style="display:block;color:#94a3b8;margin-top:6px;font-size:12px;">Dica: fotos nítidas do rosto ficam perfeitas estilo currículo no relatório.</small>
    </div>

    <div class="form-actions">
      <button class="secondary" onclick="closeModal()">Cancelar</button>
      <button class="primary" onclick="savePlayer('${id || ""}')">Salvar</button>
    </div>
  `);

  updatePhotoModalPreview();
}


/* --- Gestão de Status de Risco e Análise (Exclusivo Administradores) --- */

function openPlayerRiskModal(playerId) {
  const p = data.players.find(x => x.id === playerId);
  if (!p) return alert("Jogador não encontrado.");

  const parsed = parsePlayer(p.name);
  const currentStatus = p.riskStatus || "regular";
  const currentReason = p.riskReason || "";
  const currentLevel = p.riskLevel || (currentStatus === "risco" ? "vermelho" : (currentStatus === "analise" ? "amarelo" : "verde"));

  modal(`Avaliação Disciplinar — ${esc(parsed.cleanName)}`, `
    <div style="background:#1e293b;padding:12px;border-radius:10px;margin-bottom:14px;border:1px solid #334155;display:flex;align-items:center;gap:12px;">
      ${p.photo ? `
        <img src="${p.photo}" alt="${esc(parsed.cleanName)}" style="width:52px;height:52px;border-radius:10px;object-fit:cover;border:2px solid #2e8b57;flex-shrink:0;">
      ` : `
        <div style="width:52px;height:52px;border-radius:10px;background:#0f172a;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:24px;flex-shrink:0;border:1px solid #334155;">👤</div>
      `}
      <div style="flex:1;">
        <p style="margin:0 0 4px 0;font-size:14px;color:#cbd5e1;">
          👤 <strong>Atleta:</strong> ${esc(parsed.cleanName)} ${parsed.number ? `(#${esc(parsed.number)})` : ""}
        </p>
        <p style="margin:0;font-size:12px;color:#94a3b8;">
          Exclusivo para administradores: defina se o atleta está sob observação (em análise) ou corre risco iminente de desligamento do clube.
        </p>
      </div>
    </div>

    <label style="font-weight:bold;margin-bottom:6px;display:block;">Situação do Jogador</label>
    <select id="riskStatusSelect" onchange="onRiskStatusChange()" style="width:100%;padding:10px;border-radius:8px;background:#0f172a;color:#fff;border:1px solid #475569;margin-bottom:14px;font-size:14px;">
      <option value="regular" ${currentStatus === "regular" ? "selected" : ""}>🟢 Regular (Ativo e sem risco no elenco)</option>
      <option value="analise" ${currentStatus === "analise" ? "selected" : ""}>🟡 Em Análise (Atenção / Sob observação da comissão)</option>
      <option value="risco" ${currentStatus === "risco" ? "selected" : ""}>🔴 Risco de Saída (Corre risco de sair do time)</option>
    </select>

    <div id="riskLevelContainer" style="margin-bottom:14px;${currentStatus === 'regular' ? 'display:none;' : ''}">
      <label style="font-weight:bold;margin-bottom:6px;display:block;">Cor de Destaque / Nível de Atenção</label>
      <select id="riskLevelSelect" style="width:100%;padding:10px;border-radius:8px;background:#0f172a;color:#fff;border:1px solid #475569;font-size:14px;">
        <option value="amarelo" ${currentLevel === "amarelo" ? "selected" : ""}>🟡 Amarelo — Alerta de Atenção (Em análise)</option>
        <option value="vermelho" ${currentLevel === "vermelho" ? "selected" : ""}>🔴 Vermelho — Alerta Crítico (Corre risco de sair do time)</option>
      </select>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px;background:#0f172a;padding:10px;border-radius:8px;border:1px solid #334155;">
      <div>
        <label style="margin-top:0;font-weight:bold;display:block;color:#cbd5df;font-size:13px;">📉 Risco de Saída (0 a 10)</label>
        <input id="riskScoreInput" type="number" min="0" max="10" step="0.1" value="${p && p.exitRiskScore !== undefined && p.exitRiskScore !== null ? p.exitRiskScore : ''}" placeholder="Ex.: 8.0" style="width:100%;padding:9px;border-radius:6px;background:#1e293b;color:#fff;border:1px solid #475569;font-size:13px;">
        <small style="color:#94a3b8;font-size:11px;display:block;margin-top:2px;">Opcional: nota da chance de sair.</small>
      </div>
      <div>
        <label style="margin-top:0;font-weight:bold;display:block;color:#cbd5df;font-size:13px;">⭐ Nota Mensal do Jogador (0 a 10)</label>
        <input id="riskRatingInput" type="number" min="0" max="10" step="0.1" value="${p && p.rating !== undefined && p.rating !== null ? p.rating : ''}" placeholder="Ex.: 8.5" style="width:100%;padding:9px;border-radius:6px;background:#1e293b;color:#fff;border:1px solid #475569;font-size:13px;">
        <small style="color:#94a3b8;font-size:11px;display:block;margin-top:2px;">Nota mensal: 🔴 0 a 4 (Vermelha - Baixa), 🟡 4 a 6 (Amarela - Regular), 🟢 7 a 10 (Verde - Alta).</small>
      </div>
    </div>

    <label style="font-weight:bold;margin-bottom:6px;display:block;">Motivo / Justificativa (Opcional)</label>
    <textarea id="riskReasonInput" placeholder="Ex.: Faltas consecutivas sem aviso prévio, advertências repetidas, queda de rendimento..." style="width:100%;min-height:90px;padding:10px;border-radius:8px;background:#0f172a;color:#fff;border:1px solid #475569;margin-bottom:14px;font-size:14px;">${esc(currentReason)}</textarea>

    <div class="form-actions" style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
      <button class="secondary" onclick="closeModal()">Cancelar</button>
      ${currentStatus !== "regular" ? `<button class="secondary" style="border-color:#ef4444;color:#ef4444;" onclick="clearPlayerRiskStatus('${playerId}')">Remover Status</button>` : ""}
      <button class="primary" style="background:#2e8b57;" onclick="savePlayerRiskStatus('${playerId}')">Salvar Situação</button>
    </div>
  `);
}

function onRiskStatusChange() {
  const sel = document.getElementById("riskStatusSelect");
  const lvlContainer = document.getElementById("riskLevelContainer");
  const lvlSel = document.getElementById("riskLevelSelect");
  if (!sel || !lvlContainer || !lvlSel) return;

  if (sel.value === "regular") {
    lvlContainer.style.display = "none";
  } else if (sel.value === "analise") {
    lvlContainer.style.display = "block";
    lvlSel.value = "amarelo";
  } else if (sel.value === "risco") {
    lvlContainer.style.display = "block";
    lvlSel.value = "vermelho";
  }
}

function savePlayerRiskStatus(playerId) {
  const p = data.players.find(x => x.id === playerId);
  if (!p) return alert("Jogador não encontrado.");

  const status = document.getElementById("riskStatusSelect").value;
  const level = document.getElementById("riskLevelSelect") ? document.getElementById("riskLevelSelect").value : (status === "risco" ? "vermelho" : "amarelo");
  const reason = (document.getElementById("riskReasonInput").value || "").trim();

  const rawScore = document.getElementById("riskScoreInput") ? document.getElementById("riskScoreInput").value.trim().replace(",", ".") : "";
  const exitRiskScore = (rawScore !== "" && !isNaN(Number(rawScore))) ? Math.min(10, Math.max(0, parseFloat(rawScore))) : null;

  const rawRate = document.getElementById("riskRatingInput") ? document.getElementById("riskRatingInput").value.trim().replace(",", ".") : "";
  const rating = (rawRate !== "" && !isNaN(Number(rawRate))) ? Math.min(10, Math.max(0, parseFloat(rawRate))) : null;

  p.exitRiskScore = exitRiskScore;
  p.rating = rating;

  const session = getCurrentSession();
  const adminEmail = session ? session.email : "Administração";

  if (status === "regular") {
    p.riskStatus = "regular";
    p.riskLevel = "verde";
    p.riskReason = "";
    p.riskUpdatedAt = new Date().toISOString();
    p.riskUpdatedBy = adminEmail;
  } else {
    p.riskStatus = status;
    p.riskLevel = level;
    p.riskReason = reason;
    p.riskUpdatedAt = new Date().toISOString();
    p.riskUpdatedBy = adminEmail;
  }

  persistData();
  closeModal();
  alert(`Situação de ${parsePlayer(p.name).cleanName} atualizada com sucesso!`);
}

function clearPlayerRiskStatus(playerId) {
  const p = data.players.find(x => x.id === playerId);
  if (!p) return;
  p.riskStatus = "regular";
  p.riskLevel = "verde";
  p.riskReason = "";
  p.exitRiskScore = null;
  p.riskUpdatedAt = new Date().toISOString();
  persistData();
  closeModal();
  alert("Status de risco removido. O jogador retornou à situação regular.");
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
    <label>Observações / Avisos extras (aparece no relatório e imagem)</label>
    <textarea id="vNotes" placeholder="Ex.: Levar meião reserva, gravação no campo B, atenção à chuva...">${esc(v ? (v.notes || "") : "")}</textarea>
    <div class="form-actions" style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
      <button class="secondary" onclick="closeModal()">Cancelar</button>
      ${id ? `<button type="button" class="secondary" style="background:#1b4d2e;color:#86efac;border-color:#2e8b57;font-weight:bold;" onclick="openVideoImageModal('${id}')">📸 Gerar Imagem do Vídeo</button>` : ""}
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
        const isPartida = r.type === "Partida";
        const isAg = r.matchStatus === "agendado" || (r.code && r.code.includes("(Agendado)")) || (r.desc && r.desc.includes("Jogo Agendado"));
        const lines = (r.desc || "").split("\n");
        const headerInfo = lines[0] || "";
        const bodyNotes = lines.slice(1).join("\n");
        return `
          <div class="item" style="border-left: 4px solid ${isPartida ? (isAg ? '#3b82f6' : '#22c55e') : '#2e8b57'};">
            <div style="flex:1;">
              <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;flex-wrap:wrap;">
                <span class="tag" style="background:#22303c;color:#4ade80;font-weight:bold;">${icon} ${esc(r.type || "Registro")}</span>
                ${isPartida ? `
                  <span class="tag" style="background:${isAg ? '#1e3a5f' : '#14532d'};color:${isAg ? '#93c5fd' : '#86efac'};font-weight:bold;border:1px solid ${isAg ? '#3b82f6' : '#22c55e'};">
                    ${isAg ? '📅 AGENDADO' : '⚽ REALIZADO'}
                  </span>
                ` : ""}
                ${headerInfo ? `<small class="muted">${esc(headerInfo)}</small>` : ""}
              </div>
              <h3 style="font-size:18px;margin-bottom:6px;color:#fff;">${esc(r.code || "Sem título")}</h3>
              ${bodyNotes ? `<p style="white-space:pre-wrap;margin-bottom:6px;color:#cbd5df;">${esc(bodyNotes)}</p>` : ""}
              <small class="muted" style="font-size:11px;">${r.date ? "Registrado em " + new Date(r.date).toLocaleString("pt-BR") : ""}</small>
            </div>
            <div class="actions">
              ${isPartida && isAg ? `<button style="background:#1b4d2e;color:#86efac;border-color:#2e8b57;font-weight:bold;" onclick="openFinishMatchModal('${r.id}')">⚽ Registrar Placar</button>` : ""}
              <button class="danger" onclick="deleteRecord('${r.id}')">Excluir</button>
            </div>
          </div>
        `;
      }).join("")
    : `<div class="empty">Nenhum registro encontrado nesta categoria.</div>`;
}

function buildPlayerReport(playerId){
  const player = data.players.find(p => p.id === playerId);
  if(!player) return null;
  const parsed = parsePlayer(player.name);
  const warnings = data.warnings
    .filter(w => w.playerId === playerId)
    .sort((a, b) => new Date(b.postedAt || b.date) - new Date(a.postedAt || a.date));
  const records = data.records
    .filter(r => r.playerId === playerId)
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  const postedLabel = value => {
    const d = value ? new Date(value) : null;
    return d && !Number.isNaN(d.getTime()) ? d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "Data não registrada";
  };
  const reportLines = [
    "RELATÓRIO INDIVIDUAL — CIMY FC",
    `Jogador: ${parsed.cleanName}${parsed.number ? ` (#${parsed.number})` : ""}`,
    `Gerado em: ${postedLabel(new Date().toISOString())}`,
    "",
    ...(player.rating !== null && player.rating !== undefined ? [
      `⭐ NOTA MENSAL DO ATLETA: ${Number(player.rating).toFixed(1).replace('.', ',')} / 10 (${getRatingInfo(player.rating)?.label || 'Avaliação Mensal'})`
    ] : []),
    ...(player.exitRiskScore !== null && player.exitRiskScore !== undefined ? [
      `📉 CHANCE / RISCO DE SAÍDA DO TIME: ${Number(player.exitRiskScore).toFixed(1).replace('.', ',')} / 10`
    ] : []),
    ...((player.rating !== null || player.exitRiskScore !== null) ? [""] : []),
    ...(player.riskStatus && player.riskStatus !== "regular" ? [
      "==============================================",
      (player.riskStatus === "risco" || player.riskLevel === "vermelho") ? "🚨 ALERTA MÁXIMO: CORRE RISCO DE SAIR DO TIME" : "⚠️ ATENÇÃO: ATLETA EM ANÁLISE PELA COMISSÃO",
      (player.riskStatus === "risco" || player.riskLevel === "vermelho") ? "Situação Crítica: Atleta sob risco de desligamento do elenco." : "Situação: Atleta sob monitoramento disciplinar e técnico.",
      ...(player.exitRiskScore !== null && player.exitRiskScore !== undefined ? [`Índice de risco de saída avaliado: ${Number(player.exitRiskScore).toFixed(1).replace('.', ',')} de 10`] : []),
      ...(player.riskReason ? [`Motivo registrado: "${player.riskReason}"`] : []),
      `Atualizado em: ${player.riskUpdatedAt ? new Date(player.riskUpdatedAt).toLocaleString('pt-BR') : 'Data não registrada'}`,
      "==============================================",
      ""
    ] : []),
    `ADVERTÊNCIAS (${warnings.length})`,
    ...(warnings.length ? warnings.flatMap((w, i) => [
      `${i + 1}. ${w.reason || "Advertência"}`,
      `   Registrada em: ${postedLabel(w.postedAt || w.date)}`,
      ...(w.date ? [`   Data do ocorrido: ${fmtDate(w.date)}`] : []),
      ...(w.desc ? [`   Detalhes: ${w.desc}`] : []),
      ""
    ]) : ["Nenhuma advertência registrada.", ""]),
    `REGISTROS DO TIME (${records.length})`,
    ...(records.length ? records.flatMap((r, i) => [
      `${i + 1}. ${r.type || "Registro"}: ${r.code || "Sem título"}`,
      `   Publicado em: ${postedLabel(r.date)}`,
      ...(r.desc ? [`   Detalhes: ${r.desc}`] : []),
      ""
    ]) : ["Nenhum registro individual vinculado a este jogador."]),
    "",
    "Este relatório contém somente informações esportivas e advertências vinculadas ao jogador."
  ];
  return { playerName: parsed.cleanName, text: reportLines.join("\n"), warnings, records };
}

async function sharePlayerReport(playerId){
  const report = buildPlayerReport(playerId);
  if(!report) return alert("Não foi possível gerar o relatório do jogador.");
  const fileName = `relatorio-${report.playerName.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "jogador"}.txt`;
  const blob = new Blob([report.text], {type: "text/plain;charset=utf-8"});
  const file = new File([blob], fileName, {type: "text/plain"});
  if(navigator.share && navigator.canShare && navigator.canShare({files:[file]})){
    try {
      await navigator.share({title: `Relatório — ${report.playerName}`, text: `Relatório individual de ${report.playerName}`, files:[file]});
      return;
    } catch(error) {
      if(error.name === "AbortError") return;
      console.warn("Compartilhamento de arquivo indisponível:", error);
    }
  } else if(navigator.share){
    try {
      await navigator.share({title: `Relatório — ${report.playerName}`, text: report.text});
      return;
    } catch(error) {
      if(error.name === "AbortError") return;
      console.warn("Compartilhamento indisponível:", error);
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
  alert("Relatório salvo como arquivo de texto.");
}


/* =========================================================================
   SISTEMA DE RELATÓRIO DO ATLETA COM 9 DECORAÇÕES ECOLÓGICAS (MEIO AMBIENTE)
   ========================================================================= */

const ECO_THEMES = [
  {
    id: "floresta",
    name: "Floresta Viva & Amazônia",
    badge: "🌿 ECO TEMA 1: FLORESTA VIVA",
    slogan: "Preservação das Matas e Biodiversidade",
    bg1: "#061a0c",
    bg2: "#0f3d1b",
    cardBg: "rgba(8, 28, 14, 0.92)",
    accent: "#4ade80",
    accentLight: "#86efac",
    border: "#22c55e",
    textMuted: "#a3b899",
    drawDecorations: function(ctx, w, h) {
      // Desenha folhas tropicais e ramagens nos cantos
      ctx.save();
      ctx.fillStyle = "rgba(34, 197, 94, 0.15)";
      // Folha grande canto sup esquerdo
      drawLeaf(ctx, 40, 40, 160, 90, 0.7);
      drawLeaf(ctx, 120, 20, 130, 70, 1.1);
      drawLeaf(ctx, 10, 110, 120, 60, 0.3);
      // Folha grande canto inf direito
      drawLeaf(ctx, w - 60, h - 60, 180, 100, -2.4);
      drawLeaf(ctx, w - 140, h - 30, 140, 75, -2.1);
      drawLeaf(ctx, w - 30, h - 130, 130, 65, -2.8);
      // Vinhas sutis nas laterais
      ctx.strokeStyle = "rgba(74, 222, 128, 0.25)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(30, 250);
      ctx.bezierCurveTo(60, 400, 10, 600, 40, 800);
      ctx.bezierCurveTo(60, 1000, 20, 1150, 40, 1300);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w - 30, 250);
      ctx.bezierCurveTo(w - 60, 400, w - 10, 600, w - 40, 800);
      ctx.bezierCurveTo(w - 60, 1000, w - 20, 1150, w - 40, 1300);
      ctx.stroke();
      ctx.restore();
    }
  },
  {
    id: "aguas",
    name: "Preservação das Águas & Rios",
    badge: "💧 ECO TEMA 2: ÁGUAS LIMPAS",
    slogan: "Cuidando das Nascentes e Rios",
    bg1: "#02201c",
    bg2: "#075985",
    cardBg: "rgba(3, 37, 36, 0.92)",
    accent: "#38bdf8",
    accentLight: "#7dd3fc",
    border: "#0ea5e9",
    textMuted: "#94a3b8",
    drawDecorations: function(ctx, w, h) {
      // Ondas e fluxos de água estilizados
      ctx.save();
      // Ondas superiores
      ctx.strokeStyle = "rgba(56, 189, 248, 0.22)";
      ctx.lineWidth = 4;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 80 + i * 28);
        ctx.bezierCurveTo(w * 0.25, 40 + i * 28, w * 0.75, 120 + i * 28, w, 80 + i * 28);
        ctx.stroke();
      }
      // Ondas inferiores
      ctx.strokeStyle = "rgba(45, 212, 191, 0.25)";
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(0, h - 140 + i * 25);
        ctx.bezierCurveTo(w * 0.35, h - 90 + i * 25, w * 0.65, h - 170 + i * 25, w, h - 120 + i * 25);
        ctx.stroke();
      }
      // Gotas d'água ecológicas decorativas
      drawWaterDrop(ctx, 100, 180, 22, "#38bdf8");
      drawWaterDrop(ctx, w - 100, 180, 20, "#2dd4bf");
      drawWaterDrop(ctx, 80, h - 220, 24, "#2dd4bf");
      drawWaterDrop(ctx, w - 90, h - 220, 26, "#38bdf8");
      ctx.restore();
    }
  },
  {
    id: "solar",
    name: "Sol, Terra & Energia Limpa",
    badge: "☀️ ECO TEMA 3: TERRA & SOL",
    slogan: "Sustentabilidade e Energia Renovável",
    bg1: "#1c180a",
    bg2: "#3f2e08",
    cardBg: "rgba(28, 22, 10, 0.92)",
    accent: "#facc15",
    accentLight: "#fef08a",
    border: "#eab308",
    textMuted: "#d6d3d1",
    drawDecorations: function(ctx, w, h) {
      // Raios solares suaves partindo do topo
      ctx.save();
      const grad = ctx.createRadialGradient(w / 2, 0, 50, w / 2, 0, 700);
      grad.addColorStop(0, "rgba(250, 204, 21, 0.25)");
      grad.addColorStop(1, "rgba(250, 204, 21, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(w / 2, 0, 700, 0, Math.PI);
      ctx.fill();

      // Raios geométricos de energia solar
      ctx.strokeStyle = "rgba(250, 204, 21, 0.12)";
      ctx.lineWidth = 3;
      for (let angle = 0.2; angle < Math.PI - 0.2; angle += 0.25) {
        ctx.beginPath();
        ctx.moveTo(w / 2, 0);
        ctx.lineTo(w / 2 + Math.cos(angle) * 750, Math.sin(angle) * 750);
        ctx.stroke();
      }

      // Brotos e germinações na base
      drawSprout(ctx, 120, h - 70, 50, "#4ade80");
      drawSprout(ctx, w - 120, h - 70, 50, "#facc15");
      ctx.restore();
    }
  },
  {
    id: "ecocampeao",
    name: "Eco Campeão & Futuro Verde",
    badge: "🏆 ECO TEMA 4: CAMPEÃO DO FUTURO",
    slogan: "Atitude Esportiva e Consciência Ecológica",
    bg1: "#031c15",
    bg2: "#064e3b",
    cardBg: "rgba(4, 34, 26, 0.92)",
    accent: "#10b981",
    accentLight: "#6ee7b7",
    border: "#059669",
    textMuted: "#a7f3d0",
    drawDecorations: function(ctx, w, h) {
      // Brasão / Laurel esportivo verde e linhas de velocidade sustentável
      ctx.save();
      ctx.strokeStyle = "rgba(16, 185, 129, 0.3)";
      ctx.lineWidth = 3;
      // Cantos tecnológicos eco
      drawEcoCorners(ctx, 35, 35, w - 70, h - 70, 40);
      // Faixas diagonais dinâmicas de energia verde
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(w - 180 + i * 25, 0);
        ctx.lineTo(w, 180 - i * 25);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, h - 180 + i * 25);
        ctx.lineTo(180 - i * 25, h);
        ctx.stroke();
      }
      ctx.restore();
    }
  },
  {
    id: "raizes",
    name: "Raízes & Biodiversidade",
    badge: "🌱 ECO TEMA 5: RAÍZES DA TERRA",
    slogan: "Força, Tradição e Respeito à Natureza",
    bg1: "#141812",
    bg2: "#2d381c",
    cardBg: "rgba(22, 26, 18, 0.92)",
    accent: "#a3e635",
    accentLight: "#bef264",
    border: "#84cc16",
    textMuted: "#cbd5e1",
    drawDecorations: function(ctx, w, h) {
      // Raízes e ramos entrelaçados
      ctx.save();
      ctx.strokeStyle = "rgba(163, 230, 53, 0.22)";
      ctx.lineWidth = 4;
      // Raízes inferiores
      ctx.beginPath();
      ctx.moveTo(w / 2, h);
      ctx.quadraticCurveTo(w * 0.3, h - 120, 60, h - 40);
      ctx.moveTo(w / 2, h);
      ctx.quadraticCurveTo(w * 0.7, h - 120, w - 60, h - 40);
      ctx.moveTo(w / 2, h);
      ctx.quadraticCurveTo(w * 0.45, h - 160, 180, h - 20);
      ctx.moveTo(w / 2, h);
      ctx.quadraticCurveTo(w * 0.55, h - 160, w - 180, h - 20);
      ctx.stroke();

      // Ramos folhosos subindo nas laterais
      for (let y = 300; y < h - 200; y += 180) {
        drawLeaf(ctx, 35, y, 55, 30, 0.5);
        drawLeaf(ctx, w - 35, y + 60, 55, 30, 2.6);
      }
      ctx.restore();
    }
  },
  {
    id: "aurora",
    name: "Aurora & Ar Puro (Camada de Ozônio)",
    badge: "🌌 ECO TEMA 6: AURORA & AR PURO",
    slogan: "Preservação do Ar e Camada de Ozônio",
    bg1: "#070b1e",
    bg2: "#0f1b3b",
    cardBg: "rgba(11, 20, 48, 0.92)",
    accent: "#22d3ee",
    accentLight: "#c084fc",
    border: "#06b6d4",
    textMuted: "#93c5fd",
    drawDecorations: function(ctx, w, h) {
      ctx.save();
      // Faixas onduladas luminosas de Aurora Boreal no topo e centro
      const auroraGrad = ctx.createLinearGradient(0, 0, w, 350);
      auroraGrad.addColorStop(0, "rgba(34, 211, 238, 0.22)");
      auroraGrad.addColorStop(0.5, "rgba(168, 85, 247, 0.20)");
      auroraGrad.addColorStop(1, "rgba(34, 211, 238, 0)");
      ctx.fillStyle = auroraGrad;
      ctx.beginPath();
      ctx.moveTo(0, 40);
      ctx.bezierCurveTo(w * 0.3, 140, w * 0.65, 30, w, 110);
      ctx.lineTo(w, 280);
      ctx.bezierCurveTo(w * 0.7, 360, w * 0.35, 200, 0, 310);
      ctx.closePath();
      ctx.fill();

      // Segunda onda suave de aurora na parte inferior
      const auroraGrad2 = ctx.createLinearGradient(0, h - 300, w, h);
      auroraGrad2.addColorStop(0, "rgba(168, 85, 247, 0)");
      auroraGrad2.addColorStop(0.5, "rgba(34, 211, 238, 0.18)");
      auroraGrad2.addColorStop(1, "rgba(192, 132, 252, 0.15)");
      ctx.fillStyle = auroraGrad2;
      ctx.beginPath();
      ctx.moveTo(0, h - 180);
      ctx.bezierCurveTo(w * 0.4, h - 260, w * 0.6, h - 120, w, h - 200);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Constelações e partículas luminosas de oxigênio/ozônio puro
      drawAuroraSparkle(ctx, 80, 80, 18, "#22d3ee");
      drawAuroraSparkle(ctx, w - 85, 90, 20, "#c084fc");
      drawAuroraSparkle(ctx, 110, 260, 14, "#38bdf8");
      drawAuroraSparkle(ctx, w - 100, 270, 16, "#e879f9");
      drawAuroraSparkle(ctx, 70, h - 100, 18, "#c084fc");
      drawAuroraSparkle(ctx, w - 75, h - 110, 22, "#22d3ee");
      drawAuroraSparkle(ctx, w / 2, h - 50, 15, "#a855f7");

      // Linhas estelares sutis ligando pontos no topo
      ctx.strokeStyle = "rgba(34, 211, 238, 0.15)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(80, 80); ctx.lineTo(160, 50); ctx.lineTo(240, 95);
      ctx.moveTo(w - 85, 90); ctx.lineTo(w - 170, 60); ctx.lineTo(w - 250, 105);
      ctx.stroke();

      ctx.restore();
    }
  },
  {
    id: "fauna",
    name: "Guardião da Fauna & Biomas Silvestres",
    badge: "🐆 ECO TEMA 7: GUARDIÃO DA FAUNA",
    slogan: "Proteção da Fauna e Preservação dos Biomas",
    bg1: "#1c1106",
    bg2: "#38200a",
    cardBg: "rgba(28, 17, 8, 0.92)",
    accent: "#f59e0b",
    accentLight: "#fde68a",
    border: "#d97706",
    textMuted: "#fed7aa",
    drawDecorations: function(ctx, w, h) {
      ctx.save();
      // Silhuetas e faixas âmbar terrosas
      const faunaGrad = ctx.createRadialGradient(w / 2, h, 60, w / 2, h, 650);
      faunaGrad.addColorStop(0, "rgba(245, 158, 11, 0.22)");
      faunaGrad.addColorStop(1, "rgba(245, 158, 11, 0)");
      ctx.fillStyle = faunaGrad;
      ctx.beginPath();
      ctx.arc(w / 2, h, 650, Math.PI, 0);
      ctx.fill();

      // Pegadas da fauna brasileira (onça / felino silvestre) subindo sutilmente nas bordas laterais
      for (let i = 0; i < 4; i++) {
        const yL = 360 + i * 220;
        const yR = 470 + i * 220;
        drawPawPrint(ctx, 42, yL, 32, "rgba(245, 158, 11, 0.20)", -0.2);
        drawPawPrint(ctx, w - 42, yR, 32, "rgba(251, 191, 36, 0.20)", 0.25);
      }

      // Moldura com cantos geométricos e relevo serrano na base
      ctx.strokeStyle = "rgba(245, 158, 11, 0.3)";
      ctx.lineWidth = 2.5;
      // Relevo estilizado de serras do Pantanal/Cerrado na base
      ctx.beginPath();
      ctx.moveTo(35, h - 70);
      ctx.lineTo(w * 0.2, h - 110);
      ctx.lineTo(w * 0.35, h - 80);
      ctx.lineTo(w * 0.5, h - 130);
      ctx.lineTo(w * 0.68, h - 85);
      ctx.lineTo(w * 0.85, h - 115);
      ctx.lineTo(w - 35, h - 70);
      ctx.stroke();

      // Cantos étnicos sofisticados
      drawEcoCorners(ctx, 45, 45, w - 90, h - 90, 50);
      ctx.restore();
    }
  },
  {
    id: "geleiras",
    name: "Geleiras & Clima Polar Global",
    badge: "❄️ ECO TEMA 8: GELEIRAS & CLIMA GLOBAL",
    slogan: "Combate ao Aquecimento Global e Equilíbrio Polar",
    bg1: "#05131f",
    bg2: "#0c2b44",
    cardBg: "rgba(8, 28, 48, 0.92)",
    accent: "#38bdf8",
    accentLight: "#e0f2fe",
    border: "#0ea5e9",
    textMuted: "#bae6fd",
    drawDecorations: function(ctx, w, h) {
      ctx.save();
      // Brilho glacial nos cantos e centro
      const iceGrad = ctx.createLinearGradient(0, 0, w, h);
      iceGrad.addColorStop(0, "rgba(56, 189, 248, 0.15)");
      iceGrad.addColorStop(0.5, "rgba(14, 165, 233, 0.05)");
      iceGrad.addColorStop(1, "rgba(224, 242, 254, 0.12)");
      ctx.fillStyle = iceGrad;
      ctx.fillRect(0, 0, w, h);

      // Cristais de gelo facetados hexagonais nos cantos e laterais
      drawIceCrystal(ctx, 80, 80, 36, "#38bdf8");
      drawIceCrystal(ctx, w - 80, 80, 36, "#7dd3fc");
      drawIceCrystal(ctx, 60, h - 95, 42, "#7dd3fc");
      drawIceCrystal(ctx, w - 60, h - 95, 42, "#38bdf8");
      drawIceCrystal(ctx, 40, h / 2, 26, "rgba(56, 189, 248, 0.4)");
      drawIceCrystal(ctx, w - 40, h / 2, 26, "rgba(125, 211, 252, 0.4)");

      // Facetas geométricas angulares de geleiras no topo e base
      ctx.strokeStyle = "rgba(186, 230, 253, 0.25)";
      ctx.lineWidth = 2;
      // Facetas topo
      ctx.beginPath();
      ctx.moveTo(120, 35);
      ctx.lineTo(190, 75);
      ctx.lineTo(260, 35);
      ctx.lineTo(330, 75);
      ctx.moveTo(w - 120, 35);
      ctx.lineTo(w - 190, 75);
      ctx.lineTo(w - 260, 35);
      ctx.lineTo(w - 330, 75);
      ctx.stroke();

      // Facetas base
      ctx.beginPath();
      ctx.moveTo(120, h - 35);
      ctx.lineTo(200, h - 85);
      ctx.lineTo(280, h - 35);
      ctx.moveTo(w - 120, h - 35);
      ctx.lineTo(w - 200, h - 85);
      ctx.lineTo(w - 280, h - 35);
      ctx.stroke();

      ctx.restore();
    }
  },
  {
    id: "circular",
    name: "Economia Circular & Zero Resíduo",
    badge: "♻️ ECO TEMA 9: ECONOMIA CIRCULAR",
    slogan: "Tecnologia Sustentável e Zero Desperdício",
    bg1: "#071715",
    bg2: "#11302b",
    cardBg: "rgba(9, 27, 24, 0.92)",
    accent: "#2dd4bf",
    accentLight: "#99f6e4",
    border: "#14b8a6",
    textMuted: "#ccfbf1",
    drawDecorations: function(ctx, w, h) {
      ctx.save();
      // Emblemas circulares de reciclagem ecológica nos cantos
      drawCircularLoop(ctx, 80, 80, 34, "#2dd4bf");
      drawCircularLoop(ctx, w - 80, 80, 34, "#5eead4");
      drawCircularLoop(ctx, 80, h - 90, 38, "#5eead4");
      drawCircularLoop(ctx, w - 80, h - 90, 38, "#2dd4bf");

      // Circuitos tecnológicos verdes de energia limpa pelas laterais
      ctx.strokeStyle = "rgba(45, 212, 191, 0.22)";
      ctx.lineWidth = 2.5;

      // Circuito lateral esquerdo
      ctx.beginPath();
      ctx.moveTo(35, 200);
      ctx.lineTo(55, 250);
      ctx.lineTo(55, 450);
      ctx.lineTo(25, 500);
      ctx.lineTo(25, 750);
      ctx.lineTo(55, 800);
      ctx.lineTo(55, 1050);
      ctx.lineTo(35, 1100);
      ctx.stroke();

      // Circuito lateral direito
      ctx.beginPath();
      ctx.moveTo(w - 35, 200);
      ctx.lineTo(w - 55, 250);
      ctx.lineTo(w - 55, 450);
      ctx.lineTo(w - 25, 500);
      ctx.lineTo(w - 25, 750);
      ctx.lineTo(w - 55, 800);
      ctx.lineTo(w - 55, 1050);
      ctx.lineTo(w - 35, 1100);
      ctx.stroke();

      // Pequenos nós circulares de circuito
      ctx.fillStyle = "#2dd4bf";
      [
        [55, 450], [25, 750], [55, 800],
        [w - 55, 450], [w - 25, 750], [w - 55, 800]
      ].forEach(([nx, ny]) => {
        ctx.beginPath();
        ctx.arc(nx, ny, 5, 0, Math.PI * 2);
        ctx.fill();
      });

      // Anéis concêntricos modernos no centro da base
      ctx.strokeStyle = "rgba(45, 212, 191, 0.12)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(w / 2, h - 20, 180, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, h - 20, 240, Math.PI, 0);
      ctx.stroke();

      ctx.restore();
    }
  }

];

// Funções auxiliares de desenho vetorial no canvas
function drawLeaf(ctx, x, y, len, width, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.35, -width, len * 0.85, -width * 0.5, len, 0);
  ctx.bezierCurveTo(len * 0.85, width * 0.5, len * 0.35, width, 0, 0);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.15)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len * 0.9, 0);
  ctx.stroke();
  ctx.restore();
}

function drawWaterDrop(ctx, x, y, radius, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.arc(x, y + radius * 0.3, radius, 0, Math.PI);
  ctx.quadraticCurveTo(x + radius, y, x, y - radius * 1.5);
  ctx.quadraticCurveTo(x - radius, y, x - radius, y + radius * 0.3);
  ctx.fill();
  ctx.restore();
}

function drawSprout(ctx, x, y, size, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.4;
  drawLeaf(ctx, x, y, size, size * 0.45, -0.6);
  drawLeaf(ctx, x, y, size, size * 0.45, -2.5);
  ctx.restore();
}

function drawEcoCorners(ctx, x, y, w, h, len) {
  ctx.beginPath();
  // Top left
  ctx.moveTo(x, y + len); ctx.lineTo(x, y); ctx.lineTo(x + len, y);
  // Top right
  ctx.moveTo(x + w - len, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + len);
  // Bottom left
  ctx.moveTo(x, y + h - len); ctx.lineTo(x, y + h); ctx.lineTo(x + len, y + h);
  // Bottom right
  ctx.moveTo(x + w - len, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - len);
  ctx.stroke();
}



function drawAuroraSparkle(ctx, x, y, size, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(x, y, size * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - size, y); ctx.lineTo(x + size, y);
  ctx.moveTo(x, y - size); ctx.lineTo(x, y + size);
  ctx.stroke();
  ctx.restore();
}

function drawPawPrint(ctx, x, y, size, color, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, size * 0.2, size * 0.45, size * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
  const toes = [
    { dx: -size * 0.38, dy: -size * 0.28, rx: size * 0.12, ry: size * 0.17, rot: -0.35 },
    { dx: -size * 0.13, dy: -size * 0.42, rx: size * 0.13, ry: size * 0.19, rot: -0.1 },
    { dx:  size * 0.13, dy: -size * 0.42, rx: size * 0.13, ry: size * 0.19, rot:  0.1 },
    { dx:  size * 0.38, dy: -size * 0.28, rx: size * 0.12, ry: size * 0.17, rot:  0.35 }
  ];
  toes.forEach(t => {
    ctx.beginPath();
    ctx.ellipse(t.dx, t.dy, t.rx, t.ry, t.rot, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function drawIceCrystal(ctx, x, y, radius, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + cos * radius, y + sin * radius);
    ctx.stroke();

    const branchDist = radius * 0.6;
    const bx = x + cos * branchDist;
    const by = y + sin * branchDist;
    const bLen = radius * 0.25;

    const bAngle1 = angle + Math.PI / 4;
    const bAngle2 = angle - Math.PI / 4;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(bAngle1) * bLen, by + Math.sin(bAngle1) * bLen);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(bAngle2) * bLen, by + Math.sin(bAngle2) * bLen);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCircularLoop(ctx, x, y, radius, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.shadowColor = color;
  ctx.shadowBlur = 6;
  for (let i = 0; i < 3; i++) {
    const startA = (i * 2 * Math.PI) / 3 + 0.18;
    const endA = ((i + 1) * 2 * Math.PI) / 3 - 0.22;
    ctx.beginPath();
    ctx.arc(x, y, radius, startA, endA);
    ctx.stroke();

    const tipX = x + Math.cos(endA) * radius;
    const tipY = y + Math.sin(endA) * radius;
    const arrowAngle = endA + Math.PI / 2;
    const arrowLen = radius * 0.35;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX + Math.cos(arrowAngle - 0.6) * arrowLen, tipY + Math.sin(arrowAngle - 0.6) * arrowLen);
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX + Math.cos(arrowAngle + 0.6) * arrowLen, tipY + Math.sin(arrowAngle + 0.6) * arrowLen);
    ctx.stroke();
  }
  ctx.restore();
}

function drawAlertTriangle(ctx, cx, cy, size, color, bgColor) {
  ctx.save();
  const h = size * Math.sqrt(3) / 2;
  const topY = cy - h * 0.55;
  const botY = cy + h * 0.45;
  const leftX = cx - size / 2;
  const rightX = cx + size / 2;

  // Sombra com a cor de alerta
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;

  // Fundo do triângulo
  ctx.fillStyle = bgColor || "rgba(0, 0, 0, 0.6)";
  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.lineTo(rightX, botY);
  ctx.lineTo(leftX, botY);
  ctx.closePath();
  ctx.fill();

  // Borda do triângulo
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.stroke();

  // Ponto de exclamação !
  ctx.shadowBlur = 0;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `900 ${Math.round(size * 0.46)}px sans-serif`;
  ctx.fillText("!", cx, cy + size * 0.05);

  ctx.restore();
}

function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
  const words = String(text || "").split(' ');
  let line = '';
  let curY = y;
  let linesCount = 0;
  for (let n = 0; n < words.length; n++) {
    const testLine = line + words[n] + ' ';
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && n > 0) {
      linesCount++;
      if (linesCount >= maxLines) {
        ctx.fillText(line.trim() + '...', x, curY);
        return curY + lineHeight;
      }
      ctx.fillText(line, x, curY);
      line = words[n] + ' ';
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  ctx.fillText(line, x, curY);
  return curY + lineHeight;
}

// Guarda o tema atual selecionado no modal para permitir alternar
let currentReportThemeIndex = 0;
let currentReportPlayerId = null;

function loadPlayerPhoto(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawImageCover(ctx, img, x, y, w, h, radius = 16) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();

  const imgW = img.naturalWidth || img.width;
  const imgH = img.naturalHeight || img.height;
  const targetAspect = w / h;
  const srcAspect = imgW / imgH;

  let sx = 0, sy = 0, sw = imgW, sh = imgH;
  if (srcAspect > targetAspect) {
    sw = imgH * targetAspect;
    sx = (imgW - sw) / 2;
  } else {
    sh = imgW / targetAspect;
    sy = Math.max(0, (imgH - sh) * 0.25);
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}

async function renderPlayerReportCanvas(playerId, themeIndex = null) {
  const player = data.players.find(p => p.id === playerId);
  if (!player) return null;

  if (themeIndex === null) {
    // Escolhe aleatoriamente entre os 5 temas ecológicos
    themeIndex = Math.floor(Math.random() * ECO_THEMES.length);
  }
  currentReportThemeIndex = themeIndex % ECO_THEMES.length;
  currentReportPlayerId = playerId;
  const theme = ECO_THEMES[currentReportThemeIndex];

  const parsed = parsePlayer(player.name);
  const warnings = data.warnings
    .filter(w => w.playerId === playerId)
    .sort((a, b) => new Date(b.postedAt || b.date) - new Date(a.postedAt || a.date));

  // Carrega a foto do atleta caso exista
  const playerImg = player.photo ? await loadPlayerPhoto(player.photo) : null;
  const hasPhoto = Boolean(playerImg);

  // Dimensões do Canvas (calculadas para acomodar com folga a foto, banner de análise/risco e advertências)
  const W = 1080;
  const hasRisk = player.riskStatus && player.riskStatus !== "regular";
  const alertBoxH = hasRisk ? (player.riskReason ? 155 : 120) : 0;
  const warningsCount = Math.min(warnings.length, 3);
  const warningsBoxH = warnings.length === 0 ? 260 : (warningsCount * 200 + 35);
  const cardH = hasPhoto ? 225 : 210;
  const hasRating = player.rating !== null && player.rating !== undefined;
  const hasExitRisk = player.exitRiskScore !== null && player.exitRiskScore !== undefined;
  const hasRatings = hasRating || hasExitRisk;
  const ratingInfo = hasRating ? getRatingInfo(player.rating) : null;
  const ratingsBoxH = hasRatings ? (hasRating && hasExitRisk ? 130 : 120) : 0;
  const neededH = 210 + cardH + (hasRatings ? (ratingsBoxH + 30) : 0) + (hasRisk ? (alertBoxH + 30) : 0) + warningsBoxH + 300;
  const H = Math.max(1400, neededH);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // 1. Fundo com degradê ambiental
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, theme.bg1);
  bgGrad.addColorStop(0.5, theme.bg2);
  bgGrad.addColorStop(1, theme.bg1);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. Elementos decorativos exclusivos do tema
  theme.drawDecorations(ctx, W, H);

  // 3. Moldura Externa com cantos arredondados
  ctx.save();
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 5;
  ctx.strokeRect(30, 30, W - 60, H - 60);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(42, 42, W - 84, H - 84);
  ctx.restore();

  // 4. CABEÇALHO DO CLUBE (LIMPO E DESTACADO)
  ctx.save();
  // Nome do clube
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 56px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("⚽ CIMY FC", W / 2, 115);

  // Linha divisória
  ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(120, 150);
  ctx.lineTo(W - 120, 150);
  ctx.stroke();
  ctx.restore();

  // 5. CARD PRINCIPAL DO ATLETA (ESTILO CURRÍCULO COM FOTO OU NORMAL)
  const cardX = 65;
  const cardY = 185;
  const cardW = W - 130;

  ctx.save();
  ctx.fillStyle = theme.cardBg;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 20);
  ctx.fill();
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 3;
  ctx.stroke();

  const now = new Date();
  const emitDateStr = now.toLocaleDateString("pt-BR");
  const emitTimeStr = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

  if (hasPhoto) {
    // --- LAYOUT COM FOTO (ESTILO CURRÍCULO / PASSAPORTE ESPORTIVO) ---
    const photoX = cardX + 25;
    const photoY = cardY + 20;
    const photoW = 145;
    const photoH = 185;

    // Fundo escuro para a foto
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.beginPath();
    ctx.roundRect(photoX, photoY, photoW, photoH, 14);
    ctx.fill();

    // Desenha a foto com corte inteligente
    drawImageCover(ctx, playerImg, photoX, photoY, photoW, photoH, 14);

    // Borda nobre com a cor de destaque do tema
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(photoX, photoY, photoW, photoH, 14);
    ctx.stroke();

    // Selo "FOTO OFICIAL" na base da foto
    ctx.fillStyle = "rgba(10, 15, 25, 0.85)";
    ctx.beginPath();
    ctx.roundRect(photoX + 10, photoY + photoH - 24, photoW - 20, 18, 5);
    ctx.fill();
    ctx.fillStyle = theme.accentLight;
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("FOTO OFICIAL", photoX + photoW / 2, photoY + photoH - 11);

    // Textos do Atleta ao lado da foto
    const textX = photoX + photoW + 25;
    ctx.textAlign = "left";

    // Tag superior
    ctx.fillStyle = theme.accent;
    ctx.font = "bold 15px sans-serif";
    ctx.fillText("FICHA OFICIAL DO ATLETA", textX, cardY + 45);

    // Nome do jogador (com auto-ajuste de tamanho caso seja longo)
    let nameFontSize = 38;
    ctx.font = `900 ${nameFontSize}px sans-serif`;
    const maxNameW = cardW - (textX - cardX) - 270;
    while (ctx.measureText(parsed.cleanName.toUpperCase()).width > maxNameW && nameFontSize > 22) {
      nameFontSize -= 2;
      ctx.font = `900 ${nameFontSize}px sans-serif`;
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillText(parsed.cleanName.toUpperCase(), textX, cardY + 90);

    // Número da camisa
    if (parsed.number) {
      const numText = `CAMISA #${parsed.number}`;
      ctx.font = "bold 20px sans-serif";
      const numWidth = ctx.measureText(numText).width;
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.roundRect(textX, cardY + 110, numWidth + 20, 32, 8);
      ctx.fill();
      ctx.fillStyle = "#000000";
      ctx.fillText(numText, textX + 10, cardY + 133);
    } else {
      ctx.fillStyle = theme.textMuted;
      ctx.font = "italic 19px sans-serif";
      ctx.fillText("Atleta Oficial do Elenco", textX, cardY + 130);
    }

    // Data e hora de emissão
    ctx.fillStyle = theme.textMuted;
    ctx.font = "17px sans-serif";
    ctx.fillText(`📅 Emitido em: ${emitDateStr} às ${emitTimeStr}`, textX, cardY + 185);

  } else {
    // --- LAYOUT NORMAL (SEM FOTO) ---
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 48px sans-serif";
    ctx.fillText(parsed.cleanName.toUpperCase(), cardX + 35, cardY + 70);

    // Número da camisa
    if (parsed.number) {
      const numText = `CAMISA #${parsed.number}`;
      ctx.font = "bold 24px sans-serif";
      const numWidth = ctx.measureText(numText).width;
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.roundRect(cardX + 35, cardY + 95, numWidth + 24, 38, 10);
      ctx.fill();
      ctx.fillStyle = "#000000";
      ctx.fillText(numText, cardX + 47, cardY + 122);
    } else {
      ctx.fillStyle = theme.textMuted;
      ctx.font = "italic 22px sans-serif";
      ctx.fillText("Atleta Oficial do Elenco", cardX + 35, cardY + 120);
    }

    // Data e hora de emissão do relatório
    ctx.fillStyle = theme.textMuted;
    ctx.font = "20px sans-serif";
    ctx.fillText(`📅 Relatório emitido em: ${emitDateStr} às ${emitTimeStr}`, cardX + 35, cardY + 175);
  }

  // Selo de status disciplinar (à direita no card)
  const isClean = warnings.length === 0;
  const statusColor = isClean ? "#4ade80" : "#f87171";
  const statusBg = isClean ? "rgba(34, 197, 94, 0.2)" : "rgba(239, 68, 68, 0.2)";
  const statusText = isClean ? "0 ADVERTÊNCIAS" : `${warnings.length} ADVERTÊNCIA(S)`;

  ctx.textAlign = "right";
  ctx.fillStyle = statusBg;
  ctx.beginPath();
  ctx.roundRect(cardX + cardW - 270, cardY + 45, 235, 75, 14);
  ctx.fill();
  ctx.strokeStyle = statusColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = statusColor;
  ctx.font = "bold 22px sans-serif";
  ctx.fillText(statusText, cardX + cardW - 55, cardY + 80);
  ctx.font = "16px sans-serif";
  ctx.fillText(isClean ? "Situação 100% Regular" : "Histórico Disciplinar", cardX + cardW - 55, cardY + 105);
  ctx.restore();

  // 5.0 PAINEL DE NOTAS E AVALIAÇÃO DO JOGADOR (SE PREENCHIDO - TOTALMENTE SEPARADO)
  let curY = cardY + cardH + 25;
  if (hasRatings) {
    ctx.save();
    ctx.fillStyle = "rgba(10, 20, 30, 0.85)";
    ctx.beginPath();
    ctx.roundRect(cardX, curY, cardW, ratingsBoxH, 16);
    ctx.fill();

    // Borda destacada com a cor da nota quando for avaliação mensal única
    if (hasRating && !hasExitRisk && ratingInfo) {
      ctx.strokeStyle = ratingInfo.color;
      ctx.lineWidth = 2.5;
    } else {
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 2.5;
    }
    ctx.stroke();

    if (hasRating && hasExitRisk && ratingInfo) {
      // Duas colunas lado a lado com divisória
      const colW = (cardW - 40) / 2;
      
      // Coluna 1: Nota Mensal do Atleta (com cor dinâmica: vermelha, amarela ou verde)
      const col1X = cardX + 20;
      ctx.textAlign = "left";
      ctx.fillStyle = ratingInfo.color;
      ctx.font = "bold 17px sans-serif";
      ctx.fillText("⭐ NOTA MENSAL DO ATLETA", col1X, curY + 28);

      ctx.fillStyle = ratingInfo.color;
      ctx.font = "900 36px sans-serif";
      ctx.fillText(`${ratingInfo.formatted}`, col1X, curY + 68);

      ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
      ctx.font = "bold 20px sans-serif";
      const valW = ctx.measureText(ratingInfo.formatted + " ").width;
      ctx.fillText("/ 10", col1X + valW, curY + 68);

      // Selo de status da nota (Baixa, Regular ou Alta)
      const badgeText = ratingInfo.label.toUpperCase();
      ctx.font = "bold 13px sans-serif";
      const badgeW = ctx.measureText(badgeText).width + 16;
      const badgeX = col1X + valW + 50;
      const badgeY = curY + 48;
      ctx.fillStyle = ratingInfo.bgTag;
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, 24, 6);
      ctx.fill();
      ctx.strokeStyle = ratingInfo.borderTag;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = ratingInfo.textTag;
      ctx.fillText(badgeText, badgeX + 8, badgeY + 17);

      // Barra de progresso da nota mensal
      const barX = col1X;
      const barY = curY + 82;
      const barW = colW - 20;
      ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, 9, 4);
      ctx.fill();
      const fillW = Math.max(8, (ratingInfo.num / 10) * barW);
      ctx.fillStyle = ratingInfo.color;
      ctx.beginPath();
      ctx.roundRect(barX, barY, fillW, 9, 4);
      ctx.fill();

      // Legenda explicativa
      ctx.fillStyle = ratingInfo.accent;
      ctx.font = "italic 13px sans-serif";
      ctx.fillText(ratingInfo.desc, col1X, curY + 110);

      // Divisória vertical
      ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cardX + cardW / 2, curY + 12);
      ctx.lineTo(cardX + cardW / 2, curY + ratingsBoxH - 12);
      ctx.stroke();

      // Coluna 2: Risco de Saída
      const col2X = cardX + cardW / 2 + 20;
      const riskVal = Number(player.exitRiskScore);
      const riskValStr = riskVal.toFixed(1).replace('.', ',');
      const isHighRisk = riskVal >= 7.0;
      const isMedRisk = riskVal >= 4.0;
      const riskColor = isHighRisk ? "#ef4444" : (isMedRisk ? "#facc15" : "#4ade80");

      ctx.textAlign = "left";
      ctx.fillStyle = riskColor;
      ctx.font = "bold 17px sans-serif";
      ctx.fillText("📉 RISCO DE SAÍDA DO TIME", col2X, curY + 28);

      ctx.fillStyle = riskColor;
      ctx.font = "900 36px sans-serif";
      ctx.fillText(`${riskValStr}`, col2X, curY + 68);

      ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
      ctx.font = "bold 20px sans-serif";
      const riskValW = ctx.measureText(riskValStr + " ").width;
      ctx.fillText("/ 10", col2X + riskValW, curY + 68);

      // Barra de risco
      const bar2X = col2X;
      const bar2Y = curY + 82;
      const bar2W = colW - 20;
      ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
      ctx.beginPath();
      ctx.roundRect(bar2X, bar2Y, bar2W, 9, 4);
      ctx.fill();
      const fill2W = Math.max(8, (riskVal / 10) * bar2W);
      ctx.fillStyle = riskColor;
      ctx.beginPath();
      ctx.roundRect(bar2X, bar2Y, fill2W, 9, 4);
      ctx.fill();

      // Legenda explicativa risco
      ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
      ctx.font = "italic 13px sans-serif";
      ctx.fillText("Probabilidade avaliada pela comissão técnica", col2X, curY + 110);

    } else if (hasRating && ratingInfo) {
      // Somente Nota Mensal (ocupa todo o espaço com destaque e clareza)
      ctx.textAlign = "left";
      ctx.fillStyle = ratingInfo.color;
      ctx.font = "bold 19px sans-serif";
      ctx.fillText("⭐ NOTA MENSAL DO ATLETA (AVALIAÇÃO DO MÊS)", cardX + 25, curY + 32);

      // Valor da nota em destaque na cor da nota
      ctx.fillStyle = ratingInfo.color;
      ctx.font = "900 40px sans-serif";
      ctx.fillText(`${ratingInfo.formatted}`, cardX + 25, curY + 74);

      ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
      ctx.font = "bold 22px sans-serif";
      const valW = ctx.measureText(ratingInfo.formatted + " ").width;
      ctx.fillText("/ 10", cardX + 25 + valW, curY + 74);

      // Selo de Classificação em destaque (vermelho: baixa, amarelo: regular, verde: alta)
      const badgeText = `${ratingInfo.fullLabel.toUpperCase()}`;
      ctx.font = "bold 15px sans-serif";
      const badgeW = ctx.measureText(badgeText).width + 22;
      const badgeX = cardX + 25 + valW + 60;
      const badgeY = curY + 48;
      ctx.fillStyle = ratingInfo.bgTag;
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, 30, 8);
      ctx.fill();
      ctx.strokeStyle = ratingInfo.borderTag;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = ratingInfo.textTag;
      ctx.fillText(badgeText, badgeX + 11, badgeY + 21);

      // Barra de progresso da nota mensal
      const barX = cardX + 25;
      const barY = curY + 86;
      const barW = cardW - 50;
      ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, 9, 4);
      ctx.fill();
      const fillW = Math.max(8, (ratingInfo.num / 10) * barW);
      ctx.fillStyle = ratingInfo.color;
      ctx.beginPath();
      ctx.roundRect(barX, barY, fillW, 9, 4);
      ctx.fill();

      // Legenda de conduta
      ctx.fillStyle = ratingInfo.accent;
      ctx.font = "italic 14px sans-serif";
      ctx.fillText(`• ${ratingInfo.desc}`, cardX + 25, curY + 112);

    } else {
      // Somente Risco de Saída
      const riskVal = Number(player.exitRiskScore);
      const riskValStr = riskVal.toFixed(1).replace('.', ',');
      const isHighRisk = riskVal >= 7.0;
      const isMedRisk = riskVal >= 4.0;
      const riskColor = isHighRisk ? "#ef4444" : (isMedRisk ? "#facc15" : "#4ade80");

      ctx.textAlign = "left";
      ctx.fillStyle = riskColor;
      ctx.font = "bold 19px sans-serif";
      ctx.fillText("📉 ÍNDICE DE CHANCE / RISCO DE SAÍDA DO ELENCO", cardX + 25, curY + 32);

      ctx.fillStyle = riskColor;
      ctx.font = "900 40px sans-serif";
      ctx.fillText(`${riskValStr}`, cardX + 25, curY + 74);

      ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
      ctx.font = "bold 22px sans-serif";
      const riskValW = ctx.measureText(riskValStr + " ").width;
      ctx.fillText("/ 10", cardX + 25 + riskValW, curY + 74);

      const barX = cardX + 25;
      const barY = curY + 86;
      const barW = cardW - 50;
      ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, 9, 4);
      ctx.fill();
      const fillW = Math.max(8, (riskVal / 10) * barW);
      ctx.fillStyle = riskColor;
      ctx.beginPath();
      ctx.roundRect(barX, barY, fillW, 9, 4);
      ctx.fill();

      ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
      ctx.font = "italic 14px sans-serif";
      ctx.fillText("• Probabilidade avaliada pela administração e comissão técnica", cardX + 25, curY + 112);
    }
    ctx.restore();
    curY += ratingsBoxH + 26;
  }

  // 5.1 BANNER DE RISCO / EM ANÁLISE (AVALIAÇÃO DA COMISSÃO TÉCNICA)
  if (hasRisk) {
    const isDanger = player.riskStatus === "risco" || player.riskLevel === "vermelho";
    const alertColor = isDanger ? "#ef4444" : "#facc15";
    const alertBg = isDanger ? "rgba(239, 68, 68, 0.22)" : "rgba(234, 179, 8, 0.20)";
    const alertBorder = isDanger ? "#f87171" : "#eab308";
    const alertTitle = isDanger ? "🚨 CORRE RISCO DE SAIR DO TIME" : "⚠️ ATLETA EM ANÁLISE DISCIPLINAR";
    const alertSubtitle = isDanger
      ? "Parecer da Comissão: Atleta sob risco crítico de desligamento do elenco"
      : "Parecer da Comissão: Atleta sob monitoramento de conduta e rendimento";

    const alertH = player.riskReason ? 155 : 120;

    ctx.save();
    // Fundo do card de alerta com borda arredondada
    ctx.fillStyle = alertBg;
    ctx.beginPath();
    ctx.roundRect(cardX, curY, cardW, alertH, 18);
    ctx.fill();

    // Borda destacada com a cor amarela ou vermelha
    ctx.strokeStyle = alertBorder;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Triângulo de atenção decorativo vetorizado
    const triCenterX = cardX + 65;
    const triCenterY = curY + alertH / 2;
    drawAlertTriangle(ctx, triCenterX, triCenterY, 68, alertColor, "rgba(10, 15, 25, 0.75)");

    // Textos do Alerta
    const textX = cardX + 125;
    ctx.textAlign = "left";

    // Título em destaque com a cor do nível
    ctx.fillStyle = alertColor;
    ctx.font = "900 28px sans-serif";
    ctx.fillText(alertTitle, textX, curY + 42);

    // Subtítulo explicativo
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText(alertSubtitle, textX, curY + 72);

    let subY = curY + 72;
    if (player.riskReason) {
      subY += 32;
      ctx.fillStyle = isDanger ? "#fca5a5" : "#fef08a";
      ctx.font = "italic 19px sans-serif";
      wrapCanvasText(ctx, `Motivo: "${player.riskReason}"`, textX, subY, cardW - 145, 24, 2);
    }

    // Data e hora de atualização do status
    const updateStr = player.riskUpdatedAt
      ? new Date(player.riskUpdatedAt).toLocaleString("pt-BR")
      : new Date().toLocaleString("pt-BR");
    ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
    ctx.font = "15px sans-serif";
    ctx.fillText(`Registrado pela Administração • ${updateStr}`, textX, curY + alertH - 14);

    ctx.restore();

    curY += alertH + 26;
  }

  // 6. SEÇÃO DE ADVERTÊNCIAS DETALHADAS (ESPAÇO LIMPO E SEM SOBREPOSIÇÃO)
  const secY = curY + 12;
  ctx.save();
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 28px sans-serif";
  ctx.fillText("📋 HISTÓRICO DISCIPLINAR DO ATLETA", cardX + 5, secY);

  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cardX + 5, secY + 10);
  ctx.lineTo(cardX + 220, secY + 10);
  ctx.stroke();

  curY = secY + 45;

  if (warnings.length === 0) {
    // Card atleta exemplar
    ctx.fillStyle = "rgba(16, 185, 129, 0.15)";
    ctx.beginPath();
    ctx.roundRect(cardX, curY, cardW, 260, 16);
    ctx.fill();
    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.font = "64px sans-serif";
    ctx.fillText("🌟", W / 2, curY + 95);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 32px sans-serif";
    ctx.fillText("ATLETA 100% REGULAR", W / 2, curY + 155);
    ctx.fillStyle = "#86efac";
    ctx.font = "24px sans-serif";
    ctx.fillText("Nenhuma advertência ou ocorrência registrada para este atleta.", W / 2, curY + 195);
    ctx.fillStyle = theme.textMuted;
    ctx.font = "italic 20px sans-serif";
    ctx.fillText("Excelente disciplina, respeito aos colegas e foco no meio ambiente!", W / 2, curY + 230);
  } else {
    // Exibe até 3 advertências com todos os detalhes (data, hora, motivo, descrição)
    const displayWarnings = warnings.slice(0, 3);
    const itemH = 180;

    displayWarnings.forEach((w, idx) => {
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
      ctx.beginPath();
      ctx.roundRect(cardX, curY, cardW, itemH, 14);
      ctx.fill();
      ctx.strokeStyle = idx === 0 ? "#f87171" : "rgba(248, 113, 113, 0.45)";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Indicador vermelho
      ctx.fillStyle = "#ef4444";
      ctx.beginPath();
      ctx.roundRect(cardX + 20, curY + 22, 10, itemH - 44, 4);
      ctx.fill();

      // Motivo em destaque
      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 26px sans-serif";
      ctx.fillText(`${idx + 1}. Motivo: ${w.reason || "Advertência"}`, cardX + 45, curY + 45);

      // Data e Hora postada
      const postDate = w.postedAt ? new Date(w.postedAt) : (w.date ? new Date(w.date + "T12:00:00") : null);
      const postStr = postDate && !isNaN(postDate.getTime())
        ? `${postDate.toLocaleDateString("pt-BR")} às ${postDate.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
        : fmtDate(w.date);

      ctx.fillStyle = theme.accent;
      ctx.font = "bold 20px sans-serif";
      ctx.fillText(`🕒 Registrado em: ${postStr}`, cardX + 45, curY + 80);

      if (w.date && w.date !== postStr.slice(0, 10)) {
        ctx.fillStyle = theme.textMuted;
        ctx.font = "18px sans-serif";
        ctx.fillText(`(Data do evento: ${fmtDate(w.date)})`, cardX + 420, curY + 80);
      }

      // Descrição / Observações
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "20px sans-serif";
      const descText = w.desc ? `Observações: ${w.desc}` : "Sem observações adicionais.";
      wrapCanvasText(ctx, descText, cardX + 45, curY + 118, cardW - 75, 26, 2);

      curY += itemH + 20;
      ctx.restore();
    });

    if (warnings.length > 3) {
      ctx.fillStyle = theme.textMuted;
      ctx.font = "italic 20px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`+ ${warnings.length - 3} advertência(s) anterior(es) arquivada(s) no sistema`, W / 2, curY + 15);
      curY += 35;
    }
  }
  ctx.restore();

  // 7. COMPROMISSO COM O MEIO AMBIENTE DO CLUBE (ÁREA INFERIOR)
  const envCardY = Math.max(curY + 30, H - 290);
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.roundRect(cardX, envCardY, cardW, 130, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(74, 222, 128, 0.3)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = theme.accentLight;
  ctx.font = "bold 22px sans-serif";
  ctx.fillText("🌱 COMPROMISSO CIMY FC COM A NATUREZA", W / 2, envCardY + 40);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "18px sans-serif";
  ctx.fillText("Jogamos limpo dentro de campo e cuidamos do meio ambiente fora dele.", W / 2, envCardY + 72);
  ctx.fillStyle = theme.textMuted;
  ctx.font = "italic 16px sans-serif";
  ctx.fillText("Preservação da água • Descarte consciente de resíduos • Respeito à vida", W / 2, envCardY + 100);
  ctx.restore();

  // 8. RODAPÉ DE VALIDAÇÃO OFICIAL
  ctx.save();
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
  ctx.font = "15px sans-serif";
  ctx.fillText("Documento Oficial de Uso do Clube • Cimy FC — Gestão Esportiva & Ambiental", W / 2, H - 75);
  ctx.fillText("Sistema Cimy FC • Dados restritos aos atletas e à comissão técnica", W / 2, H - 52);
  ctx.restore();

  return {
    canvas,
    playerName: parsed.cleanName,
    themeName: theme.name,
    themeIndex
  };
}

/* --- Modal e Ações de Compartilhar / Salvar Foto --- */

async function openPlayerReportModal(playerId) {
  // Escolhe aleatoriamente um dos temas ambientais disponíveis
  const randomThemeIdx = Math.floor(Math.random() * ECO_THEMES.length);
  const result = await renderPlayerReportCanvas(playerId, randomThemeIdx);
  if (!result) return alert("Jogador não encontrado.");

  const dataUrl = result.canvas.toDataURL("image/png");

  modal("Relatório do Jogador — Foto Decorada", `
    <div style="text-align:center;margin-bottom:12px;">
      <div style="max-height:480px;overflow-y:auto;border-radius:12px;border:2px solid #2e8b57;display:inline-block;box-shadow:0 8px 30px rgba(0,0,0,0.5);">
        <img id="reportPreviewImg" src="${dataUrl}" alt="Relatório ${esc(result.playerName)}" style="width:100%;max-width:380px;height:auto;display:block;">
      </div>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:14px;">
      <button class="secondary" style="background:#1e3a1e;color:#86efac;border-color:#2e8b57;" onclick="cycleReportTheme('${playerId}')">
        🎲 Mudar Decoração
      </button>
      <button class="primary" style="background:#2e8b57;" onclick="sharePlayerReportImage('${playerId}')">
        📲 Compartilhar Foto
      </button>
      <button class="secondary" onclick="downloadPlayerReportImage('${playerId}')">
        💾 Salvar / Baixar Imagem
      </button>
      <button class="secondary" onclick="copyPlayerReportText('${playerId}')">
        📋 Copiar Texto
      </button>
      <button class="secondary" onclick="closeModal()">
        Fechar
      </button>
    </div>
  `);
}

async function cycleReportTheme(playerId) {
  // Alterna para o próximo tema ecológico de forma cíclica
  const nextThemeIdx = (currentReportThemeIndex + 1) % ECO_THEMES.length;
  const result = await renderPlayerReportCanvas(playerId, nextThemeIdx);
  if (!result) return;
  const img = document.getElementById("reportPreviewImg");
  if (img) {
    img.src = result.canvas.toDataURL("image/png");
  }
  const btnChange = document.querySelector('button[onclick*="cycleReportTheme"]');
  if (btnChange) {
    btnChange.textContent = "🎲 Mudar Decoração";
  }
}

async function sharePlayerReportImage(playerId) {
  const result = await renderPlayerReportCanvas(playerId, currentReportThemeIndex);
  if (!result) return alert("Erro ao gerar foto do relatório.");

  const cleanNameSlug = result.playerName.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const fileName = `cimyfc-relatorio-${cleanNameSlug || "atleta"}.png`;

  result.canvas.toBlob(async (blob) => {
    if (!blob) return alert("Erro ao processar imagem.");
    const file = new File([blob], fileName, { type: "image/png" });

    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: `Relatório do Atleta — ${result.playerName}`,
          text: `⚽ Relatório Oficial Cimy FC — ${result.playerName} (Meio Ambiente & Disciplina)`,
          files: [file]
        });
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
        console.warn("Erro ao compartilhar arquivo:", err);
      }
    }

    // Se o compartilhamento nativo de arquivo não estiver disponível, faz o download da imagem direto
    downloadPlayerReportImage(playerId);
  }, "image/png");
}

async function downloadPlayerReportImage(playerId) {
  const result = await renderPlayerReportCanvas(playerId, currentReportThemeIndex);
  if (!result) return alert("Erro ao gerar foto.");

  const cleanNameSlug = result.playerName.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const fileName = `cimyfc-relatorio-${cleanNameSlug || "atleta"}.png`;

  const link = document.createElement("a");
  link.download = fileName;
  link.href = result.canvas.toDataURL("image/png");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function copyPlayerReportText(playerId) {
  const player = data.players.find(p => p.id === playerId);
  if (!player) return alert("Jogador não encontrado.");
  const parsed = parsePlayer(player.name);
  const warnings = data.warnings
    .filter(w => w.playerId === playerId)
    .sort((a, b) => new Date(b.postedAt || b.date) - new Date(a.postedAt || a.date));

  const textLines = [
    `⚽ CIMY FC — RELATÓRIO DO ATLETA`, 
    `Jogador: ${parsed.cleanName}${parsed.number ? ` (#${parsed.number})` : ""}`,
    `Data/Hora de Emissão: ${new Date().toLocaleString("pt-BR")}`,
    `--------------------------------------`,
    `SITUAÇÃO DISCIPLINAR: ${warnings.length === 0 ? "100% REGULAR (Sem advertências)" : `${warnings.length} ADVERTÊNCIA(S)`}`,
    ...(player.rating !== null && player.rating !== undefined ? [
      `⭐ Nota Mensal do Jogador: ${Number(player.rating).toFixed(1).replace('.', ',')} / 10 (${getRatingInfo(player.rating)?.label || 'Avaliação Mensal'})`
    ] : []),
    ...(player.exitRiskScore !== null && player.exitRiskScore !== undefined ? [
      `📉 Chance / Risco de Saída do Time: ${Number(player.exitRiskScore).toFixed(1).replace('.', ',')} / 10`
    ] : []),
    ...(player.riskStatus && player.riskStatus !== "regular" ? [
      (player.riskStatus === "risco" || player.riskLevel === "vermelho") ? "🚨 CORRE RISCO DE SAIR DO TIME" : "⚠️ ATLETA EM ANÁLISE",
      ...(player.riskReason ? [`Motivo: "${player.riskReason}"`] : []),
      `Definido em: ${player.riskUpdatedAt ? new Date(player.riskUpdatedAt).toLocaleString('pt-BR') : 'Recentemente'}`
    ] : []),
    ``,
    ...(warnings.length ? warnings.flatMap((w, idx) => [
      `[${idx + 1}] Motivo: ${w.reason || "Advertência"}`,
      `    Registrada em: ${w.postedAt ? new Date(w.postedAt).toLocaleString("pt-BR") : fmtDate(w.date)}`,
      ...(w.desc ? [`    Observações: ${w.desc}`] : []),
      ``
    ]) : ["Atleta exemplar, sem advertências registradas."]),
    `--------------------------------------`,
    `🌱 Cimy FC: Futebol e Preservação da Natureza!`
  ];

  navigator.clipboard.writeText(textLines.join("\n")).then(() => {
    alert("Texto do relatório copiado para a área de transferência!");
  }).catch(() => {
    alert("Não foi possível copiar automaticamente.");
  });
}


/* --- Diário & Ocorrências do Time --- */

function openTeamDiaryModal(id = null){
  const item = id ? (data.teamDiary || []).find(x => x.id === id) : null;
  const today = new Date().toISOString().slice(0, 10);
  modal(id ? "Editar Registro do Time" : "Novo Registro do Time", `
    <label>Título do acontecimento ou necessidade</label>
    <input id="tdTitle" value="${esc(item ? item.title : "")}" placeholder="Ex.: Comprar novos meiões, Reunião de diretoria...">
    
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
      <div>
        <label>Categoria</label>
        <select id="tdCategory">
          <option value="Necessidade" ${item && item.category === "Necessidade" ? "selected" : ""}>🛒 Necessidade / Compras</option>
          <option value="Ocorrência" ${item && item.category === "Ocorrência" ? "selected" : ""}>📢 Ocorrência / Acontecimento</option>
          <option value="Decisão" ${item && item.category === "Decisão" ? "selected" : ""}>🎯 Decisão da Diretoria</option>
          <option value="Ideia" ${item && item.category === "Ideia" ? "selected" : ""}>💡 Ideia & Melhoria</option>
          <option value="Geral" ${item && item.category === "Geral" ? "selected" : ""}>📋 Comunicado Geral</option>
        </select>
      </div>
      <div>
        <label>Prioridade</label>
        <select id="tdPriority">
          <option value="Urgente" ${item && item.priority === "Urgente" ? "selected" : ""}>🔴 Urgente</option>
          <option value="Importante" ${item && item.priority === "Importante" ? "selected" : ""}>🟡 Importante</option>
          <option value="Normal" ${!item || item.priority === "Normal" ? "selected" : ""}>🟢 Normal</option>
          <option value="Informativo" ${item && item.priority === "Informativo" ? "selected" : ""}>🔵 Informativo</option>
        </select>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
      <div>
        <label>Status</label>
        <select id="tdStatus">
          <option value="Pendente" ${!item || item.status === "Pendente" ? "selected" : ""}>⏳ Pendente / A Fazer</option>
          <option value="Em Andamento" ${item && item.status === "Em Andamento" ? "selected" : ""}>🔄 Em Andamento</option>
          <option value="Concluído" ${item && item.status === "Concluído" ? "selected" : ""}>✅ Concluído / Resolvido</option>
        </select>
      </div>
      <div>
        <label>Data</label>
        <input id="tdDate" type="date" value="${item ? item.date : today}">
      </div>
    </div>

    <label>Responsável / Quem está cuidando (opcional)</label>
    <input id="tdAuthor" value="${esc(item ? (item.author || "") : "")}" placeholder="Ex.: Diretoria, Treinador, Presidente...">

    <label>Descrição detalhada / O que precisa ser feito</label>
    <textarea id="tdDesc" placeholder="Descreva os detalhes, valores se houver, prazos e o que é necessário...">${esc(item ? item.desc : "")}</textarea>

    <div class="form-actions">
      <button class="secondary" onclick="closeModal()">Cancelar</button>
      <button class="primary" onclick="saveTeamDiary('${id || ""}')">Salvar</button>
    </div>
  `);
}

async function saveTeamDiary(id = ""){
  const title = document.getElementById("tdTitle").value.trim();
  const category = document.getElementById("tdCategory").value;
  const priority = document.getElementById("tdPriority").value;
  const status = document.getElementById("tdStatus").value;
  const date = document.getElementById("tdDate").value;
  const author = document.getElementById("tdAuthor").value.trim();
  const desc = document.getElementById("tdDesc").value.trim();

  if(!title) return alert("Digite o título do registro.");
  if(!date) return alert("Selecione a data.");

  if(!Array.isArray(data.teamDiary)) data.teamDiary = [];

  if(id){
    const item = data.teamDiary.find(x => x.id === id);
    if(item){
      item.title = title;
      item.category = category;
      item.priority = priority;
      item.status = status;
      item.date = date;
      item.author = author;
      item.desc = desc;
      item.updatedAt = new Date().toISOString();
    }
  } else {
    data.teamDiary.unshift({
      id: crypto.randomUUID(),
      title,
      category,
      priority,
      status,
      date,
      author,
      desc,
      createdAt: new Date().toISOString()
    });
  }

  persistData();
  closeModal();
}

async function deleteTeamDiary(id){
  if(confirm("Excluir este registro do time?")){
    data.teamDiary = (data.teamDiary || []).filter(x => x.id !== id);
    persistData();
  }
}

function toggleTeamDiaryStatus(id){
  const item = (data.teamDiary || []).find(x => x.id === id);
  if(!item) return;
  item.status = item.status === "Concluído" ? "Pendente" : "Concluído";
  persistData();
}

function setTeamDiaryFilter(filter, btn){
  currentTeamDiaryFilter = filter;
  document.querySelectorAll("#teamDiary .filter-tab").forEach(b => b.classList.remove("active"));
  if(btn) btn.classList.add("active");
  renderTeamDiary();
}

function renderTeamDiary(){
  const listEl = document.getElementById("teamDiaryList");
  if(!listEl) return;

  const items = data.teamDiary || [];
  const filtered = items.filter(it => {
    if(currentTeamDiaryFilter === "all") return true;
    if(currentTeamDiaryFilter === "Pendente") return it.status === "Pendente" || it.status === "Em Andamento";
    if(currentTeamDiaryFilter === "Concluído") return it.status === "Concluído";
    return it.category === currentTeamDiaryFilter;
  });

  const catIcons = {
    "Necessidade": "🛒",
    "Ocorrência": "📢",
    "Decisão": "🎯",
    "Ideia": "💡",
    "Geral": "📋"
  };

  const priorityStyles = {
    "Urgente": "background:#7f1d1d;color:#fca5a5;border:1px solid #ef4444;",
    "Importante": "background:#78350f;color:#fef08a;border:1px solid #f59e0b;",
    "Normal": "background:#14532d;color:#86efac;border:1px solid #22c55e;",
    "Informativo": "background:#1e3a5f;color:#93c5fd;border:1px solid #3b82f6;"
  };

  const statusStyles = {
    "Pendente": "background:#334155;color:#e2e8f0;border:1px solid #64748b;",
    "Em Andamento": "background:#1e3a5f;color:#93c5fd;border:1px solid #3b82f6;",
    "Concluído": "background:#14532d;color:#86efac;border:1px solid #22c55e;"
  };

  listEl.innerHTML = filtered.length ? filtered.map(it => {
    const isDone = it.status === "Concluído";
    const pStyle = priorityStyles[it.priority] || priorityStyles["Normal"];
    const sStyle = statusStyles[it.status] || statusStyles["Pendente"];
    const icon = catIcons[it.category] || "📋";

    return `
      <div class="item" style="${isDone ? 'opacity:0.75;border-left:5px solid #22c55e;' : (it.priority === 'Urgente' ? 'border-left:5px solid #ef4444;background:rgba(239,68,68,0.05);' : 'border-left:5px solid #3b82f6;')}">
        <div style="flex:1;min-width:0;">
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px;">
            <span class="tag" style="background:#1e293b;color:#4ade80;font-weight:bold;">${icon} ${esc(it.category || "Registro")}</span>
            <span class="tag" style="${pStyle}font-weight:bold;">${esc(it.priority || "Normal")}</span>
            <span class="tag" style="${sStyle}font-weight:bold;">${esc(it.status || "Pendente")}</span>
            <small class="muted" style="margin-left:4px;">📅 ${fmtDate(it.date)}</small>
            ${it.author ? `<small class="muted">• 👤 ${esc(it.author)}</small>` : ""}
          </div>
          <h3 style="font-size:18px;margin-bottom:6px;color:#fff;${isDone ? 'text-decoration:line-through;color:#94a3b8;' : ''}">${esc(it.title)}</h3>
          ${it.desc ? `<p style="white-space:pre-wrap;margin-bottom:8px;color:#cbd5df;font-size:14px;line-height:1.5;">${esc(it.desc)}</p>` : ""}
        </div>
        <div class="actions" style="display:flex;flex-wrap:wrap;gap:6px;">
          <button style="${isDone ? 'background:#334155;color:#e2e8f0;' : 'background:#1b4d2e;color:#86efac;border-color:#2e8b57;font-weight:bold;'}" onclick="toggleTeamDiaryStatus('${it.id}')">
            ${isDone ? '↩️ Reabrir' : '✅ Concluir'}
          </button>
          <button onclick="openTeamDiaryModal('${it.id}')">Editar</button>
          <button class="danger" onclick="deleteTeamDiary('${it.id}')">Excluir</button>
        </div>
      </div>
    `;
  }).join("") : `<div class="empty">Nenhum registro do time encontrado nesta categoria.</div>`;
}

/* --- Histórico & Resumo Mensal Automático --- */

function formatMonthLabel(ym){
  if(!ym) return "";
  const parts = ym.split("-");
  const y = parts[0];
  const m = parts[1];
  const names = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
  const idx = parseInt(m, 10) - 1;
  return `${names[idx] || m} de ${y}`;
}

function getAvailableMonths(){
  const set = new Set();
  const currentYM = new Date().toISOString().slice(0, 7);
  set.add(currentYM);

  // Inclui últimos 3 meses do calendário para navegação rápida
  const now = new Date();
  for(let i = 1; i <= 3; i++){
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    set.add(d.toISOString().slice(0, 7));
  }

  // Coleta meses reais existentes em todos os dados
  (data.videos || []).forEach(v => { if(v.date) set.add(v.date.slice(0, 7)); });
  (data.warnings || []).forEach(w => {
    const d = w.date || (w.postedAt ? w.postedAt.slice(0, 10) : "");
    if(d) set.add(d.slice(0, 7));
  });
  (data.records || []).forEach(r => { if(r.date) set.add(r.date.slice(0, 7)); });
  (data.teamDiary || []).forEach(d => {
    const dt = d.date || (d.createdAt ? d.createdAt.slice(0, 10) : "");
    if(dt) set.add(dt.slice(0, 7));
  });

  return Array.from(set).sort().reverse();
}

function selectMonthlyMonth(ym){
  selectedMonthlyMonth = ym;
  renderMonthly();
}

function setMonthlyViewFilter(filter, btn){
  currentMonthlyFilter = filter;
  document.querySelectorAll("#monthly .filter-tab").forEach(b => b.classList.remove("active"));
  if(btn) btn.classList.add("active");
  renderMonthly();
}

function renderMonthly(){
  const months = getAvailableMonths();
  if(!selectedMonthlyMonth || !months.includes(selectedMonthlyMonth)){
    selectedMonthlyMonth = months[0] || new Date().toISOString().slice(0, 7);
  }

  // 1. Barra de seleção de mês dinâmica
  const selectorEl = document.getElementById("monthlyMonthSelector");
  if(selectorEl){
    selectorEl.innerHTML = months.map(ym => `
      <button class="month-btn ${ym === selectedMonthlyMonth ? 'active' : ''}" onclick="selectMonthlyMonth('${ym}')">
        📅 ${formatMonthLabel(ym)}
      </button>
    `).join("");
  }

  // 2. Coleta de dados do mês selecionado
  const mVideos = (data.videos || []).filter(v => (v.date || "").startsWith(selectedMonthlyMonth));
  const mWarnings = (data.warnings || []).filter(w => {
    const d = w.date || (w.postedAt ? w.postedAt.slice(0, 10) : "");
    return d.startsWith(selectedMonthlyMonth);
  });
  const mRecords = (data.records || []).filter(r => (r.date || "").startsWith(selectedMonthlyMonth));
  const mDiary = (data.teamDiary || []).filter(d => {
    const dt = d.date || (d.createdAt ? d.createdAt.slice(0, 10) : "");
    return dt.startsWith(selectedMonthlyMonth);
  });

  // 3. Atualizar cards numéricos de métricas
  const elVid = document.getElementById("monthlyCountVideos");
  if(elVid) elVid.textContent = mVideos.length;
  const elWarn = document.getElementById("monthlyCountWarnings");
  if(elWarn) elWarn.textContent = mWarnings.length;
  const elRec = document.getElementById("monthlyCountRecords");
  if(elRec) elRec.textContent = mRecords.length;
  const elDia = document.getElementById("monthlyCountDiary");
  if(elDia) elDia.textContent = mDiary.length;

  // 4. Atualizar badges nos botões das sub-abas
  const tVid = document.getElementById("mTabCountVideos");
  if(tVid) tVid.textContent = mVideos.length;
  const tWarn = document.getElementById("mTabCountWarnings");
  if(tWarn) tWarn.textContent = mWarnings.length;
  const tRec = document.getElementById("mTabCountRecords");
  if(tRec) tRec.textContent = mRecords.length;
  const tDia = document.getElementById("mTabCountDiary");
  if(tDia) tDia.textContent = mDiary.length;

  // 5. Renderizar lista de itens de acordo com o filtro
  const contentEl = document.getElementById("monthlyContentList");
  if(!contentEl) return;

  const htmlSections = [];

  // Vídeos do Mês
  if(currentMonthlyFilter === "all" || currentMonthlyFilter === "videos"){
    if(mVideos.length){
      htmlSections.push(`
        <div style="margin-bottom:12px;">
          <h3 style="color:#38bdf8;display:flex;align-items:center;gap:8px;font-size:18px;border-bottom:1px solid #1e293b;padding-bottom:6px;">
            🎬 Vídeos Agendados no Mês (${mVideos.length})
          </h3>
          <div class="list">
            ${mVideos.map(v => `
              <div class="item" style="border-left:4px solid #38bdf8;">
                <div style="flex:1;">
                  <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;flex-wrap:wrap;">
                    <span class="tag" style="background:#0284c7;color:#fff;font-weight:bold;">${esc(v.status)}</span>
                    <small class="muted">📅 ${fmtDate(v.date)} ${v.time ? "às " + v.time : ""}</small>
                  </div>
                  <h3 style="font-size:17px;color:#fff;margin-bottom:6px;">${esc(v.title)}</h3>
                  ${v.desc ? `<p style="color:#cbd5df;margin-bottom:6px;font-size:14px;">${esc(v.desc)}</p>` : ""}
                  ${v.notes ? `<div style="padding:6px 10px;background:#142332;border-left:3px solid #38bdf8;border-radius:4px;font-size:13px;color:#94a3b8;"><strong>📌 Observações:</strong> ${esc(v.notes)}</div>` : ""}
                </div>
                <div class="actions">
                  <button style="background:#1b4d2e;color:#86efac;border-color:#2e8b57;font-weight:bold;" onclick="openVideoImageModal('${v.id}')">📸 Gerar Imagem</button>
                  <button onclick="copyVideoText('${v.id}')">📋 Copiar</button>
                  <button onclick="openVideoModal('${v.id}')">Editar</button>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      `);
    } else if(currentMonthlyFilter === "videos"){
      htmlSections.push(`<div class="empty">Nenhum vídeo registrado para ${formatMonthLabel(selectedMonthlyMonth)}.</div>`);
    }
  }

  // Advertências do Mês
  if(currentMonthlyFilter === "all" || currentMonthlyFilter === "warnings"){
    if(mWarnings.length){
      htmlSections.push(`
        <div style="margin-bottom:12px;">
          <h3 style="color:#f59e0b;display:flex;align-items:center;gap:8px;font-size:18px;border-bottom:1px solid #1e293b;padding-bottom:6px;">
            ⚠️ Advertências Registradas no Mês (${mWarnings.length})
          </h3>
          <div class="list">
            ${mWarnings.map(w => {
              const p = data.players.find(x => x.id === w.playerId);
              const hasPhoto = p && p.photo;
              return `
                <div class="item warning" style="border-left:5px solid #f59e0b;">
                  <div style="display:flex;gap:12px;align-items:flex-start;flex:1;">
                    ${hasPhoto ? `
                      <img src="${p.photo}" style="width:48px;height:48px;border-radius:8px;object-fit:cover;border:1px solid #2e8b57;">
                    ` : `
                      <div style="width:48px;height:48px;border-radius:8px;background:#1e293b;display:flex;align-items:center;justify-content:center;font-size:20px;">👤</div>
                    `}
                    <div style="flex:1;">
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                        <h4 style="margin:0;font-size:16px;color:#fff;">${esc(playerName(w.playerId))}</h4>
                        <span class="tag" style="background:#78350f;color:#fef08a;font-weight:bold;">${esc(w.reason || "Advertência")}</span>
                        <small class="muted">📅 ${fmtDate(w.date)}</small>
                      </div>
                      ${w.desc ? `<p style="margin:4px 0;color:#cbd5df;font-size:14px;">${esc(w.desc)}</p>` : ""}
                      ${w.postedAt ? `<small class="muted" style="font-size:11px;">Postado em: ${new Date(w.postedAt).toLocaleString("pt-BR")}</small>` : ""}
                    </div>
                  </div>
                  <div class="actions">
                    ${w.playerId ? `<button style="background:#1b4d2e;color:#86efac;border-color:#2e8b57;font-weight:bold;" onclick="openPlayerReportModal('${w.playerId}')">📄 Relatório Atleta</button>` : ""}
                    <button class="danger" onclick="deleteWarning('${w.id}')">Excluir</button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `);
    } else if(currentMonthlyFilter === "warnings"){
      htmlSections.push(`<div class="empty">Nenhuma advertência registrada para ${formatMonthLabel(selectedMonthlyMonth)}.</div>`);
    }
  }

  // Partidas & Treinos do Mês
  if(currentMonthlyFilter === "all" || currentMonthlyFilter === "records"){
    if(mRecords.length){
      const icons = { "Partida": "⚽", "Treino": "🏃", "Evento": "🏆", "Aviso": "📢" };
      htmlSections.push(`
        <div style="margin-bottom:12px;">
          <h3 style="color:#4ade80;display:flex;align-items:center;gap:8px;font-size:18px;border-bottom:1px solid #1e293b;padding-bottom:6px;">
            ⚽ Partidas, Treinos & Eventos no Mês (${mRecords.length})
          </h3>
          <div class="list">
            ${mRecords.map(r => {
              const icon = icons[r.type] || "📋";
              const isPartida = r.type === "Partida";
              const isAg = r.matchStatus === "agendado" || (r.code && r.code.includes("(Agendado)")) || (r.desc && r.desc.includes("Jogo Agendado"));
              return `
                <div class="item" style="border-left:4px solid ${isPartida ? (isAg ? '#3b82f6' : '#22c55e') : '#2e8b57'};">
                  <div style="flex:1;">
                    <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;flex-wrap:wrap;">
                      <span class="tag" style="background:#22303c;color:#4ade80;font-weight:bold;">${icon} ${esc(r.type || "Registro")}</span>
                      ${isPartida ? `
                        <span class="tag" style="background:${isAg ? '#1e3a5f' : '#14532d'};color:${isAg ? '#93c5fd' : '#86efac'};font-weight:bold;border:1px solid ${isAg ? '#3b82f6' : '#22c55e'};">
                          ${isAg ? '📅 AGENDADO' : '⚽ REALIZADO'}
                        </span>
                      ` : ""}
                      <small class="muted">${r.date ? fmtDate(r.date) : ""}</small>
                    </div>
                    <h3 style="font-size:17px;color:#fff;margin-bottom:6px;">${esc(r.code || "Sem título")}</h3>
                    ${r.desc ? `<p style="white-space:pre-wrap;margin-bottom:6px;color:#cbd5df;font-size:14px;">${esc(r.desc)}</p>` : ""}
                  </div>
                  <div class="actions">
                    ${isPartida && isAg ? `<button style="background:#1b4d2e;color:#86efac;border-color:#2e8b57;font-weight:bold;" onclick="openFinishMatchModal('${r.id}')">⚽ Registrar Placar</button>` : ""}
                    <button class="danger" onclick="deleteRecord('${r.id}')">Excluir</button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `);
    } else if(currentMonthlyFilter === "records"){
      htmlSections.push(`<div class="empty">Nenhuma partida ou evento registrado para ${formatMonthLabel(selectedMonthlyMonth)}.</div>`);
    }
  }

  // Diário do Time do Mês
  if(currentMonthlyFilter === "all" || currentMonthlyFilter === "diary"){
    if(mDiary.length){
      htmlSections.push(`
        <div style="margin-bottom:12px;">
          <h3 style="color:#a78bfa;display:flex;align-items:center;gap:8px;font-size:18px;border-bottom:1px solid #1e293b;padding-bottom:6px;">
            📋 Registros do Time (${mDiary.length})
          </h3>
          <div class="list">
            ${mDiary.map(it => `
              <div class="item" style="border-left:4px solid #8b5cf6;">
                <div style="flex:1;">
                  <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;flex-wrap:wrap;">
                    <span class="tag" style="background:#1e1b4b;color:#c084fc;font-weight:bold;">${esc(it.category || "Registro")}</span>
                    <span class="tag" style="background:#1e293b;color:#cbd5df;">${esc(it.status || "Pendente")}</span>
                    <small class="muted">📅 ${fmtDate(it.date)}</small>
                  </div>
                  <h3 style="font-size:17px;color:#fff;margin-bottom:6px;">${esc(it.title)}</h3>
                  ${it.desc ? `<p style="white-space:pre-wrap;color:#cbd5df;font-size:14px;">${esc(it.desc)}</p>` : ""}
                </div>
                <div class="actions">
                  <button onclick="openTeamDiaryModal('${it.id}')">Editar</button>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      `);
    } else if(currentMonthlyFilter === "diary"){
      htmlSections.push(`<div class="empty">Nenhum registro do time para ${formatMonthLabel(selectedMonthlyMonth)}.</div>`);
    }
  }

  if(htmlSections.length === 0){
    contentEl.innerHTML = `<div class="empty">Nenhum registro encontrado para ${formatMonthLabel(selectedMonthlyMonth)}. Registre advertências, vídeos, partidas ou anotações para visualizar aqui!</div>`;
  } else {
    contentEl.innerHTML = htmlSections.join("");
  }
}

function renderAll(){
  document.getElementById("countPlayers").textContent = data.players.length;
  document.getElementById("countIds").textContent = data.records.length;
  document.getElementById("countWarnings").textContent = data.warnings.length;
  document.getElementById("countVideos").textContent = data.videos.length;
  if(document.getElementById("countTeamDiary")) {
    document.getElementById("countTeamDiary").textContent = (data.teamDiary || []).length;
  }

  document.getElementById("playersList").innerHTML = data.players.length ? data.players.map(p => {
    const ws = data.warnings.filter(w => w.playerId === p.id).length;
    const parsed = parsePlayer(p.name);
    const hasRisk = p.riskStatus === "risco" || p.riskStatus === "analise";
    const isDanger = p.riskStatus === "risco" || p.riskLevel === "vermelho";
    const hasPhoto = Boolean(p.photo);

    return `<div class="item" style="${hasRisk ? (isDanger ? 'border-left: 6px solid #ef4444; background: rgba(239, 68, 68, 0.06);' : 'border-left: 6px solid #f59e0b; background: rgba(245, 158, 11, 0.06);') : ''}">
      <div style="display:flex;gap:14px;align-items:flex-start;flex:1;min-width:0;">
        ${hasPhoto ? `
          <div style="flex-shrink:0;">
            <img src="${p.photo}" alt="${esc(parsed.cleanName)}" style="width:68px;height:68px;border-radius:12px;object-fit:cover;border:2px solid #2e8b57;box-shadow:0 3px 10px rgba(0,0,0,0.35);display:block;">
          </div>
        ` : `
          <div style="flex-shrink:0;width:68px;height:68px;border-radius:12px;background:#1e293b;border:2px dashed #475569;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:28px;">
            👤
          </div>
        `}
        <div style="flex:1;min-width:0;">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
            ${parsed.number ? `<span style="background:#2e8b57;color:white;font-weight:bold;border-radius:6px;padding:2px 8px;font-size:12px;">#${esc(parsed.number)}</span>` : ""}
            <h3 style="margin:0;font-size:18px;">${esc(parsed.cleanName)}</h3>
            <span class="tag">${ws} advertência(s)</span>
            ${(p.rating !== null && p.rating !== undefined) ? (() => {
              const rInfo = getRatingInfo(p.rating);
              if (!rInfo) return '';
              return `<span class="tag" style="background:${rInfo.bgTag};color:${rInfo.textTag};border:1px solid ${rInfo.borderTag};font-weight:bold;">
                ⭐ Nota Mensal: ${rInfo.formatted}/10 (${rInfo.label})
              </span>`;
            })() : ''}
            ${(p.exitRiskScore !== null && p.exitRiskScore !== undefined) ? `
              <span class="tag" style="${Number(p.exitRiskScore) >= 7 ? 'background:#7f1d1d;color:#fca5a5;border:1px solid #ef4444;font-weight:bold;' : (Number(p.exitRiskScore) >= 4 ? 'background:#78350f;color:#fef08a;border:1px solid #f59e0b;font-weight:bold;' : 'background:#14532d;color:#86efac;border:1px solid #22c55e;')}">
                📉 Risco Saída: ${Number(p.exitRiskScore).toFixed(1).replace('.', ',')}/10
              </span>
            ` : ''}
            ${hasRisk ? `
              <span class="tag" style="${isDanger ? 'background:#7f1d1d;color:#fca5a5;border:1px solid #ef4444;font-weight:bold;' : 'background:#78350f;color:#fef08a;border:1px solid #f59e0b;font-weight:bold;'}">
                ${isDanger ? '🚨 CORRE RISCO DE SAIR' : '⚠️ EM ANÁLISE'}
              </span>
            ` : ''}
          </div>

          ${hasRisk ? `
            <div style="margin:6px 0 8px 0;padding:8px 12px;border-radius:8px;background:${isDanger ? 'rgba(239,68,68,0.12)' : 'rgba(245,158,11,0.12)'};border:1px solid ${isDanger ? 'rgba(239,68,68,0.35)' : 'rgba(245,158,11,0.35)'};">
              <div style="font-weight:bold;font-size:13px;color:${isDanger ? '#f87171' : '#fbbf24'};display:flex;align-items:center;gap:6px;">
                <span>${isDanger ? '🚨 Risco Crítico de Saída do Time' : '⚠️ Atleta sob Análise da Comissão Técnica'}</span>
              </div>
              ${p.riskReason ? `<div style="font-size:13px;color:#e2e8f0;margin-top:4px;"><strong>Motivo:</strong> ${esc(p.riskReason)}</div>` : ''}
              ${p.riskUpdatedAt ? `<div style="font-size:11px;color:#94a3b8;margin-top:3px;">Registrado em: ${new Date(p.riskUpdatedAt).toLocaleString('pt-BR')} por ${esc(p.riskUpdatedBy || 'Administração')}</div>` : ''}
            </div>
          ` : ''}
        </div>
      </div>
      <div class="actions" style="display:flex;flex-wrap:wrap;gap:6px;">
        <button style="background:#1b4d2e;color:#86efac;border-color:#2e8b57;font-weight:bold;" onclick="openPlayerReportModal('${p.id}')">📸 Foto Relatório</button>
        <button style="background:${hasRisk ? (isDanger ? '#991b1b' : '#92400e') : '#1e293b'};color:${hasRisk ? '#ffffff' : '#f59e0b'};border-color:${hasRisk ? (isDanger ? '#ef4444' : '#f59e0b') : '#475569'};font-weight:600;" onclick="openPlayerRiskModal('${p.id}')">
          ${hasRisk ? (isDanger ? '🚨 Status: Risco' : '⚠️ Status: Análise') : '⚠️ Análise / Risco'}
        </button>
        <button onclick="sharePlayerReport('${p.id}')">📄 Texto</button>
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
          ${v.notes ? `
            <div style="margin-top:8px;padding:8px 12px;background:#142332;border-left:3px solid #38bdf8;border-radius:6px;font-size:13px;color:#cbd5e1;">
              <strong style="color:#38bdf8;">📌 Observações:</strong> ${esc(v.notes)}
            </div>
          ` : ''}
        </div>
        <div class="actions">
          <button style="background:#1b4d2e;color:#86efac;border-color:#2e8b57;font-weight:bold;" onclick="openVideoImageModal('${v.id}')">📸 Compartilhar Imagem</button>
          <button onclick="copyVideoText('${v.id}')">📋 Copiar Texto</button>
          <button onclick="openVideoModal('${v.id}')">Editar</button>
          <button class="danger" onclick="deleteVideo('${v.id}')">Excluir</button>
        </div>
      </div>
    `;
  }).join("") : `<div class="empty">Nenhum vídeo agendado.</div>`;

  renderTeamDiary();
  renderMonthly();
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


/* ==========================================================================
   SISTEMA DE GERAÇÃO E COMPARTILHAMENTO DE IMAGENS DE VÍDEOS PROGRAMADOS
   ========================================================================== */

function getDayOfWeek(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T12:00:00");
  const days = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
  return days[d.getDay()] || "";
}

function wrapCanvasMultiLineText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 60) {
  const rawParagraphs = String(text || "").split('\n');
  let curY = y;
  let linesCount = 0;

  for (let p = 0; p < rawParagraphs.length; p++) {
    const paragraph = rawParagraphs[p].trim();
    if (!paragraph) {
      curY += lineHeight * 0.6;
      continue;
    }
    const words = paragraph.split(' ');
    let line = '';
    for (let n = 0; n < words.length; n++) {
      const testLine = line + words[n] + ' ';
      const metrics = ctx.measureText(testLine);
      if (metrics.width > maxWidth && n > 0) {
        linesCount++;
        if (linesCount >= maxLines) {
          ctx.fillText(line.trim() + '...', x, curY);
          return curY + lineHeight;
        }
        ctx.fillText(line.trim(), x, curY);
        line = words[n] + ' ';
        curY += lineHeight;
      } else {
        line = testLine;
      }
    }
    if (line.trim()) {
      linesCount++;
      ctx.fillText(line.trim(), x, curY);
      curY += lineHeight;
    }
  }
  return curY;
}

function measureMultiLineHeight(ctx, text, maxWidth, lineHeight) {
  const rawParagraphs = String(text || "").split('\n');
  let totalLines = 0;
  let extraGaps = 0;

  for (let p = 0; p < rawParagraphs.length; p++) {
    const paragraph = rawParagraphs[p].trim();
    if (!paragraph) {
      extraGaps += lineHeight * 0.6;
      continue;
    }
    const words = paragraph.split(' ');
    let line = '';
    for (let n = 0; n < words.length; n++) {
      const testLine = line + words[n] + ' ';
      const metrics = ctx.measureText(testLine);
      if (metrics.width > maxWidth && n > 0) {
        totalLines++;
        line = words[n] + ' ';
      } else {
        line = testLine;
      }
    }
    if (line.trim()) totalLines++;
  }
  return totalLines * lineHeight + extraGaps;
}

const VIDEO_THEMES = [
  {
    id: "gramado-eco",
    name: "Gramado Oficial & Meio Ambiente",
    badge: "🌿 COMUNICAÇÃO OFICIAL DO ELENCO • CIMY FC",
    slogan: "Futebol, União e Preservação Ambiental",
    bg1: "#052014",
    bg2: "#0f3d26",
    cardBg: "rgba(10, 32, 22, 0.88)",
    border: "#2e8b57",
    accent: "#4ade80",
    accentLight: "#bbf7d0",
    accentGold: "#facc15",
    textMuted: "#a7f3d0",
    drawDecorations: (ctx, W, H) => {
      ctx.save();
      ctx.strokeStyle = "rgba(74, 222, 128, 0.35)";
      ctx.lineWidth = 2;
      drawEcoCorners(ctx, 42, 42, W - 84, H - 84, 45);
      ctx.fillStyle = "rgba(74, 222, 128, 0.15)";
      drawLeaf(ctx, 110, 110, 55, 24, 0.6);
      drawLeaf(ctx, W - 110, 110, 55, 24, 2.5);
      drawLeaf(ctx, 110, H - 110, 50, 22, -0.7);
      drawLeaf(ctx, W - 110, H - 110, 50, 22, -2.4);
      const grad = ctx.createRadialGradient(W / 2, 220, 10, W / 2, 220, 450);
      grad.addColorStop(0, "rgba(46, 139, 87, 0.22)");
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  },
  {
    id: "cinema-estudio",
    name: "Cimy Studios & Produção Audiovisual",
    badge: "🎬 CIMY STUDIOS • PRODUÇÃO DE CONTEÚDO",
    slogan: "Câmera, Ação e Talento no Gramado",
    bg1: "#0b0f19",
    bg2: "#161f36",
    cardBg: "rgba(15, 23, 42, 0.90)",
    border: "#38bdf8",
    accent: "#38bdf8",
    accentLight: "#bae6fd",
    accentGold: "#fbbf24",
    textMuted: "#94a3b8",
    drawDecorations: (ctx, W, H) => {
      ctx.save();
      ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
      ctx.lineWidth = 2;
      drawEcoCorners(ctx, 42, 42, W - 84, H - 84, 45);
      ctx.fillStyle = "rgba(56, 189, 248, 0.25)";
      for (let x = 70; x < W - 70; x += 55) {
        ctx.fillRect(x, 48, 20, 12);
        ctx.fillRect(x, H - 60, 20, 12);
      }
      const grad = ctx.createRadialGradient(W / 2, 200, 20, W / 2, 200, 480);
      grad.addColorStop(0, "rgba(56, 189, 248, 0.18)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  },
  {
    id: "matchday-fogo",
    name: "Matchday & Bastidores Quentes",
    badge: "⚡ CONVOCAÇÃO DO ELENCO • CIMY FC",
    slogan: "Foco Total, Pontualidade e Garra",
    bg1: "#181408",
    bg2: "#2d240c",
    cardBg: "rgba(28, 22, 10, 0.90)",
    border: "#f59e0b",
    accent: "#fbbf24",
    accentLight: "#fef08a",
    accentGold: "#4ade80",
    textMuted: "#cbd5e1",
    drawDecorations: (ctx, W, H) => {
      ctx.save();
      ctx.strokeStyle = "rgba(245, 158, 11, 0.4)";
      ctx.lineWidth = 2.5;
      drawEcoCorners(ctx, 42, 42, W - 84, H - 84, 45);
      ctx.fillStyle = "rgba(251, 191, 36, 0.25)";
      drawAuroraSparkle(ctx, 120, 110, 22, "#fbbf24");
      drawAuroraSparkle(ctx, W - 120, 110, 22, "#fbbf24");
      drawAuroraSparkle(ctx, 120, H - 110, 20, "#fbbf24");
      drawAuroraSparkle(ctx, W - 120, H - 110, 20, "#fbbf24");
      const grad = ctx.createRadialGradient(W / 2, 200, 10, W / 2, 200, 450);
      grad.addColorStop(0, "rgba(245, 158, 11, 0.18)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  },
  {
    id: "aguas-futuro",
    name: "Preservação das Águas & Futuro",
    badge: "💧 CIMY FC • SUSTENTABILIDADE & MÍDIA",
    slogan: "Preservar Nossas Águas é Jogar com o Coração",
    bg1: "#041a20",
    bg2: "#0a3742",
    cardBg: "rgba(7, 35, 42, 0.90)",
    border: "#2dd4bf",
    accent: "#2dd4bf",
    accentLight: "#99f6e4",
    accentGold: "#facc15",
    textMuted: "#a7f3d0",
    drawDecorations: (ctx, W, H) => {
      ctx.save();
      ctx.strokeStyle = "rgba(45, 212, 191, 0.4)";
      ctx.lineWidth = 2;
      drawEcoCorners(ctx, 42, 42, W - 84, H - 84, 45);
      drawWaterDrop(ctx, 110, 110, 24, "#2dd4bf");
      drawWaterDrop(ctx, W - 110, 110, 24, "#2dd4bf");
      drawWaterDrop(ctx, 110, H - 110, 22, "#2dd4bf");
      drawWaterDrop(ctx, W - 110, H - 110, 22, "#2dd4bf");
      const grad = ctx.createRadialGradient(W / 2, 200, 10, W / 2, 200, 450);
      grad.addColorStop(0, "rgba(45, 212, 191, 0.18)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }
];

let currentVideoThemeIndex = 0;
let currentVideoId = null;

async function renderVideoProgramCanvas(videoId, themeIndex = null) {
  const v = data.videos.find(x => x.id === videoId);
  if (!v) return null;

  if (themeIndex === null) {
    themeIndex = 0;
  }
  currentVideoThemeIndex = themeIndex % VIDEO_THEMES.length;
  currentVideoId = videoId;
  const theme = VIDEO_THEMES[currentVideoThemeIndex];

  const W = 1080;
  const cardX = 65;
  const cardW = W - 130;

  // Medição da altura dinâmica necessária para descrição e título
  const tempCanvas = document.createElement("canvas");
  const tempCtx = tempCanvas.getContext("2d");
  tempCtx.font = "24px sans-serif";
  const descHeightCalculated = measureMultiLineHeight(tempCtx, v.desc || "Orientações e roteiro serão informados pela comissão técnica no grupo.", cardW - 70, 36);
  const descBoxH = Math.max(160, descHeightCalculated + 95);

  tempCtx.font = "bold 34px sans-serif";
  const titleHeightCalculated = measureMultiLineHeight(tempCtx, v.title, cardW - 80, 46);
  const titleBoxH = Math.max(150, titleHeightCalculated + 85);

  let notesBoxH = 0;
  if (v.notes) {
    tempCtx.font = "22px sans-serif";
    const notesHeightCalc = measureMultiLineHeight(tempCtx, v.notes, cardW - 70, 34);
    notesBoxH = Math.max(130, notesHeightCalc + 85);
  }

  const neededH = 260 + titleBoxH + 155 + 105 + descBoxH + (v.notes ? notesBoxH + 20 : 0) + 175 + 130 + 100;
  const H = Math.max(1350, neededH);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // 1. Fundo com degradê temático
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, theme.bg1);
  bgGrad.addColorStop(0.5, theme.bg2);
  bgGrad.addColorStop(1, theme.bg1);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. Decorações vetoriais do tema
  theme.drawDecorations(ctx, W, H);

  // 3. Moldura dupla elegante
  ctx.save();
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 5;
  ctx.strokeRect(30, 30, W - 60, H - 60);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(42, 42, W - 84, H - 84);
  ctx.restore();

  // 4. Cabeçalho Oficial (Sem badge de tema)
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 56px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("⚽ CIMY FC", W / 2, 115);

  ctx.fillStyle = theme.accentLight;
  ctx.font = "bold 24px sans-serif";
  ctx.fillText("PROGRAMAÇÃO DE VÍDEO DO ELENCO", W / 2, 160);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(120, 190);
  ctx.lineTo(W - 120, 190);
  ctx.stroke();
  ctx.restore();

  let curY = 220;

  // 5. Card do Título do Vídeo
  ctx.save();
  ctx.fillStyle = theme.cardBg;
  ctx.beginPath();
  ctx.roundRect(cardX, curY, cardW, titleBoxH, 18);
  ctx.fill();
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = theme.accent;
  ctx.font = "bold 16px sans-serif";
  ctx.fillText("🎬 TÍTULO / TEMA DA GRAVAÇÃO", cardX + 35, curY + 40);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 34px sans-serif";
  wrapCanvasMultiLineText(ctx, v.title, cardX + 35, curY + 85, cardW - 70, 46, 8);
  ctx.restore();

  curY += titleBoxH + 20;

  // 6. Bloco de Cronograma (Data e Horário em 2 Colunas Lado a Lado)
  const schedH = 135;
  const colW = (cardW - 20) / 2;

  // Coluna 1: Data
  ctx.save();
  ctx.fillStyle = theme.cardBg;
  ctx.beginPath();
  ctx.roundRect(cardX, curY, colW, schedH, 16);
  ctx.fill();
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = theme.accent;
  ctx.font = "bold 16px sans-serif";
  ctx.fillText("📅 DATA PROGRAMADA", cardX + 25, curY + 38);

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 36px sans-serif";
  ctx.fillText(fmtDate(v.date), cardX + 25, curY + 82);

  const dow = getDayOfWeek(v.date);
  if (dow) {
    ctx.fillStyle = theme.accentGold;
    ctx.font = "bold 20px sans-serif";
    ctx.fillText(dow.toUpperCase(), cardX + 25, curY + 114);
  }
  ctx.restore();

  // Coluna 2: Horário
  const col2X = cardX + colW + 20;
  ctx.save();
  ctx.fillStyle = theme.cardBg;
  ctx.beginPath();
  ctx.roundRect(col2X, curY, colW, schedH, 16);
  ctx.fill();
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = theme.accent;
  ctx.font = "bold 16px sans-serif";
  ctx.fillText("⏰ HORÁRIO MARCADO", col2X + 25, curY + 38);

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 36px sans-serif";
  ctx.fillText(v.time ? `${v.time}h` : "A definir", col2X + 25, curY + 82);

  ctx.fillStyle = theme.accentLight;
  ctx.font = "italic 18px sans-serif";
  ctx.fillText("Chegar com 15 min de antecedência", col2X + 25, curY + 114);
  ctx.restore();

  curY += schedH + 20;

  // 7. Status do Vídeo e Linha do Tempo de Produção
  const statusH = 88;
  const statusColors = {
    "Ideia": { text: "💡 IDEIA EM PLANEJAMENTO", color: "#facc15", bg: "rgba(250, 204, 21, 0.2)", border: "#eab308" },
    "Gravando": { text: "🎥 GRAVAÇÃO PROGRAMADA / EM ANDAMENTO", color: "#fb923c", bg: "rgba(251, 146, 60, 0.2)", border: "#f97316" },
    "Editando": { text: "✂️ FASE DE MONTAGEM & EDIÇÃO", color: "#c084fc", bg: "rgba(192, 132, 252, 0.2)", border: "#a855f7" },
    "Pronto": { text: "🔥 PRONTO PARA POSTAR / DIVULGAR", color: "#4ade80", bg: "rgba(74, 222, 128, 0.2)", border: "#22c55e" },
    "Publicado": { text: "🚀 VÍDEO PUBLICADO NAS REDES", color: "#38bdf8", bg: "rgba(56, 189, 248, 0.2)", border: "#0ea5e9" }
  };
  const st = statusColors[v.status] || { text: `STATUS: ${v.status.toUpperCase()}`, color: theme.accent, bg: "rgba(255,255,255,0.1)", border: theme.border };

  ctx.save();
  ctx.fillStyle = st.bg;
  ctx.beginPath();
  ctx.roundRect(cardX, curY, cardW, statusH, 14);
  ctx.fill();
  ctx.strokeStyle = st.border;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = st.color;
  ctx.font = "900 24px sans-serif";
  ctx.fillText(st.text, cardX + 30, curY + 52);

  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
  ctx.font = "bold 17px sans-serif";
  ctx.fillText("CONTEÚDO CIMY FC", cardX + cardW - 30, curY + 52);
  ctx.restore();

  curY += statusH + 20;

  // 8. Card de Descrição, Roteiro e Orientações para o Elenco
  ctx.save();
  ctx.fillStyle = theme.cardBg;
  ctx.beginPath();
  ctx.roundRect(cardX, curY, cardW, descBoxH, 18);
  ctx.fill();
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = theme.accent;
  ctx.font = "bold 18px sans-serif";
  ctx.fillText("📝 ROTEIRO, CENAS & ORIENTAÇÕES AO ELENCO", cardX + 35, curY + 42);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cardX + 35, curY + 56);
  ctx.lineTo(cardX + cardW - 35, curY + 56);
  ctx.stroke();

  ctx.fillStyle = "#f1f5f9";
  ctx.font = "24px sans-serif";
  const descText = v.desc ? v.desc : "Nenhuma instrução especial registrada. Comparecer pronto para gravação!";
  wrapCanvasMultiLineText(ctx, descText, cardX + 35, curY + 98, cardW - 70, 36, 40);
  ctx.restore();

  curY += descBoxH + 20;

  // 8.1. Card de Observações Extras (se houver)
  if (v.notes) {
    ctx.save();
    ctx.fillStyle = theme.cardBg;
    ctx.beginPath();
    ctx.roundRect(cardX, curY, cardW, notesBoxH, 18);
    ctx.fill();
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText("📌 OBSERVAÇÕES & AVISOS EXTRAS", cardX + 35, curY + 40);

    ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cardX + 35, curY + 54);
    ctx.lineTo(cardX + cardW - 35, curY + 54);
    ctx.stroke();

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "22px sans-serif";
    wrapCanvasMultiLineText(ctx, v.notes, cardX + 35, curY + 92, cardW - 70, 34, 25);
    ctx.restore();

    curY += notesBoxH + 20;
  }

  // 9. Card de Aviso Geral ao Elenco
  const castH = 160;
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.beginPath();
  ctx.roundRect(cardX, curY, cardW, castH, 16);
  ctx.fill();
  ctx.strokeStyle = theme.accentGold;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = theme.accentGold;
  ctx.font = "900 20px sans-serif";
  ctx.fillText("📢 AVISO GERAL AO GRUPO DO ELENCO", cardX + 30, curY + 38);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 18px sans-serif";
  ctx.fillText("• Pontualidade é indispensável: compareça no horário marcado;", cardX + 30, curY + 74);
  ctx.fillText("• Uniforme oficial do Cimy FC completo e chuteiras prontas;", cardX + 30, curY + 104);
  ctx.fillText("• Avisar a comissão com antecedência caso ocorra algum imprevisto.", cardX + 30, curY + 134);
  ctx.restore();

  curY += castH + 20;

  // 10. Compromisso com o Meio Ambiente
  const envH = 115;
  const envY = Math.max(curY, H - 245);
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.beginPath();
  ctx.roundRect(cardX, envY, cardW, envH, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(74, 222, 128, 0.3)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = theme.accentLight;
  ctx.font = "bold 20px sans-serif";
  ctx.fillText("🌱 CIMY FC • FUTEBOL COM CONSCIÊNCIA AMBIENTAL", W / 2, envY + 38);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "17px sans-serif";
  ctx.fillText("Jogamos limpo dentro de campo e preservamos a natureza fora dele.", W / 2, envY + 68);
  ctx.fillStyle = theme.textMuted;
  ctx.font = "italic 15px sans-serif";
  ctx.fillText("Preservação das Águas • Sustentabilidade • Respeito ao Coletivo", W / 2, envY + 94);
  ctx.restore();

  // 11. Rodapé Oficial
  ctx.save();
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
  ctx.font = "15px sans-serif";
  ctx.fillText("Documento Oficial de Programação • Cimy FC Gestão Esportiva & Mídia", W / 2, H - 65);
  ctx.fillText("Gerado pelo Sistema Cimy FC • Compartilhar no Grupo do Elenco", W / 2, H - 42);
  ctx.restore();

  return {
    canvas,
    videoTitle: v.title,
    themeName: theme.name,
    themeIndex
  };
}

async function openVideoImageModal(videoId) {
  const result = await renderVideoProgramCanvas(videoId, currentVideoThemeIndex);
  if (!result) return alert("Vídeo não encontrado.");

  const dataUrl = result.canvas.toDataURL("image/png");

  modal("Programação de Vídeo — Foto para o Elenco", `
    <div style="text-align:center;margin-bottom:12px;">
      <div style="max-height:480px;overflow-y:auto;border-radius:12px;border:2px solid #2e8b57;display:inline-block;box-shadow:0 8px 30px rgba(0,0,0,0.5);">
        <img id="videoPreviewImg" src="${dataUrl}" alt="Vídeo ${esc(result.videoTitle)}" style="width:100%;max-width:380px;height:auto;display:block;">
      </div>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:14px;">
      <button class="secondary" style="background:#1e3a1e;color:#86efac;border-color:#2e8b57;" onclick="cycleVideoTheme('${videoId}')">
        🎲 Mudar Estilo
      </button>
      <button class="primary" style="background:#2e8b57;" onclick="shareVideoImage('${videoId}')">
        📲 Compartilhar Imagem
      </button>
      <button class="secondary" onclick="downloadVideoImage('${videoId}')">
        💾 Salvar / Baixar Imagem
      </button>
      <button class="secondary" onclick="copyVideoText('${videoId}')">
        📋 Copiar Texto do Vídeo
      </button>
      <button class="secondary" onclick="closeModal()">
        Fechar
      </button>
    </div>
  `);
}

async function cycleVideoTheme(videoId) {
  const nextIdx = (currentVideoThemeIndex + 1) % VIDEO_THEMES.length;
  const result = await renderVideoProgramCanvas(videoId, nextIdx);
  if (!result) return;
  const img = document.getElementById("videoPreviewImg");
  if (img) img.src = result.canvas.toDataURL("image/png");
  const label = document.getElementById("videoThemeLabel");
  if (label) label.textContent = result.themeName;
  const counter = document.getElementById("videoThemeCounter");
  if (counter) counter.textContent = `(${currentVideoThemeIndex + 1} de ${VIDEO_THEMES.length})`;
  const btn = document.querySelector('button[onclick*="cycleVideoTheme"]');
  if (btn) btn.textContent = `🎲 Mudar Estilo (${currentVideoThemeIndex + 1}/${VIDEO_THEMES.length})`;
}

async function shareVideoImage(videoId) {
  const result = await renderVideoProgramCanvas(videoId, currentVideoThemeIndex);
  if (!result) return alert("Erro ao gerar imagem do vídeo.");

  const cleanSlug = result.videoTitle.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const fileName = `cimyfc-video-${cleanSlug || "programado"}.png`;

  result.canvas.toBlob(async (blob) => {
    if (!blob) return alert("Erro ao processar imagem.");
    const file = new File([blob], fileName, { type: "image/png" });

    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: `Programação de Vídeo — ${result.videoTitle}`,
          text: `⚽ Programação de Vídeo Cimy FC — ${result.videoTitle}`,
          files: [file]
        });
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
        console.warn("Erro ao compartilhar arquivo:", err);
      }
    }

    // Se compartilhamento não estiver ativo no navegador, faz o download direto
    downloadVideoImage(videoId);
  }, "image/png");
}

async function downloadVideoImage(videoId) {
  const result = await renderVideoProgramCanvas(videoId, currentVideoThemeIndex);
  if (!result) return alert("Erro ao gerar imagem.");

  const cleanSlug = result.videoTitle.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const fileName = `cimyfc-video-${cleanSlug || "programado"}.png`;

  const link = document.createElement("a");
  link.download = fileName;
  link.href = result.canvas.toDataURL("image/png");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function copyVideoText(videoId) {
  const v = data.videos.find(x => x.id === videoId);
  if (!v) return alert("Vídeo não encontrado.");
  const dow = getDayOfWeek(v.date);
  const text = [
    `⚽ *CIMY FC — VÍDEO PROGRAMADO* 🎬`,
    `📌 *Título:* ${v.title}`,
    `📅 *Data:* ${fmtDate(v.date)}${dow ? ` (${dow})` : ""}`,
    `⏰ *Horário:* ${v.time ? v.time + "h" : "A definir"}`,
    `🎯 *Status:* ${v.status}`,
    ...(v.desc ? [``, `📝 *Roteiro / Orientações:*`, `${v.desc}`] : []),
    ``,
    `📢 *Atenção elenco:* Cheguem no horário e uniformizados!`,
    `🌱 *Cimy FC:* Futebol e Consciência Ambiental`
  ].join("\n");

  navigator.clipboard.writeText(text).then(() => {
    alert("Texto da programação do vídeo copiado! Pode colar no grupo do WhatsApp.");
  }).catch(() => {
    alert("Não foi possível copiar o texto automaticamente.");
  });
}


/* --- Relatório Mensal em Imagem & Compartilhamento --- */

async function renderMonthlyReportCanvas(monthYm = null) {
  const ym = monthYm || selectedMonthlyMonth || new Date().toISOString().slice(0, 7);
  const mVideos = (data.videos || []).filter(v => (v.date || "").startsWith(ym));
  const mWarnings = (data.warnings || []).filter(w => {
    const d = w.date || (w.postedAt ? w.postedAt.slice(0, 10) : "");
    return d.startsWith(ym);
  });
  const mRecords = (data.records || []).filter(r => (r.date || "").startsWith(ym));
  const mDiary = (data.teamDiary || []).filter(d => {
    const dt = d.date || (d.createdAt ? d.createdAt.slice(0, 10) : "");
    return dt.startsWith(ym);
  });

  const canvas = document.createElement("canvas");
  const W = 1080;
  const ctx = canvas.getContext("2d");

  // Cálculo de altura dinâmica adaptável
  let estimatedHeight = 560; // Topo, Cabeçalho e Métricas
  
  // Seção 1: Partidas & Treinos
  estimatedHeight += 75;
  if (mRecords.length) {
    mRecords.forEach(r => {
      estimatedHeight += 125;
      if (r.desc && r.desc.length > 80) estimatedHeight += 40;
    });
  } else {
    estimatedHeight += 65;
  }

  // Seção 2: Vídeos
  estimatedHeight += 75;
  if (mVideos.length) {
    mVideos.forEach(v => {
      estimatedHeight += 125;
      if (v.notes) estimatedHeight += 40;
    });
  } else {
    estimatedHeight += 65;
  }

  // Seção 3: Advertências
  estimatedHeight += 75;
  if (mWarnings.length) {
    mWarnings.forEach(w => {
      estimatedHeight += 105;
      if (w.desc && w.desc.length > 80) estimatedHeight += 30;
    });
  } else {
    estimatedHeight += 65;
  }

  // Seção 4: Registros do Time
  estimatedHeight += 75;
  if (mDiary.length) {
    mDiary.forEach(d => {
      estimatedHeight += 105;
      if (d.desc && d.desc.length > 80) estimatedHeight += 30;
    });
  } else {
    estimatedHeight += 65;
  }

  estimatedHeight += 190; // Rodapé e margem de segurança
  const H = Math.max(1280, Math.ceil(estimatedHeight));

  canvas.width = W;
  canvas.height = H;

  // Fundo gradiente em tom verde floresta atlética
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, "#05180f");
  bgGrad.addColorStop(0.5, "#0b261a");
  bgGrad.addColorStop(1, "#04140c");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Moldura com acabamento suave
  ctx.save();
  ctx.strokeStyle = "#2e8b57";
  ctx.lineWidth = 3;
  ctx.strokeRect(30, 30, W - 60, H - 60);

  ctx.strokeStyle = "rgba(74, 222, 128, 0.45)";
  ctx.lineWidth = 2;
  drawEcoCorners(ctx, 42, 42, W - 84, H - 84, 40);
  ctx.restore();

  const cardX = 60;
  const cardW = W - 120;
  let curY = 65;

  // Bloco do Cabeçalho
  const headH = 175;
  ctx.save();
  ctx.fillStyle = "rgba(10, 32, 22, 0.90)";
  ctx.beginPath();
  ctx.roundRect(cardX, curY, cardW, headH, 18);
  ctx.fill();
  ctx.strokeStyle = "#2e8b57";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#4ade80";
  ctx.font = "900 36px sans-serif";
  ctx.fillText("⚽ CIMY FC", W / 2, curY + 52);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 26px sans-serif";
  ctx.fillText("RELATÓRIO MENSAL — " + formatMonthLabel(ym).toUpperCase(), W / 2, curY + 98);

  ctx.fillStyle = "#86efac";
  ctx.font = "16px sans-serif";
  ctx.fillText("🌿 Gestão Esportiva, Consciência Ambiental & Balanço Geral", W / 2, curY + 132);

  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  ctx.font = "13px sans-serif";
  ctx.fillText("Gerado em " + new Date().toLocaleDateString("pt-BR") + " às " + new Date().toLocaleTimeString("pt-BR", {hour:"2-digit", minute:"2-digit"}), W / 2, curY + 158);
  ctx.restore();

  curY += headH + 20;

  // 4 Cards de Métricas em Linha
  const mBoxW = Math.floor((cardW - 36) / 4);
  const mBoxH = 105;
  const metricsList = [
    { label: "Partidas & Treinos", val: mRecords.length, icon: "⚽", color: "#4ade80" },
    { label: "Vídeos Agendados", val: mVideos.length, icon: "🎬", color: "#38bdf8" },
    { label: "Advertências", val: mWarnings.length, icon: "⚠️", color: "#facc15" },
    { label: "Registros do Time", val: mDiary.length, icon: "📋", color: "#c084fc" }
  ];

  metricsList.forEach((m, idx) => {
    const bx = cardX + idx * (mBoxW + 12);
    ctx.save();
    ctx.fillStyle = "rgba(10, 32, 22, 0.85)";
    ctx.beginPath();
    ctx.roundRect(bx, curY, mBoxW, mBoxH, 14);
    ctx.fill();
    ctx.strokeStyle = "#2e8b57";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = m.color;
    ctx.font = "900 34px sans-serif";
    ctx.fillText(`${m.icon} ${m.val}`, bx + mBoxW / 2, curY + 48);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "bold 14px sans-serif";
    ctx.fillText(m.label, bx + mBoxW / 2, curY + 82);
    ctx.restore();
  });

  curY += mBoxH + 26;

  function drawSectionTitle(title, count, icon, accentColor){
    ctx.save();
    ctx.fillStyle = accentColor;
    ctx.font = "900 20px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`${icon} ${title} (${count})`, cardX + 10, curY + 22);

    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cardX + 10, curY + 32);
    ctx.lineTo(cardX + cardW - 10, curY + 32);
    ctx.stroke();
    ctx.restore();
    curY += 46;
  }

  function drawEmptyMsg(msg){
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
    ctx.font = "italic 16px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(msg, cardX + 15, curY + 22);
    ctx.restore();
    curY += 46;
  }

  // 1. Partidas & Treinos
  drawSectionTitle("PARTIDAS, JOGOS & TREINOS", mRecords.length, "⚽", "#4ade80");
  if(!mRecords.length){
    drawEmptyMsg("Nenhuma partida ou treino registrado neste mês.");
  } else {
    mRecords.forEach(r => {
      const isPartida = r.type === "Partida";
      const isAg = r.matchStatus === "agendado" || (r.code && r.code.includes("(Agendado)")) || (r.desc && r.desc.includes("Jogo Agendado"));
      
      let badgeText = isPartida ? (isAg ? "📅 JOGO AGENDADO" : "⚽ JOGO REALIZADO") : `[${r.type.toUpperCase()}]`;
      let badgeBg = isPartida ? (isAg ? "#1e3a5f" : "#14532d") : "#1f2937";
      let badgeColor = isPartida ? (isAg ? "#93c5fd" : "#86efac") : "#cbd5e1";

      const lines = (r.desc || "").split("\n");
      const subInfo = lines[0] || (r.date ? "Data: " + fmtDate(r.date) : "");
      const details = lines.slice(1).join(" • ") || "";

      const itemH = details ? 122 : 92;

      ctx.save();
      ctx.fillStyle = "rgba(10, 32, 22, 0.75)";
      ctx.beginPath();
      ctx.roundRect(cardX, curY, cardW, itemH, 12);
      ctx.fill();
      ctx.strokeStyle = isPartida ? (isAg ? "#3b82f6" : "#22c55e") : "#2e8b57";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Badge de Status
      ctx.fillStyle = badgeBg;
      ctx.beginPath();
      ctx.roundRect(cardX + 20, curY + 16, 175, 26, 6);
      ctx.fill();
      ctx.fillStyle = badgeColor;
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(badgeText, cardX + 20 + 87, curY + 34);

      // Título do Confronto / Treino
      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 18px sans-serif";
      const safeTitle = (r.code || "Sem título").replace(" (Agendado)", "").replace(" (Realizado)", "");
      ctx.fillText(safeTitle, cardX + 210, curY + 35);

      // SubInfo (Data / Local)
      ctx.fillStyle = "#94a3b8";
      ctx.font = "14px sans-serif";
      ctx.fillText(subInfo, cardX + 20, curY + 70);

      // Detalhes / Placar / Destaques
      if (details) {
        ctx.fillStyle = "#cbd5df";
        ctx.font = "14px sans-serif";
        ctx.fillText(details.length > 115 ? details.slice(0, 112) + "..." : details, cardX + 20, curY + 98);
      }

      ctx.restore();
      curY += itemH + 12;
    });
  }

  curY += 10;

  // 2. Vídeos Programados
  drawSectionTitle("VÍDEOS PROGRAMADOS DO ELENCO", mVideos.length, "🎬", "#38bdf8");
  if(!mVideos.length){
    drawEmptyMsg("Nenhum vídeo programado neste mês.");
  } else {
    mVideos.forEach(v => {
      const hasNotes = Boolean(v.notes);
      const itemH = hasNotes ? 130 : 95;

      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
      ctx.beginPath();
      ctx.roundRect(cardX, curY, cardW, itemH, 12);
      ctx.fill();
      ctx.strokeStyle = "#0284c7";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Status Badge
      ctx.fillStyle = "#0369a1";
      ctx.beginPath();
      ctx.roundRect(cardX + 20, curY + 16, 140, 26, 6);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(v.status || "Vídeo", cardX + 20 + 70, curY + 34);

      // Title & Date
      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 18px sans-serif";
      ctx.fillText(v.title, cardX + 175, curY + 35);

      ctx.textAlign = "right";
      ctx.fillStyle = "#38bdf8";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText(`📅 ${fmtDate(v.date)} ${v.time ? "às " + v.time : ""}`, cardX + cardW - 20, curY + 35);

      // Desc
      ctx.textAlign = "left";
      ctx.fillStyle = "#cbd5df";
      ctx.font = "14px sans-serif";
      const descText = v.desc || "Sem roteiro registrado";
      ctx.fillText(descText.length > 120 ? descText.slice(0, 117) + "..." : descText, cardX + 20, curY + 70);

      // Notes
      if (hasNotes) {
        ctx.fillStyle = "#fbbf24";
        ctx.font = "13px sans-serif";
        const noteText = "📌 Obs: " + v.notes;
        ctx.fillText(noteText.length > 120 ? noteText.slice(0, 117) + "..." : noteText, cardX + 20, curY + 100);
      }

      ctx.restore();
      curY += itemH + 12;
    });
  }

  curY += 10;

  // 3. Advertências
  drawSectionTitle("HISTÓRICO DISCIPLINAR / ADVERTÊNCIAS", mWarnings.length, "⚠️", "#facc15");
  if(!mWarnings.length){
    drawEmptyMsg("Nenhuma advertência registrada neste mês.");
  } else {
    mWarnings.forEach(w => {
      const p = data.players.find(x => x.id === w.playerId);
      const numStr = p && p.number ? ` (#${p.number})` : "";
      const pName = (p ? p.name.split(" [")[0] : "Atleta") + numStr;
      const itemH = w.desc ? 100 : 78;

      ctx.save();
      ctx.fillStyle = "rgba(28, 22, 10, 0.75)";
      ctx.beginPath();
      ctx.roundRect(cardX, curY, cardW, itemH, 12);
      ctx.fill();
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Badge Reason
      ctx.fillStyle = "#78350f";
      ctx.beginPath();
      ctx.roundRect(cardX + 20, curY + 16, 170, 26, 6);
      ctx.fill();
      ctx.fillStyle = "#fef08a";
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(w.reason || "Advertência", cardX + 20 + 85, curY + 34);

      // Player Name
      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 18px sans-serif";
      ctx.fillText(pName, cardX + 205, curY + 35);

      // Date
      ctx.textAlign = "right";
      ctx.fillStyle = "#fde047";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText(`📅 ${fmtDate(w.date)}`, cardX + cardW - 20, curY + 35);

      if (w.desc) {
        ctx.textAlign = "left";
        ctx.fillStyle = "#cbd5df";
        ctx.font = "14px sans-serif";
        ctx.fillText(w.desc.length > 120 ? w.desc.slice(0, 117) + "..." : w.desc, cardX + 20, curY + 72);
      }

      ctx.restore();
      curY += itemH + 12;
    });
  }

  curY += 10;

  // 4. Registros do Time
  drawSectionTitle("REGISTROS DO TIME (Ocorrências & Decisões)", mDiary.length, "📋", "#c084fc");
  if(!mDiary.length){
    drawEmptyMsg("Nenhum registro interno do time neste mês.");
  } else {
    mDiary.forEach(it => {
      const isDone = it.status === "Concluído";
      const itemH = it.desc ? 105 : 80;

      ctx.save();
      ctx.fillStyle = "rgba(20, 15, 35, 0.75)";
      ctx.beginPath();
      ctx.roundRect(cardX, curY, cardW, itemH, 12);
      ctx.fill();
      ctx.strokeStyle = isDone ? "#22c55e" : "#8b5cf6";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Category Tag
      ctx.fillStyle = isDone ? "#14532d" : "#2e1065";
      ctx.beginPath();
      ctx.roundRect(cardX + 20, curY + 16, 160, 26, 6);
      ctx.fill();
      ctx.fillStyle = isDone ? "#86efac" : "#d8b4fe";
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`[${it.category}] ${it.status}`, cardX + 20 + 80, curY + 34);

      // Title
      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 18px sans-serif";
      ctx.fillText(it.title, cardX + 195, curY + 35);

      // Date / Responsible
      ctx.textAlign = "right";
      ctx.fillStyle = "#a78bfa";
      ctx.font = "14px sans-serif";
      ctx.fillText(`📅 ${fmtDate(it.date)}${it.responsible ? " • Resp: " + it.responsible : ""}`, cardX + cardW - 20, curY + 35);

      if (it.desc) {
        ctx.textAlign = "left";
        ctx.fillStyle = "#cbd5df";
        ctx.font = "14px sans-serif";
        ctx.fillText(it.desc.length > 120 ? it.desc.slice(0, 117) + "..." : it.desc, cardX + 20, curY + 75);
      }

      ctx.restore();
      curY += itemH + 12;
    });
  }

  curY += 25;

  // Rodapé Oficial
  const footH = 110;
  const footY = Math.max(curY, H - 150);
  ctx.save();
  ctx.fillStyle = "rgba(10, 32, 22, 0.90)";
  ctx.beginPath();
  ctx.roundRect(cardX, footY, cardW, footH, 14);
  ctx.fill();
  ctx.strokeStyle = "#2e8b57";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#86efac";
  ctx.font = "bold 18px sans-serif";
  ctx.fillText("🌱 CIMY FC • FUTEBOL COM CONSCIÊNCIA AMBIENTAL", W / 2, footY + 42);

  ctx.fillStyle = "#cbd5df";
  ctx.font = "15px sans-serif";
  ctx.fillText("Documento Oficial de Fechamento Mensal • União, Disciplina e Preservação da Natureza", W / 2, footY + 72);

  ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
  ctx.font = "12px sans-serif";
  ctx.fillText("Sistema de Gestão Cimy FC • Compartilhamento com o Elenco e Diretoria", W / 2, footY + 95);
  ctx.restore();

  return {
    canvas,
    monthYm: ym,
    monthName: formatMonthLabel(ym)
  };
}

async function openMonthlyReportImageModal(monthYm = null) {
  const ym = monthYm || selectedMonthlyMonth || new Date().toISOString().slice(0, 7);
  const result = await renderMonthlyReportCanvas(ym);
  if (!result) return alert("Erro ao gerar imagem do relatório mensal.");

  const dataUrl = result.canvas.toDataURL("image/png");
  const monthName = formatMonthLabel(ym);

  modal(`Relatório Mensal em Imagem — ${monthName}`, `
    <div style="text-align:center;margin-bottom:12px;">
      <p style="color:#9da9b5;font-size:14px;margin-bottom:10px;">
        Imagem oficial com o balanço completo de <strong>${esc(monthName)}</strong> (jogos agendados/salvos, treinos, vídeos, disciplina e registros).
      </p>
      <div style="max-height:480px;overflow-y:auto;border-radius:12px;border:2px solid #2e8b57;display:inline-block;box-shadow:0 8px 30px rgba(0,0,0,0.5);width:100%;max-width:440px;">
        <img id="monthlyReportPreviewImg" src="${dataUrl}" alt="Relatório Mensal ${esc(monthName)}" style="width:100%;height:auto;display:block;">
      </div>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:14px;">
      <button class="primary" style="background:#2e8b57;display:flex;align-items:center;gap:6px;font-weight:bold;" onclick="shareMonthlyReportImage('${ym}')">
        📲 Compartilhar no WhatsApp / Celular
      </button>
      <button class="secondary" style="display:flex;align-items:center;gap:6px;" onclick="downloadMonthlyReportImage('${ym}')">
        💾 Salvar / Baixar Imagem
      </button>
      <button class="secondary" onclick="copyMonthlySummaryText('${ym}')">
        📋 Copiar Resumo em Texto
      </button>
      <button class="secondary" onclick="closeModal()">
        Fechar
      </button>
    </div>
  `);
}

async function downloadMonthlyReportImage(monthYm = null) {
  const ym = monthYm || selectedMonthlyMonth || new Date().toISOString().slice(0, 7);
  const result = await renderMonthlyReportCanvas(ym);
  if (!result) return alert("Erro ao gerar imagem.");

  const fileName = `cimyfc-relatorio-mensal-${ym}.png`;
  const a = document.createElement("a");
  a.href = result.canvas.toDataURL("image/png");
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

async function shareMonthlyReportImage(monthYm = null) {
  const ym = monthYm || selectedMonthlyMonth || new Date().toISOString().slice(0, 7);
  const result = await renderMonthlyReportCanvas(ym);
  if (!result) return alert("Erro ao gerar imagem.");

  const monthName = formatMonthLabel(ym);
  const fileName = `cimyfc-relatorio-${ym}.png`;

  result.canvas.toBlob(async (blob) => {
    if (!blob) return alert("Erro ao processar imagem.");
    const file = new File([blob], fileName, { type: "image/png" });

    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: `Relatório Mensal Cimy FC — ${monthName}`,
          text: `⚽ Relatório Mensal Cimy FC — ${monthName}\nAtividades, Partidas, Disciplinar e Registros do Time.`,
          files: [file]
        });
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
        console.warn("Erro ao compartilhar arquivo:", err);
      }
    }

    downloadMonthlyReportImage(ym);
  }, "image/png");
}

function copyMonthlySummaryText(monthYm = null){
  const ym = monthYm || selectedMonthlyMonth || new Date().toISOString().slice(0, 7);
  const mVideos = (data.videos || []).filter(v => (v.date || "").startsWith(ym));
  const mWarnings = (data.warnings || []).filter(w => {
    const d = w.date || (w.postedAt ? w.postedAt.slice(0, 10) : "");
    return d.startsWith(ym);
  });
  const mRecords = (data.records || []).filter(r => (r.date || "").startsWith(ym));
  const mDiary = (data.teamDiary || []).filter(d => {
    const dt = d.date || (d.createdAt ? d.createdAt.slice(0, 10) : "");
    return dt.startsWith(ym);
  });

  const lines = [
    `⚽ CIMY FC — RESUMO DO MÊS: ${formatMonthLabel(ym).toUpperCase()}`,
    `🌿 Relatório Oficial de Atividades, Disciplina e Registros`,
    `----------------------------------------------------`,
    `📊 BALANÇO GERAL:`,
    `• Partidas & Treinos: ${mRecords.length}`,
    `• Vídeos Programados: ${mVideos.length}`,
    `• Advertências: ${mWarnings.length}`,
    `• Registros do Time: ${mDiary.length}`,
    ``
  ];

  if(mRecords.length){
    lines.push(`⚽ PARTIDAS & TREINOS:`);
    mRecords.forEach((r, idx) => {
      const isAg = r.matchStatus === "agendado" || (r.code && r.code.includes("(Agendado)")) || (r.desc && r.desc.includes("Jogo Agendado"));
      const tag = r.type === "Partida" ? (isAg ? "[📅 AGENDADO]" : "[⚽ REALIZADO]") : `[${r.type}]`;
      lines.push(`${idx+1}. ${tag} ${r.code || "Sem título"}`);
      if(r.desc) lines.push(`   ${r.desc.replace(/\n/g, "\n   ")}`);
    });
    lines.push(``);
  }

  if(mVideos.length){
    lines.push(`🎬 VÍDEOS AGENDADOS:`);
    mVideos.forEach((v, idx) => {
      lines.push(`${idx+1}. [${v.status}] ${v.title} — 📅 ${fmtDate(v.date)} ${v.time ? "às " + v.time : ""}`);
      if(v.desc) lines.push(`   Roteiro: ${v.desc}`);
      if(v.notes) lines.push(`   Observações: ${v.notes}`);
    });
    lines.push(``);
  }

  if(mWarnings.length){
    lines.push(`⚠️ HISTÓRICO DISCIPLINAR:`);
    mWarnings.forEach((w, idx) => {
      const p = data.players.find(x => x.id === w.playerId);
      const num = p && p.number ? ` (#${p.number})` : "";
      lines.push(`${idx+1}. ${playerName(w.playerId)}${num} — Motivo: ${w.reason} (📅 ${fmtDate(w.date)})`);
      if(w.desc) lines.push(`   Detalhes: ${w.desc}`);
    });
    lines.push(``);
  }

  if(mDiary.length){
    lines.push(`📋 REGISTROS DO TIME:`);
    mDiary.forEach((d, idx) => {
      lines.push(`${idx+1}. [${d.category}] ${d.title} — Status: ${d.status} (📅 ${fmtDate(d.date)})`);
      if(d.responsible) lines.push(`   Responsável: ${d.responsible}`);
      if(d.desc) lines.push(`   Detalhes: ${d.desc}`);
    });
    lines.push(``);
  }

  lines.push(`----------------------------------------------------`);
  lines.push(`🌱 Cimy FC — Futebol com Consciência Ambiental`);

  const fullText = lines.join("\n");
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(fullText).then(() => {
      alert("Resumo mensal copiado com sucesso para a área de transferência!");
    }).catch(() => {
      prompt("Copie o resumo mensal abaixo:", fullText);
    });
  } else {
    prompt("Copie o resumo mensal abaixo:", fullText);
  }
}
